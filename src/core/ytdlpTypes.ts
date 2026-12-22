/** Subset of yt-dlp's `-J` (dump single JSON) output that MediaFlow relies on. */
export interface YtDlpFormat {
  format_id: string
  ext?: string | null
  vcodec?: string | null
  acodec?: string | null
  width?: number | null
  height?: number | null
  fps?: number | null
  tbr?: number | null
  abr?: number | null
  vbr?: number | null
  filesize?: number | null
  filesize_approx?: number | null
  protocol?: string | null
  format_note?: string | null
  has_drm?: boolean | string | null
}

export interface YtDlpInfo {
  _type?: string
  id?: string
  title?: string
  fulltitle?: string
  uploader?: string | null
  channel?: string | null
  duration?: number | null
  thumbnail?: string | null
  thumbnails?: { url?: string; width?: number; height?: number; preference?: number }[] | null
  webpage_url?: string
  original_url?: string
  extractor?: string
  extractor_key?: string
  is_live?: boolean | null
  live_status?: string | null
  formats?: YtDlpFormat[] | null
  // Single-format results (e.g. direct links) carry these at top level.
  format_id?: string
  ext?: string | null
  vcodec?: string | null
  acodec?: string | null
  width?: number | null
  height?: number | null
  fps?: number | null
  tbr?: number | null
  abr?: number | null
  filesize?: number | null
  filesize_approx?: number | null
  entries?: unknown[]
}
