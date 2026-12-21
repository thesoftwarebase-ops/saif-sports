/*
 * Asset delivery helpers (pure).
 *
 * The owner's uploads are immutable: nothing here rewrites, re-encodes or
 * re-uploads a file. It only builds delivery URLs so the app serves the right
 * bytes without touching the asset in the library:
 * - ImageKit URLs get transform parameters (resize, quality, WebP) and a
 *   derived video poster.
 * - Local `/media/*` URLs get the pre-generated WebP variants written beside
 *   the original at upload / migration time (`-400`, `-800`, `-1200`).
 *
 * `f-webp` is deliberate: `f-auto` returns PNG when the request has no
 * Accept header (which made some thumbnails larger than the original).
 * WebP is supported by every browser the app targets and preserves alpha.
 *
 * `c-at_max` rides along with every requested width/height so a small
 * original (some owner files are only 432 px wide) is never enlarged into
 * a heavier file than the source.
 *
 * Non-media URLs (mock paths, data URLs, local avatars, external links)
 * pass through untouched. SVG and GIF are skipped so vectors and animation
 * are never rasterised by a resize.
 */

const IMAGEKIT_HOST = /^https?:\/\/ik\.imagekit\.io\//i
const LOCAL_MEDIA = /^\/media\/[^/?#]/i
const LOCAL_RASTER_EXT = /\.(jpe?g|png|webp|avif|heic|heif|tiff?|bmp)$/i
const LOCAL_VARIANT_WIDTHS = [400, 800, 1200]
const VIDEO_EXT = /\.(mp4|webm|mov|m4v|ogv|avi|mkv)(?:[?#]|$)/i
const SKIP_IMAGE_EXT = /\.(svg|gif)(?:[?#]|$)/i

/** True only for files served by ImageKit. */
export function isImageKitAsset(url) {
  return typeof url === 'string' && IMAGEKIT_HOST.test(url)
}

/** True for files served from the VPS uploads volume at `/media/*`. */
export function isLocalAsset(url) {
  return typeof url === 'string' && LOCAL_MEDIA.test(url)
}

/** True when the URL is a video file (ImageKit or not). */
export function isVideoAsset(url) {
  return typeof url === 'string' && VIDEO_EXT.test(url)
}

/** True when an image can take a delivery transform / variant swap. */
export function isTransformableImage(url) {
  return (
    (isImageKitAsset(url) || isLocalAsset(url)) &&
    !isVideoAsset(url) &&
    !SKIP_IMAGE_EXT.test(url)
  )
}

function withoutTransform(url) {
  const q = url.indexOf('?')
  if (q === -1) return url
  const base = url.slice(0, q)
  const params = url
    .slice(q + 1)
    .split('&')
    .filter((part) => part && !/^tr=/i.test(part))
  return params.length ? `${base}?${params.join('&')}` : base
}

/** Smallest generated variant bucket that covers the requested width. */
function localVariantWidth(width) {
  if (!Number.isFinite(width) || width <= 0) return null
  const rounded = Math.round(width)
  return (
    LOCAL_VARIANT_WIDTHS.find((bucket) => bucket >= rounded) ??
    LOCAL_VARIANT_WIDTHS[LOCAL_VARIANT_WIDTHS.length - 1]
  )
}

function localVariantUrl(url, width) {
  if (!isLocalAsset(url) || isVideoAsset(url) || SKIP_IMAGE_EXT.test(url)) return url
  const bucket = localVariantWidth(width)
  if (!bucket) return url
  const [pathname, ...rest] = url.split('?')
  if (!LOCAL_RASTER_EXT.test(pathname)) return url
  const query = rest.length ? `?${rest.join('?')}` : ''
  const base = pathname.replace(/\.[^./]+$/, '')
  return `${base}-${bucket}.webp${query}`
}

/**
 * Build the delivery URL for an image.
 * - ImageKit: adds a transform, preserving existing query parameters.
 * - Local `/media/*`: swaps to the matching pre-generated WebP variant and
 *   keeps the `?v=` cache stamp.
 * - Everything else passes through untouched.
 *
 * @param {string} url
 * @param {{ width?: number, height?: number, quality?: number }} [options]
 */
export function assetUrl(url, { width, height, quality = 80 } = {}) {
  if (!url) return url
  if (isLocalAsset(url)) return localVariantUrl(url, width)
  if (!isTransformableImage(url)) return url
  const parts = []
  let sized = false
  if (Number.isFinite(width) && width > 0) {
    parts.push(`w-${Math.round(width)}`)
    sized = true
  }
  if (Number.isFinite(height) && height > 0) {
    parts.push(`h-${Math.round(height)}`)
    sized = true
  }
  if (Number.isFinite(quality) && quality > 0) {
    parts.push(`q-${Math.max(1, Math.min(100, Math.round(quality)))}`)
  }
  parts.push('f-webp')
  // at_max = fit within the requested box but never enlarge the source.
  if (sized) parts.push('c-at_max')
  const clean = withoutTransform(url)
  const sep = clean.includes('?') ? '&' : '?'
  return `${clean}${sep}tr=${parts.join(',')}`
}

/**
 * Build a responsive `srcSet` for one image. Widths are de-duplicated,
 * sorted and clamped to positive whole pixels. Local assets map onto the
 * generated variant ladder (duplicate buckets collapse). Non-media URLs
 * return `undefined` so the caller keeps a plain `<img>`.
 *
 * @param {string} url
 * @param {number[]} widths
 * @param {{ quality?: number }} [options]
 */
export function assetSrcSet(url, widths, { quality = 80 } = {}) {
  if (!url || !isTransformableImage(url) || !Array.isArray(widths)) return undefined
  const list = [...new Set(widths)]
    .filter((width) => Number.isFinite(width) && width > 0)
    .map((width) => Math.round(width))
    .sort((a, b) => a - b)
  if (list.length === 0) return undefined
  if (isLocalAsset(url)) {
    const candidates = new Map()
    for (const width of list) {
      const bucket = localVariantWidth(width)
      if (!bucket) continue
      const href = localVariantUrl(url, width)
      if (href === url) return undefined
      if (!candidates.has(bucket)) candidates.set(bucket, `${href} ${bucket}w`)
    }
    return candidates.size ? [...candidates.values()].join(', ') : undefined
  }
  return list.map((width) => `${assetUrl(url, { width, quality })} ${width}w`).join(', ')
}

/**
 * Poster frame for an ImageKit video, derived on the CDN - the video file
 * itself is not touched. Returns `undefined` for anything that is not an
 * ImageKit video (including local `/media/*.mp4`), so `poster={...}` stays
 * absent rather than broken.
 *
 * @param {string} url
 * @param {{ width?: number, quality?: number }} [options]
 */
export function videoPoster(url, { width, quality = 75 } = {}) {
  if (!isImageKitAsset(url) || !isVideoAsset(url)) return undefined
  const base = withoutTransform(url).split('?')[0]
  const thumb = `${base}/ik-thumbnail.jpg`
  return assetUrl(thumb, { width, quality })
}
