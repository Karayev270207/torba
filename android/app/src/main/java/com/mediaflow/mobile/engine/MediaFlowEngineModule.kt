package com.mediaflow.mobile.engine

import android.content.ActivityNotFoundException
import android.content.ClipboardManager
import android.content.ContentUris
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.bridge.UiThreadUtil
import com.yausername.ffmpeg.FFmpeg
import com.yausername.youtubedl_android.YoutubeDL
import com.yausername.youtubedl_android.YoutubeDLException
import com.yausername.youtubedl_android.YoutubeDLRequest
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileInputStream
import java.io.IOException
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors

/**
 * MediaFlow download engine: yt-dlp + FFmpeg (bundled by youtubedl-android) plus MediaStore
 * integration. Every blocking call runs on a background thread and resolves a Promise.
 *
 * yt-dlp is started with an argument list (never a shell) and only with public-access options;
 * no cookies or credentials are ever passed.
 */
class MediaFlowEngineModule(context: ReactApplicationContext) : NativeMediaFlowEngineSpec(context) {

  private val io: ExecutorService = Executors.newCachedThreadPool()
  private val initLock = Any()
  @Volatile private var initialized = false

  private val ctx: Context
    get() = reactApplicationContext

  override fun invalidate() {
    io.shutdownNow()
    super.invalidate()
  }

  // ---------------------------------------------------------------------------------------------
  // helpers

  private fun async(promise: Promise, block: () -> Any?) {
    io.execute {
      try {
        promise.resolve(block())
      } catch (e: YoutubeDL.CanceledException) {
        promise.reject("CANCELED", "canceled", e)
      } catch (e: YoutubeDLException) {
        promise.reject("YTDLP_ERROR", e.message ?: "yt-dlp error", e)
      } catch (e: SecurityException) {
        promise.reject("NOT_ALLOWED", e.message ?: "not allowed", e)
      } catch (e: InterruptedException) {
        promise.reject("CANCELED", "interrupted", e)
      } catch (e: Throwable) {
        promise.reject("ENGINE_ERROR", e.message ?: e.toString(), e)
      }
    }
  }

  private fun ensureInit() {
    if (initialized) return
    synchronized(initLock) {
      if (initialized) return
      YoutubeDL.getInstance().init(ctx)
      FFmpeg.getInstance().init(ctx)
      initialized = true
    }
  }

  private fun ReadableArray.toStringList(): List<String> =
    (0 until size()).mapNotNull { getString(it) }

  private val idPattern = Regex("^[A-Za-z0-9_-]{1,64}$")

  private fun requireId(id: String): String {
    require(idPattern.matches(id)) { "invalid id" }
    return id
  }

  private fun tasksRoot(): File = File(ctx.cacheDir, "mf-tasks")

  private fun dirSize(f: File): Long =
    if (f.isDirectory) (f.listFiles() ?: emptyArray()).sumOf { dirSize(it) } else f.length()

  // ---------------------------------------------------------------------------------------------
  // yt-dlp

  override fun initEngine(promise: Promise) = async(promise) {
    ensureInit()
    YoutubeDL.getInstance().versionName(ctx) ?: YoutubeDL.getInstance().version(ctx) ?: ""
  }

  override fun updateYtDlp(promise: Promise) = async(promise) {
    ensureInit()
    YoutubeDL.getInstance().updateYoutubeDL(ctx, YoutubeDL.UpdateChannel.STABLE)?.name ?: "UNKNOWN"
  }

  override fun ytDlpVersion(promise: Promise) = async(promise) {
    YoutubeDL.getInstance().versionName(ctx) ?: YoutubeDL.getInstance().version(ctx) ?: ""
  }

  override fun runInfo(args: ReadableArray, promise: Promise) = async(promise) {
    ensureInit()
    // URL is the last element of args (after "--"), so the request itself carries no URL.
    val request = YoutubeDLRequest(emptyList<String>()).addCommands(args.toStringList())
    YoutubeDL.getInstance().execute(request, null, null).out
  }

  override fun runDownload(taskId: String, url: String, args: ReadableArray, promise: Promise) =
    async(promise) {
      ensureInit()
      requireId(taskId)
      // Command = options (--no-cache-dir, --ffmpeg-location) + our args (ending in "--") + URL
      val request = YoutubeDLRequest(url).addCommands(args.toStringList())
      val response = YoutubeDL.getInstance().execute(request, taskId) { _, _, line ->
        val map = Arguments.createMap()
        map.putString("taskId", taskId)
        map.putString("line", line)
        reactApplicationContext.emitDeviceEvent(EVENT_LINE, map)
      }
      response.out
    }

  override fun cancel(taskId: String, promise: Promise) = async(promise) {
    YoutubeDL.getInstance().destroyProcessById(taskId)
  }

  // ---------------------------------------------------------------------------------------------
  // temp files

  override fun taskTempDir(taskId: String, promise: Promise) = async(promise) {
    val dir = File(tasksRoot(), requireId(taskId))
    if (!dir.exists() && !dir.mkdirs()) throw IOException("Cannot create ${dir.absolutePath}")
    dir.absolutePath
  }

  override fun removeTaskTemp(taskId: String, promise: Promise) = async(promise) {
    File(tasksRoot(), requireId(taskId)).deleteRecursively()
  }

  override fun clearTemp(keepTaskIds: ReadableArray, promise: Promise) = async(promise) {
    val keep = keepTaskIds.toStringList().toSet()
    tasksRoot().listFiles()?.forEach { if (it.name !in keep) it.deleteRecursively() }
    dirSize(tasksRoot()).toDouble()
  }

  override fun tempUsage(promise: Promise) = async(promise) { dirSize(tasksRoot()).toDouble() }

  // ---------------------------------------------------------------------------------------------
  // shared storage (MediaStore, Android 10+)

  private fun collectionFor(mime: String, location: String): Pair<Uri, String> {
    val volume = MediaStore.VOLUME_EXTERNAL_PRIMARY
    return when {
      location == "download" ->
        MediaStore.Downloads.getContentUri(volume) to "${Environment.DIRECTORY_DOWNLOADS}/MediaFlow/"
      mime.startsWith("audio/") ->
        MediaStore.Audio.Media.getContentUri(volume) to "${Environment.DIRECTORY_MUSIC}/MediaFlow/"
      else -> MediaStore.Video.Media.getContentUri(volume) to "${Environment.DIRECTORY_MOVIES}/MediaFlow/"
    }
  }

  override fun saveToSharedStorage(
    tempPath: String,
    displayName: String,
    mimeType: String,
    location: String,
    promise: Promise,
  ) = async(promise) {
    val src = File(tempPath)
    val root = tasksRoot().canonicalFile
    require(src.canonicalFile.startsWith(root)) { "source outside temp folder" }
    require(src.isFile && src.length() > 0) { "file missing or empty" }

    val resolver = ctx.contentResolver
    val (collection, relPath) = collectionFor(mimeType, location)
    val values = ContentValues().apply {
      put(MediaStore.MediaColumns.DISPLAY_NAME, displayName)
      put(MediaStore.MediaColumns.MIME_TYPE, mimeType)
      put(MediaStore.MediaColumns.RELATIVE_PATH, relPath)
      put(MediaStore.MediaColumns.IS_PENDING, 1)
    }
    val uri = resolver.insert(collection, values) ?: throw IOException("MediaStore insert failed")
    try {
      resolver.openOutputStream(uri)?.use { out ->
        FileInputStream(src).use { input -> input.copyTo(out, 256 * 1024) }
      } ?: throw IOException("Cannot open output stream")
      values.clear()
      values.put(MediaStore.MediaColumns.IS_PENDING, 0)
      resolver.update(uri, values, null, null)
    } catch (e: Throwable) {
      resolver.delete(uri, null, null)
      throw e
    }

    // MediaStore may rename on collision ("name (1).mp3"); read back the final name.
    var finalName = displayName
    resolver.query(uri, arrayOf(MediaStore.MediaColumns.DISPLAY_NAME), null, null, null)?.use { c ->
      if (c.moveToFirst()) finalName = c.getString(0) ?: displayName
    }
    JSONObject()
      .put("uri", uri.toString())
      .put("name", finalName)
      .put("size", src.length())
      .put("folder", relPath)
      .toString()
  }

  override fun listLibrary(promise: Promise) = async(promise) {
    val out = JSONArray()
    val files = MediaStore.Files.getContentUri(MediaStore.VOLUME_EXTERNAL)
    val projection = arrayOf(
      MediaStore.MediaColumns._ID,
      MediaStore.MediaColumns.DISPLAY_NAME,
      MediaStore.MediaColumns.SIZE,
      MediaStore.MediaColumns.DATE_MODIFIED,
      MediaStore.MediaColumns.MIME_TYPE,
      MediaStore.MediaColumns.RELATIVE_PATH,
    )
    val folders = listOf(
      "${Environment.DIRECTORY_MUSIC}/MediaFlow/",
      "${Environment.DIRECTORY_MOVIES}/MediaFlow/",
      "${Environment.DIRECTORY_DOWNLOADS}/MediaFlow/",
    )
    val selection =
      "${MediaStore.MediaColumns.RELATIVE_PATH} IN (?,?,?) AND ${MediaStore.MediaColumns.MIME_TYPE} IN (?,?)"
    val selArgs = (folders + listOf("audio/mpeg", "video/mp4")).toTypedArray()
    ctx.contentResolver.query(
      files, projection, selection, selArgs, "${MediaStore.MediaColumns.DATE_MODIFIED} DESC",
    )?.use { c ->
      while (c.moveToNext()) {
        val id = c.getLong(0)
        val mime = c.getString(4) ?: continue
        val base =
          if (mime.startsWith("audio/")) MediaStore.Audio.Media.getContentUri(MediaStore.VOLUME_EXTERNAL)
          else MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL)
        out.put(
          JSONObject()
            .put("uri", ContentUris.withAppendedId(base, id).toString())
            .put("name", c.getString(1) ?: "")
            .put("size", c.getLong(2))
            .put("modifiedAt", c.getLong(3) * 1000)
            .put("mime", mime)
            .put("folder", c.getString(5) ?: ""),
        )
      }
    }
    out.toString()
  }

  private fun startActivitySafely(intent: Intent) {
    val activity = reactApplicationContext.currentActivity
    if (activity != null) activity.startActivity(intent)
    else ctx.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
  }

  override fun openFile(uri: String, mimeType: String, promise: Promise) {
    UiThreadUtil.runOnUiThread {
      try {
        val intent = Intent(Intent.ACTION_VIEW)
          .setDataAndType(Uri.parse(uri), mimeType)
          .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        startActivitySafely(intent)
        promise.resolve(true)
      } catch (e: ActivityNotFoundException) {
        promise.reject("NO_APP", "No app can open this file", e)
      } catch (e: Throwable) {
        promise.reject("ENGINE_ERROR", e.message, e)
      }
    }
  }

  override fun shareFile(uri: String, mimeType: String, promise: Promise) {
    UiThreadUtil.runOnUiThread {
      try {
        val send = Intent(Intent.ACTION_SEND)
          .setType(mimeType)
          .putExtra(Intent.EXTRA_STREAM, Uri.parse(uri))
          .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        startActivitySafely(Intent.createChooser(send, null))
        promise.resolve(true)
      } catch (e: Throwable) {
        promise.reject("ENGINE_ERROR", e.message, e)
      }
    }
  }

  override fun deleteFile(uri: String, promise: Promise) = async(promise) {
    val parsed = Uri.parse(uri)
    require(parsed.scheme == "content" && parsed.authority == MediaStore.AUTHORITY) { "not a media uri" }
    try {
      ctx.contentResolver.delete(parsed, null, null) > 0
    } catch (e: SecurityException) {
      // Files created by a previous installation are no longer owned by this app.
      throw SecurityException("NOT_OWNER")
    }
  }

  // ---------------------------------------------------------------------------------------------
  // persistence

  private val keyPattern = Regex("^[a-z0-9_-]{1,40}$")

  private fun storeFile(key: String): File {
    require(keyPattern.matches(key)) { "invalid key" }
    return File(File(ctx.filesDir, "store").apply { mkdirs() }, "$key.json")
  }

  override fun readStore(key: String, promise: Promise) = async(promise) {
    val f = storeFile(key)
    if (f.exists()) f.readText(Charsets.UTF_8) else null
  }

  override fun writeStore(key: String, value: String, promise: Promise) = async(promise) {
    val f = storeFile(key)
    val tmp = File(f.parentFile, "${f.name}.tmp")
    tmp.writeText(value, Charsets.UTF_8)
    if (!tmp.renameTo(f)) {
      f.delete()
      if (!tmp.renameTo(f)) throw IOException("Cannot save $key")
    }
    true
  }

  // ---------------------------------------------------------------------------------------------
  // misc

  override fun readClipboard(promise: Promise) {
    UiThreadUtil.runOnUiThread {
      try {
        val cm = ctx.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        val text = cm.primaryClip?.takeIf { it.itemCount > 0 }?.getItemAt(0)?.coerceToText(ctx)?.toString() ?: ""
        promise.resolve(text.take(4096))
      } catch (e: Throwable) {
        promise.reject("ENGINE_ERROR", e.message, e)
      }
    }
  }

  override fun consumeSharedText(promise: Promise) {
    promise.resolve(SharedIntentHolder.consume())
  }

  override fun openUrl(url: String, promise: Promise) {
    val uri = Uri.parse(url)
    if (uri.scheme != "https" && uri.scheme != "http") {
      promise.reject("INVALID_URL", "Only http(s) links can be opened")
      return
    }
    UiThreadUtil.runOnUiThread {
      try {
        startActivitySafely(Intent(Intent.ACTION_VIEW, uri))
        promise.resolve(true)
      } catch (e: Throwable) {
        promise.reject("NO_APP", e.message, e)
      }
    }
  }

  override fun setForegroundStatus(active: Boolean, title: String, text: String, progress: Double, promise: Promise) {
    try {
      if (active) DownloadService.show(ctx, title, text, progress.toInt())
      else DownloadService.stop(ctx)
      promise.resolve(true)
    } catch (e: Throwable) {
      // e.g. ForegroundServiceStartNotAllowedException when the app is in the background
      promise.resolve(false)
    }
  }

  override fun appVersion(promise: Promise) {
    try {
      val info = if (Build.VERSION.SDK_INT >= 33) {
        ctx.packageManager.getPackageInfo(ctx.packageName, android.content.pm.PackageManager.PackageInfoFlags.of(0))
      } else {
        @Suppress("DEPRECATION")
        ctx.packageManager.getPackageInfo(ctx.packageName, 0)
      }
      promise.resolve(info.versionName ?: "")
    } catch (e: Throwable) {
      promise.resolve("")
    }
  }

  companion object {
    const val NAME = NativeMediaFlowEngineSpec.NAME
    const val EVENT_LINE = "MediaFlowLine"
    const val EVENT_SHARE = "MediaFlowShare"
  }
}
