import { AppState, PermissionsAndroid, Platform } from 'react-native'
import { isFinished } from './core/taskState'
import { DownloadQueue } from './core/queue'
import type { DownloadRequest, DownloadTask, HistoryEntry, MediaInfo } from './core/types'
import { analyzeUrl } from './engine/analyze'
import { AndroidDownloader } from './engine/downloader'
import { Engine } from './engine/native'
import { JsonStore } from './engine/storage'
import { tk } from './i18n/tk'
import { useDownloadStore } from './store/downloadStore'
import { useEngineStore } from './store/engineStore'
import { historyEntryFromTask, useHistoryStore } from './store/historyStore'
import { onSettingsChange, sanitizeSettings, useSettingsStore } from './store/settingsStore'
import { toast } from './store/toastStore'

const DAY = 24 * 60 * 60 * 1000

const store = new JsonStore(Engine)

export const queue = new DownloadQueue(new AndroidDownloader(Engine), {
  maxConcurrent: () => useSettingsStore.getState().settings.maxConcurrent,
  progressIntervalMs: 250,
})

let started = false

/** Called once at app start: loads persisted state, wires events and starts the engine. */
export async function bootstrap(): Promise<void> {
  if (started) return
  started = true

  const [settings, history, tasks] = await Promise.all([
    store.read<unknown>('settings', {}),
    store.read<HistoryEntry[]>('history', []),
    store.read<DownloadTask[]>('queue', []),
  ])
  useSettingsStore.getState().set(sanitizeSettings(settings))
  useHistoryStore.getState().setAll(Array.isArray(history) ? history : [])

  queue.on('updated', t => {
    useDownloadStore.getState().upsert(t)
    scheduleNotification()
  })
  queue.on('removed', id => useDownloadStore.getState().remove(id))
  queue.on('changed', () => {
    store.write(
      'queue',
      queue.list().filter(t => !isFinished(t.status) || t.status === 'failed'),
    )
    scheduleNotification()
  })
  const record = (t: DownloadTask): void => {
    const e = historyEntryFromTask(t)
    if (e) useHistoryStore.getState().upsert(e)
  }
  queue.on('completed', t => {
    record(t)
    toast.success(tk.toast.completed, t.request.title)
  })
  queue.on('failed', t => {
    record(t)
    toast.error(tk.toast.failed, t.error ?? t.request.title)
  })

  useHistoryStore.subscribe(s => store.write('history', s.entries))
  onSettingsChange((next, prev) => {
    store.write('settings', next, 100)
    if (next.maxConcurrent !== prev.maxConcurrent) queue.pump()
    if (next.notifications && !prev.notifications) void requestNotificationPermission()
    if (!next.notifications) void Engine.setForegroundStatus(false, '', '', -1)
  })

  // Interrupted downloads from the last session come back paused.
  queue.restore(Array.isArray(tasks) ? tasks : [])
  useDownloadStore.getState().setAll(queue.list())

  AppState.addEventListener('change', s => {
    if (s === 'background') void store.flush()
  })

  await startEngine()
}

async function startEngine(): Promise<void> {
  const es = useEngineStore.getState()
  es.set({ status: 'starting', error: null })
  try {
    const version = await Engine.init()
    useEngineStore.getState().set({ status: 'ready', ytdlpVersion: version })
  } catch (err) {
    useEngineStore.getState().set({ status: 'error', error: err instanceof Error ? err.message : String(err) })
    return
  }
  const s = useSettingsStore.getState().settings
  if (s.notifications) void requestNotificationPermission()
  if (s.autoUpdateYtDlp && Date.now() - s.lastYtDlpUpdateCheck > DAY) void updateYtDlp(false)
}

/** Updates yt-dlp from its GitHub releases (sites change often). */
export async function updateYtDlp(userInitiated: boolean): Promise<void> {
  const es = useEngineStore.getState()
  if (es.updating || es.status !== 'ready') return
  es.set({ updating: true })
  try {
    const result = await Engine.updateYtDlp()
    const version = await Engine.ytDlpVersion()
    useEngineStore.getState().set({ ytdlpVersion: version })
    useSettingsStore.getState().update({ lastYtDlpUpdateCheck: Date.now() })
    if (userInitiated) {
      if (result === 'DONE') toast.success(tk.settings.updated, version)
      else toast.info(tk.settings.upToDate, version)
    }
  } catch (err) {
    if (userInitiated) toast.error(tk.settings.updateFailed, err instanceof Error ? err.message : String(err))
  } finally {
    useEngineStore.getState().set({ updating: false })
  }
}

export function analyze(href: string): Promise<MediaInfo> {
  return analyzeUrl(Engine, href)
}

export function startDownload(req: DownloadRequest): DownloadTask {
  const t = queue.enqueue(req)
  useDownloadStore.getState().upsert(t)
  return t
}

async function requestNotificationPermission(): Promise<void> {
  if (Platform.OS !== 'android' || Platform.Version < 33) return
  try {
    await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS)
  } catch {
    /* ignore */
  }
}

// ----- foreground notification (keeps downloads alive in the background) -----------------------

let notifTimer: ReturnType<typeof setTimeout> | null = null
let notifActive = false

function scheduleNotification(): void {
  if (notifTimer) return
  notifTimer = setTimeout(() => {
    notifTimer = null
    void updateNotification()
  }, 1000)
}

async function updateNotification(): Promise<void> {
  const enabled = useSettingsStore.getState().settings.notifications
  const active = queue.list().filter(t => t.status === 'downloading' || t.status === 'processing')
  const waiting = queue.list().filter(t => t.status === 'queued').length
  if (!enabled || active.length === 0) {
    if (notifActive && waiting === 0) {
      notifActive = false
      await Engine.setForegroundStatus(false, '', '', -1).catch(() => false)
    }
    return
  }
  const known = active.filter(t => t.progress != null)
  const pct =
    known.length === active.length && known.length > 0
      ? Math.round((known.reduce((s, t) => s + (t.progress ?? 0), 0) / known.length) * 100)
      : -1
  const first = active[0]!
  const title = active.length === 1 ? first.request.title : tk.notif.downloading(active.length)
  const text = `${first.stage}${pct >= 0 ? ` · ${pct}%` : ''}`
  notifActive = (await Engine.setForegroundStatus(true, title, text, pct).catch(() => false)) || notifActive
}
