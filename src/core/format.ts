import type { Appearance } from './types'

export function formatBytes(bytes: number | null | undefined, digits = 1): string {
  if (bytes == null || !Number.isFinite(bytes) || bytes < 0) return '—'
  if (bytes < 1024) return `${Math.round(bytes)} B`
  const units = ['KB', 'MB', 'GB', 'TB']
  let v = bytes / 1024
  let i = 0
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024
    i++
  }
  return `${v.toFixed(v >= 100 ? 0 : digits)} ${units[i]}`
}

export function formatSpeed(bps: number | null | undefined): string {
  if (bps == null || !Number.isFinite(bps) || bps <= 0) return '—'
  return `${formatBytes(bps)}/s`
}

export function formatDuration(totalSec: number | null | undefined): string {
  if (totalSec == null || !Number.isFinite(totalSec) || totalSec < 0) return '—'
  const s = Math.round(totalSec)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  const mm = h > 0 ? String(m).padStart(2, '0') : String(m)
  return `${h > 0 ? `${h}:` : ''}${mm}:${String(sec).padStart(2, '0')}`
}

/** Remaining time in Turkmen: "45 sek galdy", "3 min 12 sek galdy", "1 sag 5 min galdy". */
export function formatEta(sec: number | null | undefined): string {
  if (sec == null || !Number.isFinite(sec) || sec < 0) return '—'
  if (sec < 60) return `${Math.max(1, Math.round(sec))} sek galdy`
  if (sec < 3600) return `${Math.floor(sec / 60)} min ${Math.round(sec % 60)} sek galdy`
  return `${Math.floor(sec / 3600)} sag ${Math.floor((sec % 3600) / 60)} min galdy`
}

export function qualityLabel(format: 'mp4' | 'mp3', quality: number | null): string {
  if (format === 'mp3') return quality ? `MP3 · ${quality} kbps` : 'MP3'
  if (!quality) return 'MP4 · Iň gowusy'
  return `MP4 · ${quality}p`
}

const pad = (n: number): string => String(n).padStart(2, '0')

/** 12.12.2026 */
export function formatDate(ts: number): string {
  const d = new Date(ts)
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`
}

/** 12.12.2026 14:05 */
export function formatDateTime(ts: number): string {
  const d = new Date(ts)
  return `${formatDate(ts)} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function resolveTheme(mode: Appearance, systemPrefersDark: boolean): 'dark' | 'light' {
  if (mode === 'dark') return 'dark'
  if (mode === 'light') return 'light'
  return systemPrefersDark ? 'dark' : 'light'
}
