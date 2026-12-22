import { FORMAT_PREFIX, PATH_PREFIX, POSTPROCESS_PREFIX, PROGRESS_PREFIX } from './formatSelector'

export interface ProgressSample {
  downloaded: number
  total: number | null
  speed: number | null
  eta: number | null
  status: string
  formatId: string | null
}

export type YtDlpLine =
  | { type: 'progress'; sample: ProgressSample }
  | { type: 'formats'; formatIds: string[] }
  | { type: 'path'; path: string }
  | { type: 'postprocess'; status: string; processor: string }
  | { type: 'other'; text: string }

const num = (v: string | undefined): number | null => {
  if (v == null || v === 'NA' || v === 'None' || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

/** Parses one stdout line produced by the templates in buildDownloadArgs(). */
export function parseYtDlpLine(line: string): YtDlpLine {
  const l = line.trim()
  if (l.startsWith(PROGRESS_PREFIX)) {
    const [d, t, te, sp, eta, status, fmt] = l.slice(PROGRESS_PREFIX.length).split('|')
    return {
      type: 'progress',
      sample: {
        downloaded: num(d) ?? 0,
        total: num(t) ?? num(te),
        speed: num(sp),
        eta: num(eta),
        status: status ?? 'downloading',
        formatId: fmt && fmt !== 'NA' ? fmt : null,
      },
    }
  }
  if (l.startsWith(FORMAT_PREFIX)) {
    return { type: 'formats', formatIds: l.slice(FORMAT_PREFIX.length).split('+').filter(Boolean) }
  }
  if (l.startsWith(PATH_PREFIX)) return { type: 'path', path: l.slice(PATH_PREFIX.length) }
  if (l.startsWith(POSTPROCESS_PREFIX)) {
    const [status, processor] = l.slice(POSTPROCESS_PREFIX.length).split('|')
    return { type: 'postprocess', status: status ?? '', processor: processor ?? '' }
  }
  return { type: 'other', text: l }
}

/**
 * Aggregates per-stream yt-dlp progress (video + audio downloaded separately) into one task-level
 * progress value. Each stream contributes equally until its size is known; byte counts are summed.
 */
export class ProgressAggregator {
  private parts: string[] = []
  private readonly done = new Map<string, number>()
  private current: { id: string; downloaded: number; total: number | null } | null = null

  setFormats(ids: string[]): void {
    this.parts = ids
  }

  get partCount(): number {
    return Math.max(1, this.parts.length)
  }

  partIndex(formatId: string | null): number {
    if (!formatId) return 0
    const i = this.parts.indexOf(formatId)
    return i < 0 ? 0 : i
  }

  update(s: ProgressSample): {
    progress: number | null
    downloadedBytes: number
    totalBytes: number | null
    part: number
  } {
    const id = s.formatId ?? '_'
    if (this.current && this.current.id !== id) {
      this.done.set(this.current.id, this.current.total ?? this.current.downloaded)
    }
    this.current = { id, downloaded: s.downloaded, total: s.total }
    if (s.status === 'finished') this.done.set(id, s.total ?? s.downloaded)

    const n = this.partCount
    const idx = this.partIndex(s.formatId)
    // yt-dlp downloads the requested streams sequentially, so every earlier part is complete.
    const finishedBefore = idx
    const frac = s.total && s.total > 0 ? Math.min(1, s.downloaded / s.total) : null

    let doneBytes = 0
    for (const [k, v] of this.done) if (k !== id) doneBytes += v
    const downloadedBytes = doneBytes + s.downloaded
    const totalBytes = s.total != null && idx === n - 1 ? doneBytes + s.total : null

    return {
      progress: frac == null ? null : Math.min(1, (finishedBefore + frac) / n),
      downloadedBytes,
      totalBytes,
      part: idx,
    }
  }
}
