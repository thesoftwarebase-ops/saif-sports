/**
 * Media adapter (mock-first).
 *
 * Mock mode → local placeholder paths (dev/test).
 * Live mode → ImageKit upload + CDN URLs using the keys saved in
 *             /super-admin/settings (Phase 1).
 * Local provider → sharp → WebP/AVIF → Caddy volume (Phase 2).
 *
 * Components never build media URLs themselves — always `mediaUrl()`.
 */
import 'server-only'
import { getIntegrationConfig } from './integrations.js'

const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif'])
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024

const EXT_BY_MIME = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/avif': 'avif',
}

function extFor(mime, name) {
  if (EXT_BY_MIME[mime]) return EXT_BY_MIME[mime]
  const tail = String(name ?? '').split('.').pop()?.toLowerCase() ?? ''
  return /^[a-z0-9]{2,4}$/.test(tail) ? tail : 'jpg'
}

export function validateUpload({ mime, bytes }) {
  if (!ALLOWED_MIME.has(mime)) return { ok: false, reason: 'unsupported-mime' }
  if (bytes > MAX_UPLOAD_BYTES) return { ok: false, reason: 'too-large' }
  return { ok: true }
}

export async function mediaUrl(path) {
  if (!path) return null
  const config = await getIntegrationConfig()
  if (config.media.provider === 'imagekit') {
    return `${config.media.urlEndpoint ?? ''}${path}`
  }
  return path
}

/**
 * @param {{ bytes: Uint8Array, mime: string, name: string, folder?: string, base?: string | null }} input
 */
export async function uploadMedia({ bytes, mime, name, folder = '/saif-sports/misc', base = null }) {
  const check = validateUpload({ mime, bytes: bytes.length })
  if (!check.ok) throw new Error(`Invalid upload: ${check.reason}`)
  const config = await getIntegrationConfig()
  const p = config.media.provider
  if (p === 'imagekit') {
    // Real CDN upload: organized folder + sequential base name
    // (e.g. /saif-sports/sports/sport-03-20261118-0130.jpg) so assets
    // stay ordered in the ImageKit library. No SDK — plain REST.
    const privateKey = config.media.privateKey
    if (!privateKey) throw new Error('ImageKit private key is not configured in settings.')
    const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 12)
    const fileName = `${base ?? 'asset'}-${stamp}.${extFor(mime, name)}`
    const fd = new FormData()
    fd.append('file', new Blob([bytes], { type: mime }), fileName)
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
    return { fileId: data.fileId, path: data.filePath, url: data.url }
  }
  if (p === 'local') {
    throw new Error('Local provider is not configured yet (Phase 2).')
  }
  // Mock: echo back a stable placeholder path.
  return { fileId: `mock-${Date.now()}-${name}`, path: `/media/${name}`, url: `/media/${name}` }
}
