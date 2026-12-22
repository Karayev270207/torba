jest.mock('../specs/NativeMediaFlowEngine', () => ({ __esModule: true, default: {} }))

import { Canceller } from '../src/core/emitter'
import type { AbortReason } from '../src/core/queue'
import type { DownloadTask } from '../src/core/types'
import { analyzeUrl } from '../src/engine/analyze'
import { AbortError, AndroidDownloader } from '../src/engine/downloader'
import type { EngineApi, LineEvent } from '../src/engine/native'
import { JsonStore } from '../src/engine/storage'
import { sanitizeSettings } from '../src/store/settingsStore'
import { DEFAULT_SETTINGS } from '../src/core/types'
import { tk } from '../src/i18n/tk'
import { readFileSync } from 'fs'
import { join } from 'path'

function fakeEngine(script: (emit: (line: string) => void) => Promise<string>, overrides: Partial<EngineApi> = {}) {
  let listener: ((e: LineEvent) => void) | null = null
  const calls: {
    download?: [string, string, string[]]
    save?: [string, string, string, string]
    cancel: string[]
    removed: string[]
  } = {
    cancel: [],
    removed: [],
  }
  const engine = {
    taskTempDir: async (id: string) => `/data/cache/mf-tasks/${id}`,
    onLine: (fn: (e: LineEvent) => void) => {
      listener = fn
      return { remove: () => (listener = null) }
    },
    runDownload: async (taskId: string, url: string, args: string[]) => {
      calls.download = [taskId, url, args]
      return script(line => listener?.({ taskId, line }))
    },
    cancel: async (id: string) => {
      calls.cancel.push(id)
      return true
    },
    save: async (p: string, name: string, mime: string, loc: string) => {
      calls.save = [p, name, mime, loc]
      return { uri: 'content://media/external/video/media/42', name, size: 1234, folder: 'Movies/MediaFlow/' }
    },
    removeTaskTemp: async (id: string) => {
      calls.removed.push(id)
      return true
    },
    ...overrides,
  } as unknown as EngineApi
  return { engine, calls }
}

const task = (over: Partial<DownloadTask['request']> = {}): DownloadTask => ({
  id: 't1',
  request: {
    url: 'https://www.youtube.com/watch?v=abc&list=PL1',
    title: 'Ýaz: aýdym/klip',
    thumbnail: null,
    durationSec: 10,
    source: { id: 'youtube', name: 'YouTube' },
    format: 'mp4',
    quality: 1080,
    saveLocation: 'media',
    estimatedSize: null,
    ...over,
  },
  status: 'downloading',
  stage: '',
  progress: 0,
  downloadedBytes: 0,
  totalBytes: null,
  speed: null,
  eta: null,
  fileUri: null,
  fileName: null,
  fileSize: null,
  error: null,
  createdAt: 1,
  startedAt: 1,
  completedAt: null,
  attempts: 1,
})

describe('AndroidDownloader', () => {
  it('runs yt-dlp, reports real progress and saves to MediaStore', async () => {
    const { engine, calls } = fakeEngine(async emit => {
      emit('[youtube] abc: Downloading webpage')
      emit('MFFMT 137+140')
      emit('MFPROG 500|1000|NA|200|3|downloading|137')
      emit('MFPROG 1000|1000|NA|200|0|finished|137')
      emit('MFPROG 50|100|NA|200|1|downloading|140')
      emit('MFPP started|Merger')
      emit('MFPATH /data/cache/mf-tasks/t1/abc.mp4')
      return ''
    })
    const patches: Record<string, unknown>[] = []
    const r = await new AndroidDownloader(engine).run(task(), p => patches.push(p), new Canceller<AbortReason>())
    expect(calls.download![1]).toBe('https://www.youtube.com/watch?v=abc') // playlist param stripped
    expect(calls.download![2].at(-1)).toBe('--')
    expect(patches.some(p => p.progress === 0.25)).toBe(true)
    expect(patches.some(p => p.stage === tk.stage.downloadingStream('audio', 2, 2))).toBe(true)
    expect(patches.some(p => p.status === 'processing' && p.stage === tk.stage.merging)).toBe(true)
    expect(calls.save).toEqual(['/data/cache/mf-tasks/t1/abc.mp4', 'Ýaz aýdym klip.mp4', 'video/mp4', 'media'])
    expect(calls.removed).toEqual(['t1'])
    expect(r).toEqual({
      fileUri: 'content://media/external/video/media/42',
      fileName: 'Ýaz aýdym klip.mp4',
      fileSize: 1234,
    })
  })

  it('maps yt-dlp failures to Turkmen errors', async () => {
    const { engine } = fakeEngine(async () => {
      throw Object.assign(new Error('ERROR: [youtube] abc: Video unavailable'), { code: 'YTDLP_ERROR' })
    })
    await expect(
      new AndroidDownloader(engine).run(task(), () => undefined, new Canceller<AbortReason>()),
    ).rejects.toThrow(tk.errors.UNAVAILABLE)
  })

  it('cancels the native process when aborted', async () => {
    let rejectRun: (e: unknown) => void = () => undefined
    const { engine, calls } = fakeEngine(() => new Promise((_, rej) => (rejectRun = rej)))
    const signal = new Canceller<AbortReason>()
    const p = new AndroidDownloader(engine).run(task(), () => undefined, signal)
    await new Promise<void>(r => setTimeout(r, 0))
    signal.abort('pause')
    rejectRun(Object.assign(new Error('canceled'), { code: 'CANCELED' }))
    await expect(p).rejects.toBeInstanceOf(AbortError)
    expect(calls.cancel).toEqual(['t1'])
  })

  it('fails when the output is not the requested format', async () => {
    const { engine } = fakeEngine(async emit => {
      emit('MFPATH /data/cache/mf-tasks/t1/abc.webm')
      return ''
    })
    await expect(
      new AndroidDownloader(engine).run(task(), () => undefined, new Canceller<AbortReason>()),
    ).rejects.toThrow(tk.errors.FFMPEG)
  })
})

describe('analyzeUrl', () => {
  it('parses yt-dlp JSON into Turkmen quality options', async () => {
    const json = readFileSync(join(__dirname, 'fixtures', 'youtube-like.json'), 'utf8').replace(/\n/g, '')
    const engine = {
      runInfo: async (args: string[]) => (args.at(-1) === 'https://www.youtube.com/watch?v=abc123' ? json : ''),
    } as unknown as EngineApi
    const m = await analyzeUrl(engine, 'https://www.youtube.com/watch?v=abc123&si=x')
    expect(m.source.id).toBe('youtube')
    expect(m.videoOptions.length).toBe(5)
  })
  it('reports invalid links', async () => {
    await expect(analyzeUrl({} as EngineApi, 'ftp://x.com')).rejects.toThrow(tk.errors.onlyHttp)
  })
})

describe('persistence', () => {
  it('sanitises stored settings field by field', () => {
    expect(sanitizeSettings({ appearance: 'neon', maxConcurrent: 3, defaultAudioBitrate: 7 })).toEqual({
      ...DEFAULT_SETTINGS,
      maxConcurrent: 3,
    })
  })
  it('coalesces writes and survives bad JSON', async () => {
    const data: Record<string, string> = { bad: '{oops' }
    const s = new JsonStore({
      readStore: async (k: string) => data[k] ?? null,
      writeStore: async (k: string, v: string) => {
        data[k] = v
        return true
      },
    })
    s.write('a', { x: 1 })
    s.write('a', { x: 2 })
    await s.flush()
    expect(JSON.parse(data.a!)).toEqual({ x: 2 })
    expect(await s.read('bad', 'fallback')).toBe('fallback')
  })
})
