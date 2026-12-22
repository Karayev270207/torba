import { create } from 'zustand'
import { qualityLabel } from '../core/format'
import type { DownloadTask, HistoryEntry } from '../core/types'

const MAX = 1000

export function historyEntryFromTask(task: DownloadTask): HistoryEntry | null {
  if (task.status !== 'completed' && task.status !== 'failed' && task.status !== 'canceled') return null
  const r = task.request
  return {
    id: task.id,
    title: r.title,
    thumbnail: r.thumbnail,
    sourceUrl: r.url,
    sourceName: r.source.name,
    format: r.format,
    qualityLabel: qualityLabel(r.format, r.quality),
    fileSize: task.fileSize,
    date: task.completedAt ?? Date.now(),
    fileUri: task.fileUri,
    fileName: task.fileName,
    status: task.status,
    error: task.error,
  }
}

interface HistoryState {
  entries: HistoryEntry[]
  setAll: (e: HistoryEntry[]) => void
  upsert: (e: HistoryEntry) => void
  remove: (id: string) => void
  forgetUri: (uri: string) => void
  clear: () => void
}

export const useHistoryStore = create<HistoryState>((set, get) => ({
  entries: [],
  setAll: e => set({ entries: [...e].sort((a, b) => b.date - a.date).slice(0, MAX) }),
  upsert: e => set({ entries: [e, ...get().entries.filter(x => x.id !== e.id)].slice(0, MAX) }),
  remove: id => set({ entries: get().entries.filter(x => x.id !== id) }),
  forgetUri: uri => set({ entries: get().entries.map(x => (x.fileUri === uri ? { ...x, fileUri: null } : x)) }),
  clear: () => set({ entries: [] }),
}))
