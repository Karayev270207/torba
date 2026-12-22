import { tk } from '../i18n/tk'

export const MAX_URL_LENGTH = 4096

/**
 * Minimal, strict http(s) URL parser. React Native's built-in URL class is a partial
 * implementation (it never rejects invalid input), so MediaFlow parses links itself.
 */
export interface ParsedUrl {
  href: string
  protocol: 'http:' | 'https:'
  hostname: string
  port: string
  pathname: string
  search: string
  hash: string
  username: string
  password: string
}

const URL_RE =
  /^([a-zA-Z][a-zA-Z0-9+.-]*):\/\/(?:([^:@/?#]*)(?::([^@/?#]*))?@)?(\[[0-9a-fA-F:.]+\]|[^:/?#]*)(?::(\d{1,5}))?([^?#]*)(\?[^#]*)?(#.*)?$/

export function buildHref(u: Omit<ParsedUrl, 'href'>): string {
  const auth = u.username ? `${u.username}${u.password ? `:${u.password}` : ''}@` : ''
  const port = u.port ? `:${u.port}` : ''
  return `${u.protocol}//${auth}${u.hostname}${port}${u.pathname || '/'}${u.search}${u.hash}`
}

export function parseUrl(input: string): ParsedUrl | null {
  const m = URL_RE.exec(input)
  if (!m) return null
  const scheme = m[1]!.toLowerCase()
  if (scheme !== 'http' && scheme !== 'https') return null
  const parts = {
    protocol: `${scheme}:` as 'http:' | 'https:',
    username: m[2] ?? '',
    password: m[3] ?? '',
    hostname: (m[4] ?? '').toLowerCase(),
    port: m[5] ?? '',
    pathname: m[6] || '/',
    search: m[7] && m[7] !== '?' ? m[7] : '',
    hash: m[8] ?? '',
  }
  if (parts.port && Number(parts.port) > 65535) return null
  return { ...parts, href: buildHref(parts) }
}

/** Returns the URL without the given query parameters. */
export function withoutParams(u: ParsedUrl, names: readonly string[]): ParsedUrl {
  if (!u.search) return u
  const kept = u.search
    .slice(1)
    .split('&')
    .filter(pair => pair && !names.includes(decodeURIComponent(pair.split('=')[0] ?? '')))
  const next = { ...u, search: kept.length ? `?${kept.join('&')}` : '' }
  return { ...next, href: buildHref(next) }
}

export function getParam(u: ParsedUrl, name: string): string | null {
  for (const pair of u.search.slice(1).split('&')) {
    const [k, v = ''] = pair.split('=')
    if (k && decodeURIComponent(k) === name) return decodeURIComponent(v)
  }
  return null
}

export type UrlValidation = { ok: true; url: ParsedUrl; href: string } | { ok: false; error: string }

const PRIVATE_HOST = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|0\.0\.0\.0|\[?::1\]?$)/i
const HOST_RE = /^(?=.{1,253}$)([a-z0-9¡-￿]([a-z0-9¡-￿-]{0,61}[a-z0-9¡-￿])?\.)+[a-z¡-￿][a-z0-9¡-￿-]{0,62}$/i

/** Validates and normalises a user-supplied media link (also accepts text with a link inside). */
export function validateMediaUrl(input: string): UrlValidation {
  let raw = (input ?? '').trim()
  if (!raw) return { ok: false, error: tk.errors.empty }
  if (raw.length > MAX_URL_LENGTH) return { ok: false, error: tk.errors.tooLong }
  // Shared text from apps often looks like "Watch this! https://youtu.be/xyz"
  if (/\s/.test(raw)) {
    const found = extractUrl(raw)
    if (!found) return { ok: false, error: tk.errors.spaces }
    raw = found
  }
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`
  if (!/^https?:/i.test(withScheme)) return { ok: false, error: tk.errors.onlyHttp }
  const url = parseUrl(withScheme)
  if (!url) return { ok: false, error: tk.errors.invalid }
  if (url.username || url.password) return { ok: false, error: tk.errors.credentials }
  if (PRIVATE_HOST.test(url.hostname)) return { ok: false, error: tk.errors.privateHost }
  if (!HOST_RE.test(url.hostname)) return { ok: false, error: tk.errors.noDomain }
  return { ok: true, url, href: url.href }
}

/** Finds the first http(s) link inside a piece of text. */
export function extractUrl(text: string): string | null {
  const m = /https?:\/\/[^\s<>"'«»]+/i.exec(text ?? '')
  return m ? m[0].replace(/[),.;!?]+$/, '') : null
}

export function isSafeExternalUrl(value: string): boolean {
  const u = parseUrl(value)
  return !!u && !u.username && !u.password
}
