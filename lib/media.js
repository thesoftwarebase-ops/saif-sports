/**
 * Media adapter (mock-first).
 *
 * Mock mode → local placeholder paths (dev/test).
 * Live mode → ImageKit upload + CDN URLs using the keys saved in
 *             /super-admin/settings (Phase 1).
 * Local provider → MEDIA_PROVIDER=local: originals + WebP variants on
 *             the VPS uploads volume, served at /media/* (Phase 2).
 *
 * Components never build media URLs themselves — always `mediaUrl()`.
 */
import 'server-only'
import { getIntegrationConfig } from './integrations.js'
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

/**
 * Phase 2 switch: `MEDIA_PROVIDER=local` stores uploads on the VPS volume
 * (`/app/uploads`) and serves them at `/media/*`. Until it is set, the
 * ImageKit branch stays active (rollback is simply unsetting the variable).
 */
export function localMediaEnabled() {
  return String(process.env.MEDIA_PROVIDER ?? '').trim().toLowerCase() === 'local'
}

export async function mediaUrl(path) {
  if (!path) return null
  if (localMediaEnabled()) return path
  const config = await getIntegrationConfig()
  if (config.media.provider === 'imagekit') {
    return `${config.media.urlEndpoint ?? ''}${path}`
  }
  return path
}

/**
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
  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14)
  const extension = extFor(normalizedMime, name)
  const fileName = fixedName
    ? fixedName.includes('.')
      ? fixedName
      : `${fixedName}.${extension}`
    : `${base ?? 'asset'}-${stamp}.${extension}`

  const useLocal = localMediaEnabled()
  const config = useLocal ? null : await getIntegrationConfig()
  const p = useLocal ? 'local' : config?.media.provider
  if (p === 'local') {
    // Local volume: original bytes untouched + WebP variants beside it.
    return writeLocalMedia({ bytes, fileName, folder, kind, version: stamp })
  }
  if (p === 'imagekit') {
    // Real CDN upload (no SDK — plain REST). Assets stay ordered in the
    // ImageKit library under the same folder + file name.
    const privateKey = config.media.privateKey
    if (!privateKey) throw new Error('ImageKit private key is not configured in settings.')
    const fd = new FormData()
    fd.append('file', new Blob([bytes], { type: normalizedMime }), fileName)
    fd.append('fileName', fileName)
    fd.append('folder', folder)
    fd.append('useUniqueFileName', 'false')
    const res = await fetch('https://upload.imagekit.io/api/v1/files/upload', {
      method: 'POST',
      headers: { Authorization: `Basic ${Buffer.from(`${privateKey}:`).toString('base64')}` },
      body: fd,
    })
    if (!res.ok) throw new Error(`ImageKit upload failed: ${res.status}`)
    const data = await res.json()
    if (!data?.url) throw new Error('ImageKit upload returned no URL.')
    // Same path is reused on replace, so version the URL to bypass any
    // CDN/browser cache still holding the previous logo.
    const version = data.updatedAt ?? data.createdAt ?? Date.now()
    const url = `${data.url}${data.url.includes('?') ? '&' : '?'}updatedAt=${version}`
    return { fileId: data.fileId, path: data.filePath, url, local: false }
  }
  // Mock: echo back a stable placeholder path.
  return {
    fileId: `mock-${Date.now()}-${name}`,
    path: `/media/${name}`,
    url: `/media/${name}`,
    local: false,
  }
}
