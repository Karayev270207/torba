import { mapYtDlpError, mediaError, MediaError } from '../core/errors'
import type { Canceller } from '../core/emitter'
import { sanitizeFilename } from '../core/filename'
import { buildDownloadArgs } from '../core/formatSelector'
import { ProgressAggregator, parseYtDlpLine } from '../core/progress'
import type { AbortReason, DownloadRunner, ProgressPatch, RunResult } from '../core/queue'
import { providerFor } from '../core/sources'
import type { DownloadTask } from '../core/types'
import { validateMediaUrl } from '../core/url'
import { tk } from '../i18n/tk'
import { nativeErrorCode, nativeErrorMessage, type EngineApi } from './native'

export class AbortError extends Error {
  constructor() {
    super('Aborted')
    this.name = 'AbortError'
  }
}

const MIME = { mp3: 'audio/mpeg', mp4: 'video/mp4' } as const

/**
 * Runs one task on the phone: yt-dlp (download, merge / MP3 conversion with the bundled FFmpeg)
 * → copy into shared storage with MediaStore → clean the task's temp folder.
 */
export class AndroidDownloader implements DownloadRunner {
  constructor(private readonly engine: EngineApi) {}

  async run(
    task: DownloadTask,
    onProgress: (p: ProgressPatch) => void,
    signal: Canceller<AbortReason>,
  ): Promise<RunResult> {
    const { request } = task
    const v = validateMediaUrl(request.url)
    if (!v.ok) throw new MediaError('UNSUPPORTED', v.error)
    const provider = providerFor(v.url)
    const url = provider.prepareUrl(v.url).href

    const tempDir = await this.engine.taskTempDir(task.id)
    const args = buildDownloadArgs({ request, tempDir, providerArgs: provider.extraArgs() })
    const agg = new ProgressAggregator()
    let finalPath = null as string | null
    const isMp3 = request.format === 'mp3'

    onProgress({ stage: tk.stage.connecting, progress: null, speed: null, eta: null })

    const sub = this.engine.onLine(({ taskId, line }) => {
      if (taskId !== task.id || signal.aborted) return
      const parsed = parseYtDlpLine(line)
      switch (parsed.type) {
        case 'formats':
          agg.setFormats(parsed.formatIds)
          break
        case 'progress': {
          const r = agg.update(parsed.sample)
          const n = agg.partCount
          const what = isMp3 ? 'audio' : r.part === 0 ? 'video' : 'audio'
          onProgress({
            stage:
              n > 1
                ? tk.stage.downloadingStream(what, r.part + 1, n)
                : isMp3
                ? tk.stage.downloadingAudio
                : tk.stage.downloadingVideo,
            progress: r.progress == null ? null : isMp3 ? r.progress * 0.9 : r.progress,
            downloadedBytes: r.downloadedBytes,
            totalBytes: r.totalBytes,
            speed: parsed.sample.speed,
            eta: parsed.sample.eta,
          })
          break
        }
        case 'postprocess':
          if (parsed.status === 'started' || parsed.status === 'processing') {
            const p = parsed.processor
            const stage = /merger/i.test(p)
              ? tk.stage.merging
              : /extractaudio/i.test(p)
              ? tk.stage.converting
              : tk.stage.processing
            onProgress({ status: 'processing', stage, progress: null, speed: null, eta: null })
          }
          break
        case 'path':
          finalPath = parsed.path
          break
        default:
          break
      }
    })
    const offAbort = signal.onAbort(() => {
      void this.engine.cancel(task.id).catch(() => undefined)
    })

    try {
      await this.engine.runDownload(task.id, url, args)
    } catch (err) {
      if (signal.aborted || nativeErrorCode(err) === 'CANCELED') throw new AbortError()
      throw mapYtDlpError(nativeErrorMessage(err), null)
    } finally {
      sub.remove()
      offAbort()
    }
    if (signal.aborted) throw new AbortError()

    const produced: string | null = finalPath
    if (!produced) throw mediaError('NO_MEDIA')
    if (!produced.toLowerCase().endsWith(`.${request.format}`)) throw mediaError('FFMPEG', produced)

    onProgress({ status: 'processing', stage: tk.stage.saving, progress: 1, speed: null, eta: null })
    const displayName = `${sanitizeFilename(request.title)}.${request.format}`
    let saved
    try {
      saved = await this.engine.save(produced, displayName, MIME[request.format], request.saveLocation)
    } catch (err) {
      throw mediaError('DISK', nativeErrorMessage(err))
    }
    await this.engine.removeTaskTemp(task.id).catch(() => undefined)
    return { fileUri: saved.uri, fileName: saved.name, fileSize: saved.size }
  }

  async cleanup(taskId: string): Promise<void> {
    await this.engine.removeTaskTemp(taskId).catch(() => undefined)
  }
}
