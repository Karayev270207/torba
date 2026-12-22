import { tk } from '../i18n/tk'
import type { SourceDescriptor, SourceId } from './types'
import { getParam, withoutParams, type ParsedUrl } from './url'

export interface SourceDefinition extends SourceDescriptor {
  hosts: readonly string[]
  description: string
}

export const DIRECT_MEDIA_EXTENSIONS = [
  'mp4',
  'm4v',
  'mov',
  'webm',
  'mkv',
  'mp3',
  'm4a',
  'aac',
  'ogg',
  'opus',
  'wav',
  'flac',
] as const

export const SOURCES: readonly SourceDefinition[] = [
  {
    id: 'youtube',
    name: tk.sources.names.youtube,
    hosts: ['youtube.com', 'youtu.be', 'youtube-nocookie.com', 'music.youtube.com'],
    description: tk.sources.youtube,
  },
  { id: 'instagram', name: tk.sources.names.instagram, hosts: ['instagram.com'], description: tk.sources.instagram },
  {
    id: 'tiktok',
    name: tk.sources.names.tiktok,
    hosts: ['tiktok.com', 'vm.tiktok.com', 'vt.tiktok.com'],
    description: tk.sources.tiktok,
  },
  { id: 'direct', name: tk.sources.names.direct, hosts: [], description: tk.sources.direct },
  { id: 'generic', name: tk.sources.names.generic, hosts: [], description: tk.sources.generic },
]

function hostMatches(host: string, suffix: string): boolean {
  return host === suffix || host.endsWith(`.${suffix}`)
}

export function isDirectMediaUrl(url: ParsedUrl): boolean {
  const last = url.pathname.split('/').pop() ?? ''
  const dot = last.lastIndexOf('.')
  if (dot < 0) return false
  return (DIRECT_MEDIA_EXTENSIONS as readonly string[]).includes(last.slice(dot + 1).toLowerCase())
}

export function detectSource(url: ParsedUrl): SourceDescriptor {
  const host = url.hostname.toLowerCase().replace(/^www\./, '')
  for (const s of SOURCES) {
    if (s.hosts.some(h => hostMatches(host, h))) return { id: s.id, name: s.name }
  }
  if (isDirectMediaUrl(url)) return { id: 'direct', name: tk.sources.names.direct }
  return { id: 'generic', name: tk.sources.names.generic }
}

export function sourceName(id: SourceId): string {
  return tk.sources.names[id]
}

const TRACKING = [
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'fbclid',
  'gclid',
  'igsh',
  'igshid',
  'si',
]

/** Source adapters: URL clean-up and extra yt-dlp args per site (public access only). */
export interface SourceProvider {
  id: SourceId
  prepareUrl(url: ParsedUrl): ParsedUrl
  extraArgs(): string[]
}

const PROVIDERS: Record<SourceId, SourceProvider> = {
  youtube: {
    id: 'youtube',
    prepareUrl: u => {
      let n = withoutParams(u, TRACKING)
      // A watch URL with &list= would otherwise be treated as a playlist.
      if (getParam(n, 'v')) n = withoutParams(n, ['list', 'index', 'pp', 'start_radio'])
      return n
    },
    extraArgs: () => [],
  },
  instagram: { id: 'instagram', prepareUrl: u => withoutParams(u, TRACKING), extraArgs: () => [] },
  tiktok: {
    id: 'tiktok',
    prepareUrl: u => withoutParams(u, [...TRACKING, 'is_from_webapp', 'sender_device', 'web_id', '_r', '_t']),
    extraArgs: () => [],
  },
  direct: { id: 'direct', prepareUrl: u => u, extraArgs: () => ['--force-generic-extractor'] },
  generic: { id: 'generic', prepareUrl: u => withoutParams(u, TRACKING), extraArgs: () => [] },
}

export function providerFor(url: ParsedUrl): SourceProvider {
  return PROVIDERS[detectSource(url).id]
}
