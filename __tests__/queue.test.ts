import type { Canceller } from '../src/core/emitter'
import { DownloadQueue, type AbortReason, type DownloadRunner, type ProgressPatch } from '../src/core/queue'
import type { DownloadRequest, DownloadTask } from '../src/core/types'
import { tk } from '../src/i18n/tk'

type Job = {
  task: DownloadTask
  progress: (p: ProgressPatch) => void
  signal: Canceller<AbortReason>
  resolve: (v: { fileUri: string; fileName: string; fileSize: number }) => void
  reject: (e: unknown) => void
}

class FakeRunner implements DownloadRunner {
  jobs: Job[] = []
  cleaned: string[] = []
  run(task: DownloadTask, progress: (p: ProgressPatch) => void, signal: Canceller<AbortReason>) {
    return new Promise<{ fileUri: string; fileName: string; fileSize: number }>((resolve, reject) => {
      signal.onAbort(() => reject(new Error('Aborted')))
      this.jobs.push({ task, progress, signal, resolve, reject })
    })
  }
  async cleanup(id: string) {
    this.cleaned.push(id)
  }
}

const req = (n: number, over: Partial<DownloadRequest> = {}): DownloadRequest => ({
  url: `https://example.com/v${n}.mp4`,
  title: `Video ${n}`,
  thumbnail: null,
  durationSec: 10,
  source: { id: 'direct', name: 'Direct' },
  format: 'mp4',
  quality: 720,
  saveLocation: 'media',
  estimatedSize: 1000,
  ...over,
})
const flush = () => new Promise<void>(r => setTimeout(r, 0))

function setup(max = 2) {
  const runner = new FakeRunner()
  let id = 0
  const q = new DownloadQueue(runner, { maxConcurrent: () => max, progressIntervalMs: 0, idFactory: () => `t${++id}` })
  return { runner, q }
}

describe('DownloadQueue', () => {
  it('limits concurrency and completes with the saved file', async () => {
    const { runner, q } = setup(1)
    q.enqueue(req(1))
    q.enqueue(req(2))
    expect(runner.jobs).toHaveLength(1)
    runner.jobs[0]!.resolve({ fileUri: 'content://media/external/audio/media/1', fileName: 'Video 1.mp4', fileSize: 5 })
    await flush()
    expect(q.get('t1')).toMatchObject({ status: 'completed', fileName: 'Video 1.mp4', stage: tk.stage.completed })
    expect(q.get('t2').status).toBe('downloading')
  })
  it('rejects duplicates', () => {
    const { q } = setup()
    q.enqueue(req(1))
    expect(() => q.enqueue(req(1))).toThrow(tk.errors.DUPLICATE)
    expect(() => q.enqueue(req(1, { format: 'mp3', quality: 192 }))).not.toThrow()
  })
  it('pause keeps partial data, resume restarts, cancel cleans up', async () => {
    const { runner, q } = setup()
    q.enqueue(req(1))
    q.pause('t1')
    await flush()
    expect(q.get('t1').status).toBe('paused')
    expect(runner.cleaned).toEqual([])
    q.resume('t1')
    expect(q.get('t1').status).toBe('downloading')
    q.cancel('t1')
    await flush()
    expect(q.get('t1').status).toBe('canceled')
    expect(runner.cleaned).toEqual(['t1'])
  })
  it('records failures and retries', async () => {
    const { runner, q } = setup()
    const failed = jest.fn()
    q.on('failed', failed)
    q.enqueue(req(1))
    runner.jobs[0]!.reject(new Error(tk.errors.NETWORK))
    await flush()
    expect(q.get('t1')).toMatchObject({ status: 'failed', error: tk.errors.NETWORK })
    expect(failed).toHaveBeenCalledTimes(1)
    q.retry('t1')
    expect(q.get('t1').status).toBe('downloading')
  })
  it('applies progress and refuses pausing while processing', () => {
    const { runner, q } = setup()
    q.enqueue(req(1))
    runner.jobs[0]!.progress({ progress: 0.5, speed: 1000 })
    expect(q.get('t1').progress).toBe(0.5)
    runner.jobs[0]!.progress({ status: 'processing', stage: tk.stage.merging })
    expect(q.get('t1').status).toBe('processing')
    expect(() => q.pause('t1')).toThrow(tk.errors.CANNOT_PAUSE_PROCESSING)
  })
  it('restores interrupted tasks as paused', () => {
    const { q } = setup()
    const t = { ...q.enqueue(req(5)), id: 'old', status: 'downloading' as const }
    const { q: q2 } = setup()
    q2.restore([t])
    expect(q2.get('old')).toMatchObject({ status: 'paused', stage: tk.stage.interrupted })
  })
})
