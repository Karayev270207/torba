export type OutputFormat = 'mp4' | 'mp3'
export type Appearance = 'system' | 'light' | 'dark'
export type SaveLocation = 'media' | 'download'

export const VIDEO_HEIGHTS = [360, 480, 720, 1080, 1440, 2160] as const
export type VideoHeight = (typeof VIDEO_HEIGHTS)[number]

export const AUDIO_BITRATES = [128, 192, 256, 320] as const
export type AudioBitrate = (typeof AUDIO_BITRATES)[number]

export type SourceId = 'youtube' | 'instagram' | 'tiktok' | 'direct' | 'generic'

export interface SourceDescriptor {
  id: SourceId
  name: string
}

export interface VideoOption {
  kind: 'video'
  height: number | null
  label: string
  badge: string | null
  estimatedSize: number | null
  sizeIsApproximate: boolean
  fps: number | null
  vcodec: string | null
  acodec: string | null
  sourceExt: string | null
  note: string | null
}

export interface AudioOption {
  kind: 'audio'
  bitrate: AudioBitrate
  label: string
  estimatedSize: number | null
  sourceBitrate: number | null
  sourceCodec: string | null
  requiresConversion: boolean
  exceedsSource: boolean
  note: string | null
}

export interface MediaInfo {
  url: string
  webpageUrl: string
  id: string
  title: string
  uploader: string | null
  durationSec: number | null
  thumbnail: string | null
  source: SourceDescriptor
  extractor: string
  hasVideo: boolean
  hasAudio: boolean
  videoOptions: VideoOption[]
  audioOptions: AudioOption[]
}

export interface DownloadRequest {
  url: string
  title: string
  thumbnail: string | null
  durationSec: number | null
  source: SourceDescriptor
  format: OutputFormat
  /** Video height for MP4 (null = best available) or kbps for MP3. */
  quality: number | null
  saveLocation: SaveLocation
  estimatedSize: number | null
}

export type TaskStatus = 'queued' | 'downloading' | 'processing' | 'paused' | 'completed' | 'failed' | 'canceled'

export interface DownloadTask {
  id: string
  request: DownloadRequest
  status: TaskStatus
  stage: string
  progress: number | null
  downloadedBytes: number
  totalBytes: number | null
  speed: number | null
  eta: number | null
  /** content:// URI of the saved file. */
  fileUri: string | null
  fileName: string | null
  fileSize: number | null
  error: string | null
  createdAt: number
  startedAt: number | null
  completedAt: number | null
  attempts: number
}

export type HistoryStatus = 'completed' | 'failed' | 'canceled'

export interface HistoryEntry {
  id: string
  title: string
  thumbnail: string | null
  sourceUrl: string
  sourceName: string
  format: OutputFormat
  qualityLabel: string
  fileSize: number | null
  date: number
  fileUri: string | null
  fileName: string | null
  status: HistoryStatus
  error: string | null
}

export interface AppSettings {
  appearance: Appearance
  saveLocation: SaveLocation
  defaultFormat: OutputFormat
  defaultVideoQuality: VideoHeight
  defaultAudioBitrate: AudioBitrate
  maxConcurrent: number
  notifications: boolean
  autoUpdateYtDlp: boolean
  lastYtDlpUpdateCheck: number
}

export const DEFAULT_SETTINGS: AppSettings = {
  appearance: 'system',
  saveLocation: 'media',
  defaultFormat: 'mp4',
  defaultVideoQuality: 720,
  defaultAudioBitrate: 192,
  maxConcurrent: 2,
  notifications: true,
  autoUpdateYtDlp: true,
  lastYtDlpUpdateCheck: 0,
}

export interface LibraryItem {
  uri: string
  name: string
  size: number
  modifiedAt: number
  mime: string
  folder: string
  type: OutputFormat
  title: string | null
  thumbnail: string | null
  sourceUrl: string | null
}
