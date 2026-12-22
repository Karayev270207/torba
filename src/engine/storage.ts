import type { EngineApi } from './native'

/** JSON persistence in app-private storage with write coalescing. */
export class JsonStore {
  private timers = new Map<string, ReturnType<typeof setTimeout>>()
  private pending = new Map<string, unknown>()

  constructor(private readonly engine: Pick<EngineApi, 'readStore' | 'writeStore'>) {}

  async read<T>(key: string, fallback: T): Promise<T> {
    try {
      const raw = await this.engine.readStore(key)
      return raw ? (JSON.parse(raw) as T) : fallback
    } catch {
      return fallback
    }
  }

  /** Saves after `delayMs` (later calls replace earlier values). */
  write(key: string, value: unknown, delayMs = 400): void {
    this.pending.set(key, value)
    const t = this.timers.get(key)
    if (t) clearTimeout(t)
    this.timers.set(
      key,
      setTimeout(() => void this.flush(key), delayMs),
    )
  }

  async flush(key?: string): Promise<void> {
    const keys = key ? [key] : [...this.pending.keys()]
    for (const k of keys) {
      const t = this.timers.get(k)
      if (t) clearTimeout(t)
      this.timers.delete(k)
      if (!this.pending.has(k)) continue
      const v = this.pending.get(k)
      this.pending.delete(k)
      try {
        await this.engine.writeStore(k, JSON.stringify(v))
      } catch {
        /* best effort */
      }
    }
  }
}
