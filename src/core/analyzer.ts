import { FormatSelectorService } from './formatSelector'
import { mediaError } from './errors'
import type { MediaInfo, SourceDescriptor } from './types'
import type { YtDlpInfo } from './ytdlpTypes'

const selector = new FormatSelectorService()

function pickThumbnail(info: YtDlpInfo): string | null {
  const candidates: string[] = []
  if (info.thumbnail) candidates.push(info.thumbnail)
  const sorted = [...(info.thumbnails ?? [])]
    .filter(t => t.url)
    .sort((a, b) => (b.preference ?? 0) - (a.preference ?? 0) || (b.width ?? 0) - (a.width ?? 0))
  for (const t of sorted) candidates.push(t.url!)
  // Prefer a JPEG/PNG (webp also works on Android) over https only.
  return candidates.find(u => /^https:\/\//i.test(u)) ?? null
}

/** Converts raw yt-dlp JSON into MediaInfo, rejecting playlists, live streams and DRM-only media. */
export function toMediaInfo(inputUrl: string, info: YtDlpInfo, source: SourceDescriptor): MediaInfo {
  if (info._type === 'playlist' || Array.isArray(info.entries)) throw mediaError('PLAYLIST')
  if (info.is_live || info.live_status === 'is_live' || info.live_status === 'is_upcoming') throw mediaError('LIVE')
  const analysis = selector.analyse(info)
  if (analysis.drmOnly) throw mediaError('DRM')
  if (!analysis.hasVideo && !analysis.hasAudio) throw mediaError('NO_MEDIA')
  return {
    url: inputUrl,
    webpageUrl: info.webpage_url ?? inputUrl,
    id: info.id ?? '',
    title: (info.title || info.fulltitle || 'Atsyz media').trim(),
    uploader: info.uploader ?? info.channel ?? null,
    durationSec: info.duration && info.duration > 0 ? info.duration : null,
    thumbnail: pickThumbnail(info),
    source,
    extractor: info.extractor_key ?? info.extractor ?? 'unknown',
    hasVideo: analysis.hasVideo,
    hasAudio: analysis.hasAudio,
    videoOptions: analysis.videoOptions,
    audioOptions: analysis.audioOptions,
  }
}
