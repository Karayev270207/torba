import { toMediaInfo } from '../core/analyzer'
import { MediaError, mapYtDlpError, mediaError } from '../core/errors'
import { buildInfoArgs } from '../core/formatSelector'
import { providerFor, detectSource } from '../core/sources'
import type { MediaInfo } from '../core/types'
import { validateMediaUrl } from '../core/url'
import type { YtDlpInfo } from '../core/ytdlpTypes'
import type { EngineApi } from './native'
import { nativeErrorMessage } from './native'

const ANALYZE_TIMEOUT_MS = 90_000

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(mediaError('TIMEOUT')), ms)
    p.then(
      v => {
        clearTimeout(t)
        resolve(v)
      },
      e => {
        clearTimeout(t)
        reject(e)
      },
    )
  })
}

/** Analyses a link with yt-dlp (metadata + formats only, nothing is downloaded). */
export async function analyzeUrl(engine: EngineApi, rawUrl: string): Promise<MediaInfo> {
  const v = validateMediaUrl(rawUrl)
  if (!v.ok) throw new MediaError('UNSUPPORTED', v.error)
  const provider = providerFor(v.url)
  const url = provider.prepareUrl(v.url).href
  let out: string
  try {
    out = await withTimeout(engine.runInfo(buildInfoArgs(url, provider.extraArgs())), ANALYZE_TIMEOUT_MS)
  } catch (err) {
    if (err instanceof MediaError) throw err
    throw mapYtDlpError(nativeErrorMessage(err), null)
  }
  let json: YtDlpInfo
  try {
    // yt-dlp prints the JSON on the last non-empty line
    const line = out.trim().split('\n').filter(Boolean).pop() ?? ''
    json = JSON.parse(line) as YtDlpInfo
  } catch {
    throw mediaError('NO_MEDIA')
  }
  return toMediaInfo(url, json, detectSource(v.url))
}
