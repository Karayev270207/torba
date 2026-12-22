import { create } from 'zustand'

interface EngineState {
  status: 'starting' | 'ready' | 'error'
  error: string | null
  ytdlpVersion: string
  updating: boolean
  set: (p: Partial<Omit<EngineState, 'set'>>) => void
}

export const useEngineStore = create<EngineState>(set => ({
  status: 'starting',
  error: null,
  ytdlpVersion: '',
  updating: false,
  set: p => set(p),
}))
