import { tk } from '../i18n/tk'

export type MediaErrorCode =
  | 'UNSUPPORTED'
  | 'RESTRICTED'
  | 'DRM'
  | 'UNAVAILABLE'
  | 'NOT_FOUND'
  | 'NETWORK'
  | 'RATE_LIMITED'
  | 'GEO_BLOCKED'
  | 'LIVE'
  | 'PLAYLIST'
  | 'NO_MEDIA'
  | 'FFMPEG'
  | 'DISK'
  | 'ENGINE'
  | 'TIMEOUT'
  | 'DUPLICATE'
  | 'INVALID_STATE'
  | 'UNKNOWN'

export class MediaError extends Error {
  constructor(readonly code: MediaErrorCode, message: string, readonly details?: string) {
    super(message)
    this.name = 'MediaError'
  }
}

const RULES: { test: RegExp; code: Exclude<MediaErrorCode, 'UNKNOWN'> }[] = [
  { test: /drm/i, code: 'DRM' },
  { test: /unsupported url|no suitable extractor|is not a valid url/i, code: 'UNSUPPORTED' },
  {
    test: /private video|this video is private|login required|log in|sign in to confirm|requires authentication|cookies|members[- ]only|join this channel|account|age[- ]restricted|confirm your age|inappropriate for some users/i,
    code: 'RESTRICTED',
  },
  {
    test: /available in your country|geo.?restrict|not available from your location|blocked in your country/i,
    code: 'GEO_BLOCKED',
  },
  { test: /http error 429|too many requests|rate.?limit/i, code: 'RATE_LIMITED' },
  { test: /http error 404|not found|does not exist/i, code: 'NOT_FOUND' },
  {
    test: /video unavailable|this video has been removed|is unavailable|no longer available|has been terminated/i,
    code: 'UNAVAILABLE',
  },
  {
    test: /unable to download webpage|getaddrinfo|timed out|timeout|connection (reset|refused|aborted)|network is unreachable|name resolution|ssl|certificate|urlopen error|read operation|incompleteread|remote end closed/i,
    code: 'NETWORK',
  },
  { test: /requested format is not available|no video formats found|no formats/i, code: 'NO_MEDIA' },
  { test: /no space left|disk full|errno 28|permission denied|access is denied/i, code: 'DISK' },
  { test: /ffmpeg|postprocessing|merging/i, code: 'FFMPEG' },
]

/** Extracts the meaningful "ERROR:" lines from yt-dlp's stderr. */
export function extractErrorLines(stderr: string): string {
  const lines = stderr
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(Boolean)
  const errors = lines.filter(l => /^ERROR:/i.test(l)).map(l => l.replace(/^ERROR:\s*/i, ''))
  return (errors.length ? errors : lines.slice(-3)).join('\n')
}

/** Maps yt-dlp stderr output to a user-facing MediaError. */
export function mapYtDlpError(stderr: string, exitCode: number | null): MediaError {
  const details = extractErrorLines(stderr)
  for (const rule of RULES) {
    if (rule.test.test(details)) return new MediaError(rule.code, messageFor(rule.code), details)
  }
  const short = details.split('\n')[0]?.slice(0, 240) ?? ''
  return new MediaError(
    'UNKNOWN',
    tk.errors.UNKNOWN(short || (exitCode != null ? `yt-dlp (${exitCode})` : '')),
    details,
  )
}

export function toErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message
  return typeof err === 'string' ? err : 'Unexpected error'
}

type KnownCode = Exclude<MediaErrorCode, 'UNKNOWN'>

export function messageFor(code: KnownCode): string {
  return tk.errors[code]
}

export function mediaError(code: KnownCode, details?: string): MediaError {
  return new MediaError(code, messageFor(code), details)
}
