import { tk } from '../i18n/tk'
import { Canceller, Emitter } from './emitter'
import { MediaError, mediaError, toErrorMessage } from './errors'
import type { DownloadRequest, DownloadTask, TaskStatus } from './types'
import { canTransition, isActive, isFinished } from './taskState'

export type ProgressPatch = Partial<
  Pick<DownloadTask, 'stage' | 'progress' | 'downloadedBytes' | 'totalBytes' | 'speed' | 'eta' | 'status'>
>

export interface RunResult {
  fileUri: string
  fileName: string
  fileSize: number | null
}

export interface DownloadRunner {
  run(task: DownloadTask, onProgress: (p: ProgressPatch) => void, signal: Canceller<AbortReason>): Promise<RunResult>
  cleanup(taskId: string): Promise<void>
}

export type AbortReason = 'pause' | 'cancel' | 'shutdown'

export interface QueueOptions {
  maxConcurrent: () => number
  /** Minimum interval between progress events per task (ms). Status changes are never throttled. */
  progressIntervalMs?: number
  now?: () => number
  idFactory?: () => string
}

export type QueueEvents = {
  updated: [DownloadTask]
  removed: [string]
  completed: [DownloadTask]
  failed: [DownloadTask]
  changed: []
}

const randomId = (): string =>
  `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`.replace(/[^a-z0-9]/g, '').slice(0, 20)

class AbortError extends Error {
  constructor() {
    super('Aborted')
    this.name = 'AbortError'
  }
}

const sameJob = (a: DownloadRequest, b: DownloadRequest): boolean =>
  a.url === b.url && a.format === b.format && a.quality === b.quality

/**
 * In-memory download queue with a concurrency limit, pause/resume/cancel/retry, duplicate
 * detection and strict state transitions. Persisted by the caller via the "changed" event.
 */
export class DownloadQueue extends Emitter<QueueEvents> {
  private readonly tasks = new Map<string, DownloadTask>()
  private readonly controllers = new Map<string, Canceller<AbortReason>>()
  private readonly lastEmit = new Map<string, number>()
  private readonly pendingEmit = new Map<string, ReturnType<typeof setTimeout>>()
  private readonly now: () => number
  private readonly newId: () => string
  private stopped = false

  constructor(private readonly runner: DownloadRunner, private readonly opts: QueueOptions) {
    super()
    this.now = opts.now ?? Date.now
    this.newId = opts.idFactory ?? randomId
  }

  list(): DownloadTask[] {
    return [...this.tasks.values()].sort((a, b) => b.createdAt - a.createdAt)
  }

  get(id: string): DownloadTask {
    const t = this.tasks.get(id)
    if (!t) throw new MediaError('INVALID_STATE', tk.errors.gone)
    return t
  }

  activeIds(): Set<string> {
    return new Set(
      this.list()
        .filter(t => !isFinished(t.status))
        .map(t => t.id),
    )
  }

  /** Restores tasks persisted from a previous session. Interrupted work comes back paused. */
  restore(saved: DownloadTask[]): void {
    for (const t of saved) {
      if (this.tasks.has(t.id)) continue
      const interrupted = t.status === 'downloading' || t.status === 'processing' || t.status === 'queued'
      this.tasks.set(t.id, {
        ...t,
        status: interrupted ? 'paused' : t.status,
        stage: interrupted ? tk.stage.interrupted : t.stage,
        speed: null,
        eta: null,
      })
    }
    this.emit('changed')
  }

  enqueue(request: DownloadRequest): DownloadTask {
    const dup = this.list().find(t => !isFinished(t.status) && sameJob(t.request, request))
    if (dup) {
      throw mediaError('DUPLICATE')
    }
    const task: DownloadTask = {
      id: this.newId(),
      request,
      status: 'queued',
      stage: tk.stage.waiting,
      progress: 0,
      downloadedBytes: 0,
      totalBytes: request.estimatedSize,
      speed: null,
      eta: null,
      fileUri: null,
      fileName: null,
      fileSize: null,
      error: null,
      createdAt: this.now(),
      startedAt: null,
      completedAt: null,
      attempts: 0,
    }
    this.tasks.set(task.id, task)
    this.emitUpdate(task, true)
    this.pump()
    return task
  }

  pause(id: string): DownloadTask {
    const t = this.get(id)
    if (t.status === 'processing') {
      throw new MediaError('INVALID_STATE', tk.errors.CANNOT_PAUSE_PROCESSING)
    }
    if (t.status === 'queued') return this.transition(id, 'paused', { stage: tk.stage.paused, speed: null, eta: null })
    if (t.status === 'downloading') {
      const updated = this.transition(id, 'paused', { stage: tk.stage.paused, speed: null, eta: null })
      this.controllers.get(id)?.abort('pause')
      return updated
    }
    throw mediaError('INVALID_STATE')
  }

  resume(id: string): DownloadTask {
    const t = this.get(id)
    if (t.status !== 'paused') throw mediaError('INVALID_STATE')
    const updated = this.transition(id, 'queued', { stage: tk.stage.waiting, error: null })
    this.pump()
    return updated
  }

  cancel(id: string): DownloadTask {
    const t = this.get(id)
    if (!canTransition(t.status, 'canceled')) {
      throw mediaError('INVALID_STATE')
    }
    const running = this.controllers.get(id)
    const updated = this.transition(id, 'canceled', {
      stage: tk.stage.canceled,
      speed: null,
      eta: null,
      completedAt: this.now(),
    })
    if (running) running.abort('cancel')
    else void this.runner.cleanup(id)
    this.pump()
    return updated
  }

  retry(id: string): DownloadTask {
    const t = this.get(id)
    if (t.status !== 'failed' && t.status !== 'canceled') {
      throw mediaError('INVALID_STATE')
    }
    const dup = this.list().find(o => o.id !== id && !isFinished(o.status) && sameJob(o.request, t.request))
    if (dup) throw mediaError('DUPLICATE')
    const updated = this.transition(id, 'queued', {
      stage: tk.stage.waiting,
      error: null,
      progress: 0,
      downloadedBytes: 0,
      speed: null,
      eta: null,
      completedAt: null,
    })
    this.pump()
    return updated
  }

  remove(id: string): void {
    const t = this.tasks.get(id)
    if (!t) return
    if (isActive(t.status) || t.status === 'queued' || t.status === 'paused') this.cancel(id)
    this.tasks.delete(id)
    this.clearTimers(id)
    this.emit('removed', id)
    this.emit('changed')
  }

  clearFinished(): void {
    for (const t of this.list()) if (isFinished(t.status)) this.remove(t.id)
  }

  /** Called on app quit: stops running work but keeps it resumable next launch. */
  shutdown(): void {
    this.stopped = true
    for (const [id, c] of this.controllers) {
      const t = this.tasks.get(id)
      if (t) this.tasks.set(id, { ...t, status: 'paused', stage: tk.stage.interrupted, speed: null, eta: null })
      c.abort('shutdown')
    }
    for (const id of this.pendingEmit.keys()) this.clearTimers(id)
    this.emit('changed')
  }

  /** Re-checks the queue (e.g. after the concurrency setting changes). */
  pump(): void {
    if (this.stopped) return
    const max = Math.max(1, this.opts.maxConcurrent())
    let running = [...this.tasks.values()].filter(t => isActive(t.status)).length
    const queued = [...this.tasks.values()].filter(t => t.status === 'queued').sort((a, b) => a.createdAt - b.createdAt)
    for (const t of queued) {
      if (running >= max) break
      running++
      void this.start(t.id)
    }
  }

  private async start(id: string): Promise<void> {
    const controller = new Canceller<AbortReason>()
    this.controllers.set(id, controller)
    const started = this.transition(id, 'downloading', {
      stage: tk.stage.starting,
      startedAt: this.now(),
      attempts: this.get(id).attempts + 1,
      error: null,
    })

    try {
      const result = await this.runner.run(started, patch => this.onProgress(id, patch, controller), controller)
      if (controller.aborted) throw new AbortError()
      const done = this.transition(id, 'completed', {
        stage: tk.stage.completed,
        progress: 1,
        speed: null,
        eta: null,
        fileUri: result.fileUri,
        fileName: result.fileName,
        fileSize: result.fileSize,
        totalBytes: result.fileSize ?? this.get(id).totalBytes,
        completedAt: this.now(),
      })
      this.emit('completed', done)
    } catch (err) {
      const reason = controller.aborted ? controller.reason : undefined
      if (reason === 'cancel') {
        await this.runner.cleanup(id).catch(() => undefined)
      } else if (reason === 'pause' || reason === 'shutdown') {
        // Partial files stay in the task's temp folder so yt-dlp can continue (--continue).
      } else if (this.tasks.has(id)) {
        const message = toErrorMessage(err)
        const current = this.get(id)
        if (canTransition(current.status, 'failed')) {
          const failed = this.transition(id, 'failed', {
            stage: tk.stage.failed,
            error: message,
            speed: null,
            eta: null,
            completedAt: this.now(),
          })
          this.emit('failed', failed)
        }
      }
    } finally {
      this.controllers.delete(id)
      this.pump()
    }
  }

  private onProgress(id: string, patch: ProgressPatch, signal: Canceller<AbortReason>): void {
    if (signal.aborted) return
    const t = this.tasks.get(id)
    if (!t || !isActive(t.status)) return
    if (patch.status && patch.status !== t.status) {
      if (canTransition(t.status, patch.status)) this.transition(id, patch.status, patch)
      return
    }
    const { status: _ignored, ...rest } = patch
    void _ignored
    const next = { ...t, ...rest }
    this.tasks.set(id, next)
    this.emitUpdate(next, false)
  }

  private transition(id: string, to: TaskStatus, patch: Partial<DownloadTask> = {}): DownloadTask {
    const t = this.get(id)
    if (t.status !== to && !canTransition(t.status, to)) {
      throw new MediaError('INVALID_STATE', `${tk.errors.INVALID_STATE} (${t.status} → ${to})`)
    }
    const next: DownloadTask = { ...t, ...patch, status: to }
    this.tasks.set(id, next)
    this.emitUpdate(next, true)
    this.emit('changed')
    return next
  }

  private emitUpdate(task: DownloadTask, immediate: boolean): void {
    const interval = this.opts.progressIntervalMs ?? 150
    const last = this.lastEmit.get(task.id) ?? 0
    const elapsed = this.now() - last
    if (immediate || interval <= 0 || elapsed >= interval) {
      this.clearTimers(task.id)
      this.lastEmit.set(task.id, this.now())
      this.emit('updated', task)
      return
    }
    if (this.pendingEmit.has(task.id)) return
    this.pendingEmit.set(
      task.id,
      setTimeout(() => {
        this.pendingEmit.delete(task.id)
        const latest = this.tasks.get(task.id)
        if (latest) {
          this.lastEmit.set(task.id, this.now())
          this.emit('updated', latest)
        }
      }, interval - elapsed),
    )
  }

  private clearTimers(id: string): void {
    const p = this.pendingEmit.get(id)
    if (p) clearTimeout(p)
    this.pendingEmit.delete(id)
  }
}
