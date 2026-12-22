import { create } from 'zustand'
import type { DownloadTask } from '../core/types'

interface DownloadState {
  tasks: Record<string, DownloadTask>
  setAll: (list: DownloadTask[]) => void
  upsert: (t: DownloadTask) => void
  remove: (id: string) => void
}

export const useDownloadStore = create<DownloadState>(set => ({
  tasks: {},
  setAll: list => set({ tasks: Object.fromEntries(list.map(t => [t.id, t])) }),
  upsert: t => set(s => ({ tasks: { ...s.tasks, [t.id]: t } })),
  remove: id =>
    set(s => {
      const next = { ...s.tasks }
      delete next[id]
      return { tasks: next }
    }),
}))

export function taskList(tasks: Record<string, DownloadTask>): DownloadTask[] {
  return Object.values(tasks).sort((a, b) => b.createdAt - a.createdAt)
}
