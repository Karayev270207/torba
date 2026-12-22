package com.mediaflow.mobile.engine

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import com.mediaflow.mobile.MainActivity
import com.mediaflow.mobile.R

/**
 * Foreground service that keeps the process alive while downloads run in the background and shows
 * a progress notification. It does no work itself — yt-dlp runs in the engine module.
 */
class DownloadService : Service() {

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val title = intent?.getStringExtra(EXTRA_TITLE) ?: "MediaFlow"
    val text = intent?.getStringExtra(EXTRA_TEXT) ?: ""
    val progress = intent?.getIntExtra(EXTRA_PROGRESS, -1) ?: -1
    val notification = build(this, title, text, progress)
    ServiceCompat.startForeground(
      this,
      NOTIFICATION_ID,
      notification,
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC else 0,
    )
    running = true
    return START_NOT_STICKY
  }

  override fun onDestroy() {
    running = false
    super.onDestroy()
  }

  override fun onTimeout(startId: Int, fgsType: Int) {
    // Android 15+ limits dataSync services; stop gracefully (downloads resume when reopened).
    stopSelf()
  }

  companion object {
    private const val CHANNEL_ID = "downloads"
    private const val NOTIFICATION_ID = 4101
    private const val EXTRA_TITLE = "title"
    private const val EXTRA_TEXT = "text"
    private const val EXTRA_PROGRESS = "progress"

    @Volatile var running = false
      private set

    private fun ensureChannel(context: Context) {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        val nm = context.getSystemService(NotificationManager::class.java)
        if (nm.getNotificationChannel(CHANNEL_ID) == null) {
          val ch = NotificationChannel(CHANNEL_ID, "Ýüklemeler", NotificationManager.IMPORTANCE_LOW)
          ch.description = "Işjeň ýüklemeleriň ýagdaýy"
          ch.setShowBadge(false)
          nm.createNotificationChannel(ch)
        }
      }
    }

    private fun build(context: Context, title: String, text: String, progress: Int): Notification {
      ensureChannel(context)
      val open = PendingIntent.getActivity(
        context,
        0,
        Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
      )
      return NotificationCompat.Builder(context, CHANNEL_ID)
        .setSmallIcon(R.drawable.ic_stat_download)
        .setColor(0xFF6C44D9.toInt())
        .setContentTitle(title)
        .setContentText(text)
        .setOnlyAlertOnce(true)
        .setOngoing(true)
        .setSilent(true)
        .setContentIntent(open)
        .setProgress(100, progress.coerceIn(0, 100), progress < 0)
        .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
        .build()
    }

    fun show(context: Context, title: String, text: String, progress: Int) {
      if (running) {
        try {
          NotificationManagerCompat.from(context).notify(NOTIFICATION_ID, build(context, title, text, progress))
        } catch (_: SecurityException) {
          // POST_NOTIFICATIONS not granted: the service still keeps downloads alive.
        }
        return
      }
      val intent = Intent(context, DownloadService::class.java)
        .putExtra(EXTRA_TITLE, title)
        .putExtra(EXTRA_TEXT, text)
        .putExtra(EXTRA_PROGRESS, progress)
      ContextCompat.startForegroundService(context, intent)
    }

    fun stop(context: Context) {
      context.stopService(Intent(context, DownloadService::class.java))
      running = false
    }
  }
}
