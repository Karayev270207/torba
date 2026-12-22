import { create } from 'zustand'
import { AUDIO_BITRATES, DEFAULT_SETTINGS, VIDEO_HEIGHTS, type AppSettings } from '../core/types'

/** Validates persisted settings field by field, falling back to defaults. */
export function sanitizeSettings(raw: unknown): AppSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof AppSettings, unknown>>
  const d = DEFAULT_SETTINGS
  const pick = <K extends keyof AppSettings>(k: K, ok: (v: unknown) => boolean): AppSettings[K] =>
    ok(r[k]) ? (r[k] as AppSettings[K]) : d[k]
  return {
    appearance: pick('appearance', v => v === 'system' || v === 'light' || v === 'dark'),
    saveLocation: pick('saveLocation', v => v === 'media' || v === 'download'),
    defaultFormat: pick('defaultFormat', v => v === 'mp4' || v === 'mp3'),
    defaultVideoQuality: pick('defaultVideoQuality', v => (VIDEO_HEIGHTS as readonly unknown[]).includes(v)),
    defaultAudioBitrate: pick('defaultAudioBitrate', v => (AUDIO_BITRATES as readonly unknown[]).includes(v)),
    maxConcurrent: pick('maxConcurrent', v => Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 4),
    notifications: pick('notifications', v => typeof v === 'boolean'),
    autoUpdateYtDlp: pick('autoUpdateYtDlp', v => typeof v === 'boolean'),
    lastYtDlpUpdateCheck: pick('lastYtDlpUpdateCheck', v => typeof v === 'number' && v >= 0),
  }
}

interface SettingsState {
  settings: AppSettings
  loaded: boolean
  set: (s: AppSettings) => void
  update: (patch: Partial<AppSettings>) => AppSettings
}

type Listener = (next: AppSettings, prev: AppSettings) => void
const listeners = new Set<Listener>()
export function onSettingsChange(fn: Listener): () => void {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  settings: DEFAULT_SETTINGS,
  loaded: false,
  set: s => set({ settings: s, loaded: true }),
  update: patch => {
    const prev = get().settings
    const next = sanitizeSettings({ ...prev, ...patch })
    set({ settings: next })
    listeners.forEach(fn => fn(next, prev))
    return next
  },
}))
