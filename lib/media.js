/**
 * Media adapter — local storage on the VPS uploads volume.
 *
 * Originals stay byte-identical; images get pre-generated WebP variants
 * beside them (`lib/local-media.js`) and are served at `/media/*`
 * (`app/media/[...path]/route.ts`).
 *
 * Components never build media URLs themselves — always `mediaUrl()`.
 */
import 'server-only'
import { writeLocalMedia } from './local-media.js'

const IMAGE_MIME = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
  'image/gif',
  'image/svg+xml',
  'image/heic',
  'image/heif',
  'image/tiff',
  'image/bmp',
])
const VIDEO_MIME = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/x-msvideo',
  'video/x-matroska',
  'video/x-m4v',
  'video/ogg',
  'video/3gpp',
  'video/mpeg',
])
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024
export const MAX_VIDEO_BYTES = 25 * 1024 * 1024

const EXT_BY_MIME = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/avif': 'avif',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
  'image/heic': 'heic',
  'image/heif': 'heif',
  'image/tiff': 'tiff',
  'image/bmp': 'bmp',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
  'video/x-msvideo': 'avi',
  'video/x-matroska': 'mkv',
  'video/x-m4v': 'm4v',
  'video/ogg': 'ogv',
  'video/3gpp': '3gp',
  'video/mpeg': 'mpg',
}

const MIME_BY_EXT = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  avif: 'image/avif',
  gif: 'image/gif',
  svg: 'image/svg+xml',
  heic: 'image/heic',
  heif: 'image/heif',
  tif: 'image/tiff',
  tiff: 'image/tiff',
  bmp: 'image/bmp',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  avi: 'video/x-msvideo',
  mkv: 'video/x-matroska',
  m4v: 'video/x-m4v',
  ogv: 'video/ogg',
  ogg: 'video/ogg',
  '3gp': 'video/3gpp',
  mpg: 'video/mpeg',
  mpeg: 'video/mpeg',
}

const MIME_ALIASES = {
  'image/jpg': 'image/jpeg',
  'image/pjpeg': 'image/jpeg',
  'image/x-png': 'image/png',
  'image/x-tiff': 'image/tiff',
  'image/x-bmp': 'image/bmp',
  'image/x-ms-bmp': 'image/bmp',
  'video/mov': 'video/quicktime',
  'video/x-mov': 'video/quicktime',
  'video/avi': 'video/x-msvideo',
  'video/mkv': 'video/x-matroska',
  'video/mpeg4': 'video/mp4',
  'video/3gpp2': 'video/3gpp',
}

function extOf(name) {
  const tail = String(name ?? '').split('.').pop()?.toLowerCase() ?? ''
  return /^[a-z0-9]{2,5}$/.test(tail) ? tail : ''
}

/** Browsers disagree on MIME for MOV/MKV/HEIC; fall back to the extension. */
export function normalizeMime(mime, name) {
  const raw = String(mime ?? '').toLowerCase().trim()
  const normalized = MIME_ALIASES[raw] ?? raw
  if (IMAGE_MIME.has(normalized) || VIDEO_MIME.has(normalized)) return normalized
  const fromName = MIME_BY_EXT[extOf(name)]
  return fromName ?? normalized
}

function extFor(mime, name) {
  const normalized = normalizeMime(mime, name)
  return EXT_BY_MIME[normalized] ?? (extOf(name) || 'bin')
}

export function validateUpload({ mime, bytes, name = '', kind = 'image' }) {
  const normalized = normalizeMime(mime, name)
  if (kind === 'video') {
    if (!VIDEO_MIME.has(normalized)) return { ok: false, reason: 'unsupported-mime' }
    if (bytes > MAX_VIDEO_BYTES) return { ok: false, reason: 'too-large' }
    return { ok: true, mime: normalized }
  }
  if (!IMAGE_MIME.has(normalized)) return { ok: false, reason: 'unsupported-mime' }
  if (bytes > MAX_UPLOAD_BYTES) return { ok: false, reason: 'too-large' }
  return { ok: true, mime: normalized }
}

export async function mediaUrl(path) {
  return path || null
}

/**
 * Naming/cache-bust stamp for new uploads: YYYYMMDDHHMMSSmmm.
 * Milliseconds keep same-second bulk uploads (e.g. event photos) from
 * generating the same file name and overwriting each other.
 */
export function uploadStamp(now = new Date()) {
  return now.toISOString().replace(/\D/g, '').slice(0, 17)
}

/**
 * Validate and store one upload on the local uploads volume.
 *
 * @param {{ bytes: Uint8Array, mime: string, name: string, folder?: string, base?: string | null, fixedName?: string | null, kind?: 'image' | 'video' }} input
 */
export async function uploadMedia({
  bytes,
  mime,
  name,
  folder = '/saif-sports/misc',
  base = null,
  fixedName = null,
  kind = 'image',
}) {
  const check = validateUpload({ mime, bytes: bytes.length, name, kind })
  if (!check.ok) throw new Error(`Invalid upload: ${check.reason}`)
  const normalizedMime = check.mime
  // Shared naming: organized folder + readable timestamped name. Brand logos
  // pass a fixed fileName so replacing the logo overwrites the single asset
  // instead of piling up brand-logo-<stamp> copies per upload.
  const stamp = uploadStamp()
  const extension = extFor(normalizedMime, name)
  const fileName = fixedName
    ? fixedName.includes('.')
      ? fixedName
      : `${fixedName}.${extension}`
    : `${base ?? 'asset'}-${stamp}.${extension}`

  // Original bytes untouched + WebP variants written beside it.
  return writeLocalMedia({ bytes, fileName, folder, kind, version: stamp })
}
