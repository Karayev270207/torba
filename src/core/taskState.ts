import type { TaskStatus } from './types'

/**
 * Allowed download-task state transitions.
 *
 *   queued ──► downloading ──► processing ──► completed
 *     │  ▲         │   │            │
 *     │  │         ▼   ▼            ▼
 *     │  └──── paused  failed ◄─────┘
 *     ▼            │     │
 *   canceled ◄─────┴─────┘ (retry: failed/canceled → queued)
 */
const TRANSITIONS: Record<TaskStatus, readonly TaskStatus[]> = {
  queued: ['downloading', 'paused', 'canceled'],
  downloading: ['processing', 'paused', 'failed', 'canceled', 'completed', 'queued'],
  processing: ['completed', 'failed', 'canceled'],
  paused: ['queued', 'canceled'],
  completed: [],
  failed: ['queued', 'canceled'],
  canceled: ['queued'],
}

export function canTransition(from: TaskStatus, to: TaskStatus): boolean {
  return TRANSITIONS[from].includes(to)
}

export const ACTIVE_STATUSES: readonly TaskStatus[] = ['downloading', 'processing']
export const FINISHED_STATUSES: readonly TaskStatus[] = ['completed', 'failed', 'canceled']

export function isActive(s: TaskStatus): boolean {
  return ACTIVE_STATUSES.includes(s)
}

export function isFinished(s: TaskStatus): boolean {
  return FINISHED_STATUSES.includes(s)
}
