import { AUDIO_BITRATES, VIDEO_HEIGHTS, type AudioOption, type DownloadRequest, type VideoOption } from './types'
import { tk } from '../i18n/tk'
import type { YtDlpFormat, YtDlpInfo } from './ytdlpTypes'

const TIER_TOLERANCE = 0.9
const BADGES: Record<number, string> = { 720: 'HD', 1080: 'Full HD', 1440: '2K', 2160: '4K' }

const isNone = (v: string | null | undefined): boolean => v === 'none'
const hasDrm = (f: YtDlpFormat): boolean => f.has_drm === true || f.has_drm === 'maybe'

/** Short side of a frame (yt-dlp's `res`): 1080 for both 1920×1080 and 1080×1920. */
export function shortSide(f: Pick<YtDlpFormat, 'width' | 'height'>): number | null {
  if (f.width && f.height) return Math.min(f.width, f.height)
  return f.height ?? null
}

/** Maps a pixel size to a standard tier, allowing slightly smaller encodes (e.g. 1072 → 1080). */
export function tierFor(side: number): number | null {
  let tier: number | null = null
  for (const t of VIDEO_HEIGHTS) if (side >= t * TIER_TOLERANCE) tier = t
  return tier
}

/**
 * Upper bound for yt-dlp's `-S res:N` that selects the best stream inside tier `t`: everything
 * below the next tier's lower bound. Null for the top tier (no limit).
 */
export function resLimitForTier(t: number): number | null {
  const idx = (VIDEO_HEIGHTS as readonly number[]).indexOf(t)
  if (idx < 0) throw new Error(`Unknown tier ${t}`)
  const next = VIDEO_HEIGHTS[idx + 1]
  return next ? Math.ceil(next * TIER_TOLERANCE) - 1 : null
}

export function formatSize(f: YtDlpFormat, durationSec: number | null): { bytes: number | null; approx: boolean } {
  if (f.filesize && f.filesize > 0) return { bytes: f.filesize, approx: false }
  if (f.filesize_approx && f.filesize_approx > 0) return { bytes: f.filesize_approx, approx: true }
  if (f.tbr && durationSec) return { bytes: Math.round(((f.tbr * 1000) / 8) * durationSec), approx: true }
  return { bytes: null, approx: true }
}

function codecName(c: string | null | undefined): string | null {
  if (!c || isNone(c)) return null
  const k = c.toLowerCase()
  if (k.startsWith('avc') || k.startsWith('h264')) return 'H.264'
  if (k.startsWith('hev') || k.startsWith('hvc') || k.startsWith('h265')) return 'H.265'
  if (k.startsWith('vp09') || k.startsWith('vp9')) return 'VP9'
  if (k.startsWith('av01') || k === 'av1') return 'AV1'
  if (k.startsWith('vp8')) return 'VP8'
  if (k.startsWith('mp4a') || k === 'aac') return 'AAC'
  if (k.startsWith('opus')) return 'Opus'
  if (k.startsWith('vorbis')) return 'Vorbis'
  if (k.startsWith('mp3')) return 'MP3'
  if (k.startsWith('flac')) return 'FLAC'
  return c.split('.')[0] ?? c
}

function allFormats(info: YtDlpInfo): YtDlpFormat[] {
  if (info.formats && info.formats.length) return info.formats
  if (info.format_id) {
    return [
      {
        format_id: info.format_id,
        ext: info.ext,
        vcodec: info.vcodec,
        acodec: info.acodec,
        width: info.width,
        height: info.height,
        fps: info.fps,
        tbr: info.tbr,
        abr: info.abr,
        filesize: info.filesize,
        filesize_approx: info.filesize_approx,
      },
    ]
  }
  return []
}

const AUDIO_EXTS = new Set(['mp3', 'm4a', 'aac', 'ogg', 'opus', 'wav', 'flac', 'oga', 'weba'])
const VIDEO_EXTS = new Set(['mp4', 'webm', 'mkv', 'mov', 'm4v', 'flv', 'avi', 'ts'])

function classify(f: YtDlpFormat): { video: boolean; audio: boolean } {
  // yt-dlp uses "none" for absent streams and omits the field when unknown.
  const vKnownNone = isNone(f.vcodec)
  const aKnownNone = isNone(f.acodec)
  const audioOnlyExt = !!f.ext && AUDIO_EXTS.has(f.ext) && !f.height
  const unknownCodecs = !f.vcodec && !f.acodec
  const video =
    !vKnownNone && !audioOnlyExt && (!!f.vcodec || !!f.height || (unknownCodecs && !!f.ext && VIDEO_EXTS.has(f.ext)))
  const audio = !aKnownNone && (!!f.acodec || audioOnlyExt || (!f.vcodec && !f.acodec))
  return { video, audio }
}

export interface FormatAnalysis {
  hasVideo: boolean
  hasAudio: boolean
  videoOptions: VideoOption[]
  audioOptions: AudioOption[]
  drmOnly: boolean
}

/**
 * Builds the quality options the user can choose from — only resolutions that actually exist on
 * the source, plus MP3 bitrates that FFmpeg can produce from the available audio.
 */
export class FormatSelectorService {
  analyse(info: YtDlpInfo): FormatAnalysis {
    const duration = info.duration && info.duration > 0 ? info.duration : null
    const formats = allFormats(info)
    const usable = formats.filter(f => !hasDrm(f) && f.protocol !== 'mhtml')
    const drmOnly = formats.length > 0 && usable.length === 0

    const classified = usable.map(f => ({ f, ...classify(f) }))
    const videos = classified.filter(c => c.video)
    const audios = classified.filter(c => c.audio && !c.video).map(c => c.f)
    const combined = classified.filter(c => c.video && c.audio).map(c => c.f)
    const hasVideo = videos.length > 0
    const hasAudio = audios.length > 0 || combined.length > 0 || classified.some(c => c.audio)

    const bestAudioForMp4 = this.bestAudio(audios, true)
    const bestAudio = this.bestAudio(audios, false) ?? this.bestAudio(combined, false)

    // ---- Video options -------------------------------------------------------------------
    const byTier = new Map<number, YtDlpFormat[]>()
    let unknownResolution = false
    for (const { f } of videos) {
      const side = shortSide(f)
      if (side == null) {
        unknownResolution = true
        continue
      }
      const tier = tierFor(side)
      if (tier == null) continue
      const list = byTier.get(tier) ?? []
      list.push(f)
      byTier.set(tier, list)
    }

    const videoOptions: VideoOption[] = []
    for (const tier of VIDEO_HEIGHTS) {
      const list = byTier.get(tier)
      if (!list?.length) continue
      const best = [...list].sort((a, b) => this.compareVideo(a, b))[0]!
      const vSize = formatSize(best, duration)
      const isCombined = classify(best).audio
      const aSize = isCombined || !bestAudioForMp4 ? { bytes: 0, approx: false } : formatSize(bestAudioForMp4, duration)
      const total = vSize.bytes != null && aSize.bytes != null ? vSize.bytes + aSize.bytes : null
      const vcodec = codecName(best.vcodec)
      const acodec = isCombined ? codecName(best.acodec) : codecName(bestAudioForMp4?.acodec)
      const needsRemux =
        (best.ext && best.ext !== 'mp4') || (!isCombined && bestAudioForMp4?.ext && bestAudioForMp4.ext !== 'm4a')
      const notes: string[] = []
      if (!isCombined && bestAudioForMp4) notes.push(tk.quality.noteMerged)
      if (needsRemux) notes.push(tk.quality.noteRemux(vcodec ?? 'Wideo'))
      if (!hasAudio) notes.push(tk.quality.noteNoAudioTrack)
      videoOptions.push({
        kind: 'video',
        height: tier,
        label: `${tier}p`,
        badge: BADGES[tier] ?? null,
        estimatedSize: total,
        sizeIsApproximate: total == null || vSize.approx || aSize.approx,
        fps: best.fps ?? null,
        vcodec,
        acodec,
        sourceExt: best.ext ?? null,
        note: notes.length ? notes.join(' ') : null,
      })
    }

    if (hasVideo && videoOptions.length === 0 && (unknownResolution || videos.length > 0)) {
      // e.g. direct links without metadata: offer the single best stream.
      const best = videos[0]!.f
      const size = formatSize(best, duration)
      videoOptions.push({
        kind: 'video',
        height: null,
        label: tk.quality.best,
        badge: null,
        estimatedSize: size.bytes,
        sizeIsApproximate: size.approx,
        fps: best.fps ?? null,
        vcodec: codecName(best.vcodec),
        acodec: codecName(best.acodec),
        sourceExt: best.ext ?? null,
        note: tk.quality.noteUnknownRes,
      })
    }

    // ---- Audio options -------------------------------------------------------------------
    const audioOptions: AudioOption[] = []
    if (hasAudio) {
      const srcKbps = bestAudio?.abr ?? (bestAudio && classify(bestAudio).video ? null : bestAudio?.tbr) ?? null
      const srcCodec = codecName(bestAudio?.acodec) ?? (bestAudio?.ext ? bestAudio.ext.toUpperCase() : null)
      for (const kbps of AUDIO_BITRATES) {
        const exceeds = srcKbps != null && kbps > srcKbps + 8
        audioOptions.push({
          kind: 'audio',
          bitrate: kbps,
          label: `${kbps} kbps`,
          estimatedSize: duration ? Math.round(((kbps * 1000) / 8) * duration) : null,
          sourceBitrate: srcKbps != null ? Math.round(srcKbps) : null,
          sourceCodec: srcCodec,
          requiresConversion: true,
          exceedsSource: exceeds,
          note: exceeds ? tk.quality.noteAbove(Math.round(srcKbps!)) : tk.quality.noteMp3(srcCodec),
        })
      }
    }

    return { hasVideo, hasAudio, videoOptions, audioOptions, drmOnly }
  }

  private compareVideo(a: YtDlpFormat, b: YtDlpFormat): number {
    const sa = shortSide(a) ?? 0
    const sb = shortSide(b) ?? 0
    if (sa !== sb) return sb - sa
    const fa = a.fps ?? 0
    const fb = b.fps ?? 0
    if (fa !== fb) return fb - fa
    const avcA = a.vcodec?.startsWith('avc') ? 1 : 0
    const avcB = b.vcodec?.startsWith('avc') ? 1 : 0
    if (avcA !== avcB) return avcB - avcA
    return (b.tbr ?? 0) - (a.tbr ?? 0)
  }

  private bestAudio(list: YtDlpFormat[], preferM4a: boolean): YtDlpFormat | null {
    if (!list.length) return null
    return [...list].sort((a, b) => {
      if (preferM4a) {
        const ma = a.ext === 'm4a' ? 1 : 0
        const mb = b.ext === 'm4a' ? 1 : 0
        if (ma !== mb) return mb - ma
      }
      return (b.abr ?? b.tbr ?? 0) - (a.abr ?? a.tbr ?? 0)
    })[0]!
  }
}

export interface DownloadArgsInput {
  request: DownloadRequest
  tempDir: string
  providerArgs: readonly string[]
}

export const PROGRESS_PREFIX = 'MFPROG '
export const FORMAT_PREFIX = 'MFFMT '
export const PATH_PREFIX = 'MFPATH '
export const POSTPROCESS_PREFIX = 'MFPP '

/**
 * Maps the user's choice to yt-dlp arguments for Android (youtubedl-android adds --ffmpeg-location
 * and --no-cache-dir itself). The list ends with "--"; the native side appends the URL after it.
 * Argument arrays only — never a shell string.
 */
export function buildDownloadArgs({ request, tempDir, providerArgs }: DownloadArgsInput): string[] {
  const args: string[] = [
    '--ignore-config',
    '--no-playlist',
    '--no-simulate',
    // --print implies --quiet, which would send post-processing progress to stderr
    '--no-quiet',
    '--newline',
    '--progress',
    '--no-mtime',
    '--continue',
    '--restrict-filenames',
    '--retries',
    '10',
    '--fragment-retries',
    '10',
    '--socket-timeout',
    '30',
    '-P',
    tempDir,
    '-o',
    '%(id)s.%(ext)s',
    '--progress-template',
    `download:${PROGRESS_PREFIX}%(progress.downloaded_bytes)s|%(progress.total_bytes)s|%(progress.total_bytes_estimate)s|%(progress.speed)s|%(progress.eta)s|%(progress.status)s|%(info.format_id)s`,
    '--progress-template',
    `postprocess:${POSTPROCESS_PREFIX}%(progress.status)s|%(progress.postprocessor)s`,
    '--print',
    `before_dl:${FORMAT_PREFIX}%(format_id)s`,
    '--print',
    `after_move:${PATH_PREFIX}%(filepath)s`,
  ]

  if (request.format === 'mp4') {
    const sort: string[] = []
    if (request.quality != null) {
      const limit = resLimitForTier(request.quality)
      sort.push(limit ? `res:${limit}` : 'res')
    } else sort.push('res')
    sort.push('fps', 'vcodec:h264', 'acodec:aac')
    args.push('-f', 'bv*+ba/b', '-S', sort.join(','), '--merge-output-format', 'mp4', '--remux-video', 'mp4')
  } else {
    // Best audio → MP3 at a constant bitrate (yt-dlp runs the bundled FFmpeg).
    args.push(
      '-f',
      'ba/b',
      '-S',
      'abr,asr',
      '-x',
      '--audio-format',
      'mp3',
      '--audio-quality',
      `${request.quality ?? 192}K`,
      '--embed-metadata',
    )
  }
  args.push(...providerArgs, '--')
  return args
}

/** Arguments for analysing a link (JSON metadata only). URL goes last, after "--". */
export function buildInfoArgs(url: string, providerArgs: readonly string[]): string[] {
  return [
    '--ignore-config',
    '--dump-single-json',
    '--no-playlist',
    '--no-warnings',
    '--no-progress',
    '--socket-timeout',
    '20',
    ...providerArgs,
    '--',
    url,
  ]
}
