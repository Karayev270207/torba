/** Tiny typed event emitter (React Native has no Node "events" module). */
export class Emitter<E extends Record<string, unknown[]>> {
  private listeners: { [K in keyof E]?: Set<(...args: E[K]) => void> } = {}

  on<K extends keyof E>(event: K, fn: (...args: E[K]) => void): () => void {
    const set = (this.listeners[event] ??= new Set())
    set.add(fn)
    return () => {
      set.delete(fn)
    }
  }

  emit<K extends keyof E>(event: K, ...args: E[K]): void {
    this.listeners[event]?.forEach(fn => fn(...args))
  }
}

/**
 * Minimal cancellation token with a reason (React Native's AbortController polyfill does not
 * reliably support abort reasons).
 */
export class Canceller<R = string> {
  aborted = false
  reason: R | undefined
  private fns = new Set<(reason: R) => void>()

  onAbort(fn: (reason: R) => void): () => void {
    if (this.aborted) {
      fn(this.reason as R)
      return () => undefined
    }
    this.fns.add(fn)
    return () => {
      this.fns.delete(fn)
    }
  }

  abort(reason: R): void {
    if (this.aborted) return
    this.aborted = true
    this.reason = reason
    this.fns.forEach(fn => fn(reason))
    this.fns.clear()
  }
}
