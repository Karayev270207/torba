import { create } from 'zustand'
import type { MediaInfo, OutputFormat } from '../core/types'
import { validateMediaUrl } from '../core/url'

type Status = 'idle' | 'analyzing' | 'ready' | 'error'

interface AnalyzeState {
  url: string
  status: Status
  error: string | null
  media: MediaInfo | null
  preferredFormat: OutputFormat | null
  sheetOpen: boolean
  setUrl: (url: string) => void
  setPreferredFormat: (f: OutputFormat) => void
  analyze: (run: (href: string) => Promise<MediaInfo>) => Promise<void>
  closeSheet: () => void
  reset: () => void
}

export const useAnalyzeStore = create<AnalyzeState>((set, get) => ({
  url: '',
  status: 'idle',
  error: null,
  media: null,
  preferredFormat: null,
  sheetOpen: false,
  setUrl: url => set({ url, ...(get().status === 'error' ? { status: 'idle' as const, error: null } : {}) }),
  setPreferredFormat: f => set({ preferredFormat: f }),
  analyze: async run => {
    const v = validateMediaUrl(get().url)
    if (!v.ok) {
      set({ status: 'error', error: v.error })
      return
    }
    set({ status: 'analyzing', error: null, media: null })
    try {
      const media = await run(v.href)
      const cur = validateMediaUrl(get().url)
      if (cur.ok && cur.href === v.href && get().status === 'analyzing')
        set({ status: 'ready', media, sheetOpen: true })
    } catch (err) {
      set({ status: 'error', error: err instanceof Error ? err.message : String(err) })
    }
  },
  closeSheet: () => set({ sheetOpen: false }),
  reset: () => set({ url: '', status: 'idle', error: null, media: null, sheetOpen: false }),
}))
