const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])(\..*)?$/i
// eslint-disable-next-line no-control-regex
const ILLEGAL = /[<>:"/\\|?*\u0000-\u001f\u007f]/g
const MAX_BASENAME = 150

/**
 * Turns an arbitrary media title into a safe Windows file base name (no extension).
 * Removes characters that are illegal on NTFS, collapses whitespace, strips trailing dots/spaces,
 * avoids reserved device names and limits the length.
 */
export function sanitizeFilename(title: string, fallback = 'media'): string {
  let name = (title ?? '')
    .normalize('NFC')
    .replace(ILLEGAL, ' ')
    .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '') // zero-width / bidi controls
    .replace(/\s+/g, ' ')
    .trim()

  if (name.length > MAX_BASENAME) {
    // Cut on a code-point boundary.
    name = Array.from(name).slice(0, MAX_BASENAME).join('').trim()
  }
  name = name.replace(/[. ]+$/g, '').replace(/^[. ]+/g, '')
  if (!name) name = fallback
  if (WINDOWS_RESERVED.test(name)) name = `_${name}`
  return name
}

/** Returns "name.ext", or "name (n).ext" for the first n where exists() is false. */
export function uniqueFilename(base: string, ext: string, exists: (candidate: string) => boolean): string {
  const clean = ext.replace(/^\./, '')
  let candidate = `${base}.${clean}`
  let n = 1
  while (exists(candidate)) {
    candidate = `${base} (${n}).${clean}`
    n++
    if (n > 9999) throw new Error('Could not find a free file name')
  }
  return candidate
}
