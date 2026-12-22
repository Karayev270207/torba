import { readFileSync } from 'fs'
import { join } from 'path'
import { toMediaInfo } from '../src/core/analyzer'
import { MediaError, mapYtDlpError } from '../src/core/errors'
import { sanitizeFilename, uniqueFilename } from '../src/core/filename'
import { formatEta, qualityLabel, resolveTheme } from '../src/core/format'
import {
  FormatSelectorService,
  buildDownloadArgs,
  buildInfoArgs,
  resLimitForTier,
  tierFor,
} from '../src/core/formatSelector'
import { ProgressAggregator, parseYtDlpLine } from '../src/core/progress'
import { detectSource, providerFor } from '../src/core/sources'
import { canTransition } from '../src/core/taskState'
import type { DownloadRequest } from '../src/core/types'
import { extractUrl, parseUrl, validateMediaUrl } from '../src/core/url'
import type { YtDlpInfo } from '../src/core/ytdlpTypes'
import { tk } from '../src/i18n/tk'

const fixture = (n: string): YtDlpInfo => JSON.parse(readFileSync(join(__dirname, 'fixtures', n), 'utf8')) as YtDlpInfo

describe('URL parsing (no reliance on RN URL polyfill)', () => {
  it('parses and normalises', () => {
    const u = parseUrl('HTTPS://WWW.YouTube.com/watch?v=abc#t=1')!
    expect(u.hostname).toBe('www.youtube.com')
    expect(u.pathname).toBe('/watch')
    expect(u.search).toBe('?v=abc')
    expect(u.href).toBe('https://www.youtube.com/watch?v=abc#t=1')
    expect(parseUrl('https://a.com')!.href).toBe('https://a.com/')
  })
  it('validates media links with Turkmen errors', () => {
    expect(validateMediaUrl('youtu.be/abc')).toMatchObject({ ok: true, href: 'https://youtu.be/abc' })
    expect(validateMediaUrl('')).toEqual({ ok: false, error: tk.errors.empty })
    expect(validateMediaUrl('ftp://x.com/a.mp4')).toEqual({ ok: false, error: tk.errors.onlyHttp })
    // eslint-disable-next-line no-script-url
    expect(validateMediaUrl('javascript:alert(1)')).toEqual({ ok: false, error: tk.errors.onlyHttp })
    expect(validateMediaUrl('https://u:p@x.com/a')).toEqual({ ok: false, error: tk.errors.credentials })
    expect(validateMediaUrl('http://192.168.1.2/a.mp4')).toEqual({ ok: false, error: tk.errors.privateHost })
    expect(validateMediaUrl('https://nodot/a')).toEqual({ ok: false, error: tk.errors.noDomain })
    expect(validateMediaUrl('not a link')).toEqual({ ok: false, error: tk.errors.spaces })
  })
  it('extracts links from shared text', () => {
    expect(extractUrl('Seret! https://youtu.be/abc123?si=x.')).toBe('https://youtu.be/abc123?si=x')
    expect(validateMediaUrl('Watch this https://vm.tiktok.com/ZM123/ now').ok).toBe(true)
  })
  it('detects sources and strips tracking / playlist params', () => {
    const d = (s: string) => detectSource(parseUrl(s)!).id
    expect(d('https://m.youtube.com/shorts/x')).toBe('youtube')
    expect(d('https://www.instagram.com/reel/x/')).toBe('instagram')
    expect(d('https://vt.tiktok.com/x')).toBe('tiktok')
    expect(d('https://cdn.example.com/a.MP3')).toBe('direct')
    expect(d('https://youtube.com.evil.example/watch')).toBe('generic')
    const u = parseUrl('https://www.youtube.com/watch?v=abc&list=PL1&index=2&si=zz&utm_source=x')!
    expect(providerFor(u).prepareUrl(u).href).toBe('https://www.youtube.com/watch?v=abc')
  })
})

describe('format selection and quality mapping', () => {
  const svc = new FormatSelectorService()
  it('shows only real resolutions, not DRM streams', () => {
    const a = svc.analyse(fixture('youtube-like.json'))
    expect(a.videoOptions.map(o => o.height)).toEqual([360, 480, 720, 1080, 1440])
    expect(a.audioOptions.map(o => o.bitrate)).toEqual([128, 192, 256, 320])
    expect(a.audioOptions[3]!.exceedsSource).toBe(true)
    expect(a.videoOptions[2]!.note).toBe(tk.quality.noteMerged)
  })
  it('classifies vertical TikTok videos by short side', () => {
    expect(svc.analyse(fixture('vertical.json')).videoOptions.map(o => o.height)).toEqual([480, 720, 1080])
  })
  it('handles direct links without metadata', () => {
    const a = svc.analyse(fixture('direct.json'))
    expect(a.videoOptions).toHaveLength(1)
    expect(a.videoOptions[0]!.label).toBe(tk.quality.best)
  })
  it('maps tiers', () => {
    expect(tierFor(1072)).toBe(1080)
    expect(resLimitForTier(1080)).toBe(1295)
    expect(resLimitForTier(2160)).toBeNull()
  })
})

describe('yt-dlp arguments (Android)', () => {
  const req: DownloadRequest = {
    url: 'https://www.youtube.com/watch?v=abc',
    title: 'T',
    thumbnail: null,
    durationSec: 10,
    source: { id: 'youtube', name: 'YouTube' },
    format: 'mp4',
    quality: 720,
    saveLocation: 'media',
    estimatedSize: null,
  }
  it('MP4: merged best video+audio within the tier, ends with "--"', () => {
    const a = buildDownloadArgs({ request: req, tempDir: '/data/cache/mf-tasks/t1', providerArgs: [] })
    expect(a[a.indexOf('-S') + 1]).toBe('res:971,fps,vcodec:h264,acodec:aac')
    expect(a).toContain('--no-quiet')
    expect(a.at(-1)).toBe('--')
    expect(a).not.toContain(req.url) // URL is appended natively after "--"
    expect(a).not.toContain('--ffmpeg-location') // youtubedl-android adds it
  })
  it('MP3: extract audio at the chosen bitrate', () => {
    const a = buildDownloadArgs({ request: { ...req, format: 'mp3', quality: 320 }, tempDir: '/t', providerArgs: [] })
    expect(a).toEqual(expect.arrayContaining(['-x', '--audio-format', 'mp3', '--audio-quality', '320K']))
  })
  it('analysis args put the URL last after "--"', () => {
    const a = buildInfoArgs('https://youtu.be/x', [])
    expect(a.slice(-2)).toEqual(['--', 'https://youtu.be/x'])
    expect(a).toContain('--dump-single-json')
  })
})

describe('progress parsing', () => {
  it('parses template lines and aggregates streams', () => {
    const agg = new ProgressAggregator()
    const f = parseYtDlpLine('MFFMT 137+140')
    expect(f).toEqual({ type: 'formats', formatIds: ['137', '140'] })
    agg.setFormats(['137', '140'])
    const p = parseYtDlpLine('MFPROG 50|100|NA|10|5|downloading|137')
    expect(p.type).toBe('progress')
    if (p.type === 'progress') expect(agg.update(p.sample).progress).toBeCloseTo(0.25)
    expect(parseYtDlpLine('MFPATH /data/x/abc.mp4')).toEqual({ type: 'path', path: '/data/x/abc.mp4' })
  })
})

describe('errors, analysis, helpers', () => {
  it('maps yt-dlp errors to Turkmen messages', () => {
    expect(mapYtDlpError('ERROR: Private video. Sign in', 1).message).toBe(tk.errors.RESTRICTED)
    expect(mapYtDlpError('ERROR: Unsupported URL: x', 1).message).toBe(tk.errors.UNSUPPORTED)
    expect(mapYtDlpError('ERROR: getaddrinfo failed', 1).code).toBe('NETWORK')
    expect(mapYtDlpError('ERROR: boom', 1).message).toBe(tk.errors.UNKNOWN('boom'))
  })
  it('rejects playlists and live streams', () => {
    const src = { id: 'youtube' as const, name: 'YouTube' }
    expect(() => toMediaInfo('u', { _type: 'playlist', entries: [] }, src)).toThrow(MediaError)
    expect(() => toMediaInfo('u', { ...fixture('youtube-like.json'), is_live: true }, src)).toThrow(tk.errors.LIVE)
    expect(toMediaInfo('u', fixture('youtube-like.json'), src).title).toBe('Sample Video')
  })
  it('sanitises file names', () => {
    expect(sanitizeFilename('AC/DC: Back <In> Black?')).toBe('AC DC Back In Black')
    expect(sanitizeFilename('Türkmen aýdym — Ýaşlyk')).toBe('Türkmen aýdym — Ýaşlyk')
    expect(uniqueFilename('a', 'mp3', n => n === 'a.mp3')).toBe('a (1).mp3')
  })
  it('formats Turkmen labels', () => {
    expect(formatEta(45)).toBe('45 sek galdy')
    expect(formatEta(192)).toBe('3 min 12 sek galdy')
    expect(qualityLabel('mp4', null)).toBe('MP4 · Iň gowusy')
    expect(resolveTheme('system', true)).toBe('dark')
  })
  it('enforces task state transitions', () => {
    expect(canTransition('downloading', 'paused')).toBe(true)
    expect(canTransition('completed', 'queued')).toBe(false)
  })
})
