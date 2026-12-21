/**
 * Local media storage helpers (self-hosted on the VPS).
 *
 * No `server-only` import here: `scripts/cleanup-media.mjs` and unit tests
 * share this module outside Next.
 * Uploads live on the persistent volume (default `<cwd>/uploads` →
 * `/app/uploads` in the container) and are served by
 * `app/media/[...path]/route.ts` at `/media/*`.
 *
 * Images get deterministic WebP variants beside the original:
 * `<name>-400.webp`, `<name>-800.webp`, `<name>-1200.webp` (never enlarged
 * past the source width). SVG, GIF and video keep the original only.
 */
import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'

export const MEDIA_URL_PREFIX = '/media'
export const VARIANT_WIDTHS = [400, 800, 1200]
export const VARIANT_QUALITY = 82

/** Collections whose documents can reference uploaded local media. */
export const MEDIA_REF_COLLECTIONS = ['siteContent', 'sports', 'settings']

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
  ico: 'image/x-icon',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  m4v: 'video/x-m4v',
  ogv: 'video/ogg',
  ogg: 'video/ogg',
  avi: 'video/x-msvideo',
  mkv: 'video/x-matroska',
  '3gp': 'video/3gpp',
  mpg: 'video/mpeg',
  mpeg: 'video/mpeg',
}

const VIDEO_EXTS = new Set(
  Object.entries(MIME_BY_EXT)
    .filter(([, mime]) => mime.startsWith('video/'))
    .map(([ext]) => ext),
)

const NON_VARIANT_EXTS = new Set(['svg', 'gif', ...VIDEO_EXTS])

/**
 * True when a stored file keeps only its original (SVG/GIF/video never get
 * WebP variants). Accepts a bare file name or a relative path.
 */
export function skipsVariants(fileName, kind = 'image') {
  if (kind === 'video') return true
  const ext = path.extname(String(fileName ?? '')).toLowerCase().replace('.', '')
  return NON_VARIANT_EXTS.has(ext)
}

/** Directory holding owner uploads (Docker volume `/app/uploads`). */
export function uploadsRoot() {
  const configured = process.env.UPLOADS_DIR?.trim()
  return configured ? path.resolve(configured) : path.resolve(process.cwd(), 'uploads')
}

/**
 * Normalise path segments (array or slash path) into safe single segments.
 * Rejects traversal, hidden files, backslashes and anything outside the
 * `[A-Za-z0-9._-]` alphabet used by our folders and file names.
 */
export function safeSegments(input) {
  const rawParts = Array.isArray(input) ? input : String(input ?? '').split('/')
  const out = []
  for (const raw of rawParts) {
    if (raw == null) return null
    let seg = String(raw)
    if (!seg) continue
    if (seg.includes('%')) {
      try {
        seg = decodeURIComponent(seg)
      } catch {
        return null
      }
    }
    if (!seg || seg === '.' || seg === '..') return null
    if (seg.startsWith('.')) return null
    if (seg.includes('/') || seg.includes('\\') || seg.includes('\0')) return null
    if (!/^[A-Za-z0-9._-]+$/.test(seg)) return null
    out.push(seg)
  }
  return out.length ? out : null
}

/** Resolve URL segments to a file inside the uploads volume, or null. */
export function resolveMediaFile(segments) {
  const parts = safeSegments(segments)
  if (!parts) return null
  const root = uploadsRoot()
  const abs = path.resolve(root, ...parts)
  const rel = path.relative(root, abs)
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return null
  return { abs, rel: rel.split(path.sep).join('/') }
}

export function contentTypeFor(filePath) {
  const ext = path.extname(String(filePath ?? '')).toLowerCase().replace('.', '')
  return MIME_BY_EXT[ext] ?? 'application/octet-stream'
}

/**
 * Parse a single-range `Range: bytes=…` header.
 * Returns `null` (serve the full file), `'invalid'` (416), or `{start, end}`.
 */
export function parseRangeHeader(header, size) {
  if (!header || typeof header !== 'string' || !Number.isFinite(size) || size <= 0) return null
  const raw = header.trim()
  if (!/^bytes=/i.test(raw)) return null
  const spec = raw.slice(6).split(',')[0].trim()
  const m = /^(\d*)-(\d*)$/.exec(spec)
  if (!m) return null
  const [, a, b] = m
  if (!a && !b) return null
  let start
  let end
  if (!a) {
    const suffix = Number(b)
    if (!Number.isFinite(suffix) || suffix <= 0) return 'invalid'
    start = Math.max(0, size - suffix)
    end = size - 1
  } else {
    start = Number(a)
    end = b ? Number(b) : size - 1
  }
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 'invalid'
  if (start > end || start >= size) return 'invalid'
  end = Math.min(end, size - 1)
  return { start, end }
}

function baseNameOf(fileName) {
  const ext = path.extname(fileName)
  return ext ? fileName.slice(0, -ext.length) : fileName
}

/** Render the 400/800/1200 WebP variant buffers without touching disk. */
async function renderVariants(bytes) {
  const sharp = (await import('sharp')).default
  const meta = await sharp(bytes).metadata()
  if (!meta.width || !meta.height) throw new Error('Image has no readable dimensions.')
  const rendered = []
  for (const width of VARIANT_WIDTHS) {
    const target = Math.min(width, meta.width)
    const buf = await sharp(bytes)
      .rotate()
      .resize({ width: target, withoutEnlargement: true })
      .webp({ quality: VARIANT_QUALITY })
      .toBuffer()
    rendered.push({ width, bytes: buf })
  }
  return rendered
}

/** Write one file atomically so readers never observe a partial upload. */
async function writeFileAtomic(abs, bytes) {
  const tmp = `${abs}.part-${process.pid}-${crypto.randomBytes(6).toString('hex')}`
  try {
    await fs.writeFile(tmp, bytes)
    await fs.rename(tmp, abs)
  } catch (err) {
    await fs.rm(tmp, { force: true }).catch(() => {})
    throw err
  }
}

async function exists(abs) {
  try {
    await fs.access(abs)
    return true
  } catch {
    return false
  }
}

/** Generate the 400/800/1200 WebP variants beside an image original. */
export async function writeVariants(bytes, absOriginal, baseName = baseNameOf(path.basename(absOriginal))) {
  const rendered = await renderVariants(bytes)
  const dir = path.dirname(absOriginal)
  const written = []
  for (const variant of rendered) {
    const out = path.join(dir, `${baseName}-${variant.width}.webp`)
    await writeFileAtomic(out, variant.bytes)
    written.push({ width: variant.width, file: out, bytes: variant.bytes.length })
  }
  return written
}

/**
 * Store one upload on the local volume (original untouched) and generate
 * image variants. Variant buffers are rendered before anything is written,
 * so an undecodable image throws without overwriting an existing file (e.g.
 * a fixed-name brand logo). All files are staged and renamed into place.
 */
export async function writeLocalMedia({ bytes, fileName, folder, kind = 'image', version = null }) {
  const folderParts = safeSegments(folder)
  const nameParts = safeSegments([fileName])
  if (!folderParts || !nameParts) throw new Error('Invalid local media path.')

  const skipVariants = skipsVariants(nameParts[0], kind)
  const rendered = skipVariants ? [] : await renderVariants(bytes)

  const root = uploadsRoot()
  const dir = path.join(root, ...folderParts)
  const abs = path.join(dir, nameParts[0])
  const targets = [{ abs, bytes }]
  for (const variant of rendered) {
    targets.push({ abs: path.join(dir, `${baseNameOf(nameParts[0])}-${variant.width}.webp`), bytes: variant.bytes })
  }

  await fs.mkdir(dir, { recursive: true })
  const staged = []
  try {
    for (const target of targets) {
      const tmp = `${target.abs}.part-${process.pid}-${crypto.randomBytes(6).toString('hex')}`
      staged.push({ tmp, abs: target.abs, existed: await exists(target.abs) })
      await fs.writeFile(tmp, target.bytes)
    }
    const committed = []
    try {
      for (const item of staged) {
        await fs.rename(item.tmp, item.abs)
        committed.push(item)
      }
    } catch (err) {
      // Roll back files created by this call; leave pre-existing files alone.
      for (const item of committed) {
        if (!item.existed) await fs.rm(item.abs, { force: true }).catch(() => {})
      }
      throw err
    }
  } finally {
    await Promise.all(staged.map((item) => fs.rm(item.tmp, { force: true }).catch(() => {})))
  }

  const relPath = [...folderParts, nameParts[0]].join('/')
  const stamp =
    version ?? new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14)
  return {
    fileId: relPath,
    path: `/${relPath}`,
    url: `${MEDIA_URL_PREFIX}/${relPath}?v=${stamp}`,
    local: true,
    variants: rendered.map((v) => v.width),
  }
}

export function sha256(bytes) {
  return crypto.createHash('sha256').update(bytes).digest('hex')
}

function isPlainObject(value) {
  if (!value || typeof value !== 'object') return false
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

/** Map a `/media/<rel>?v=…` URL string to its uploads-relative file path. */
function localRelFromString(value) {
  if (typeof value !== 'string' || !value.startsWith(`${MEDIA_URL_PREFIX}/`)) return null
  let rest = value.slice(MEDIA_URL_PREFIX.length + 1)
  const cut = rest.search(/[?#]/)
  if (cut >= 0) rest = rest.slice(0, cut)
  if (!rest) return null
  const parts = safeSegments(rest.split('/'))
  return parts ? parts.join('/') : null
}

/**
 * Collect unique local upload paths referenced in an arbitrary value
 * (old document, new document, nested arrays/objects). Only `/media/*`
 * strings count; external URLs, data URLs, avatars and unsafe paths are
 * ignored. Query/version and hash suffixes are stripped.
 */
export function collectLocalMediaPaths(value, out = new Set()) {
  if (typeof value === 'string') {
    const rel = localRelFromString(value)
    if (rel) out.add(rel)
    return out
  }
  if (Array.isArray(value)) {
    for (const item of value) collectLocalMediaPaths(item, out)
    return out
  }
  if (isPlainObject(value)) {
    for (const child of Object.values(value)) collectLocalMediaPaths(child, out)
  }
  return out
}

/**
 * Variant paths generated beside a stored image (`-400/-800/-1200.webp`).
 * SVG, GIF and video keep only the original, so they have no variants.
 * Returns [] for empty input; callers pass safe relative paths.
 */
export function variantRelPaths(relPath) {
  if (typeof relPath !== 'string' || !relPath) return []
  const parts = relPath.split('/')
  if (parts.some((part) => !part)) return []
  const fileName = parts[parts.length - 1]
  if (skipsVariants(fileName)) return []
  const base = baseNameOf(fileName)
  return VARIANT_WIDTHS.map((width) =>
    [...parts.slice(0, -1), `${base}-${width}.webp`].join('/'),
  )
}

/**
 * Delete a stored original and its generated variants from the uploads
 * volume. Missing files are ignored; returns the relative paths removed.
 * Unsafe paths return [] without touching disk. `keepPaths` lists variant (or
 * original) paths that must stay, e.g. variants shared with a still-
 * referenced same-base file when a fixed-name asset changes extension.
 */
export async function deleteLocalMedia(relPath, { keepPaths = null } = {}) {
  if (typeof relPath !== 'string' || !relPath) return []
  const parts = safeSegments(relPath.split('/'))
  if (!parts) return []
  const rel = parts.join('/')
  const keep = keepPaths instanceof Set ? keepPaths : keepPaths ? new Set(keepPaths) : null
  const removed = []
  for (const target of [rel, ...variantRelPaths(rel)]) {
    if (keep?.has(target)) continue
    const file = resolveMediaFile(target.split('/'))
    if (!file) continue
    try {
      await fs.unlink(file.abs)
      removed.push(file.rel)
    } catch (err) {
      if (err?.code === 'ENOENT') continue
      throw err
    }
  }
  return removed
}
