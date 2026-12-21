/*
 * Asset delivery helpers (pure).
 *
 * The owner's uploads are immutable: nothing here rewrites, re-encodes or
 * re-uploads a file. It only builds delivery URLs so the app serves the right
 * bytes without touching the asset in the library:
 * - Local `/media/*` URLs get the pre-generated WebP variants written beside
 *   the original at upload time (`-400`, `-800`, `-1200`).
 *
 * Non-media URLs (mock paths, data URLs, local avatars, external links)
 * pass through untouched. SVG and GIF are skipped so vectors and animation
 * are never rasterised by a resize.
 */

const LOCAL_MEDIA = /^\/media\/[^/?#]/i
const LOCAL_RASTER_EXT = /\.(jpe?g|png|webp|avif|heic|heif|tiff?|bmp)$/i
const LOCAL_VARIANT_WIDTHS = [400, 800, 1200]
const VIDEO_EXT = /\.(mp4|webm|mov|m4v|ogv|avi|mkv)(?:[?#]|$)/i
const SKIP_IMAGE_EXT = /\.(svg|gif)(?:[?#]|$)/i

/** True for files served from the VPS uploads volume at `/media/*`. */
export function isLocalAsset(url) {
  return typeof url === 'string' && LOCAL_MEDIA.test(url)
}

/** True when the URL is a video file. */
export function isVideoAsset(url) {
  return typeof url === 'string' && VIDEO_EXT.test(url)
}

/** True when a local image can take a variant swap. */
export function isTransformableImage(url) {
  return isLocalAsset(url) && !isVideoAsset(url) && !SKIP_IMAGE_EXT.test(url)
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
 * - Local `/media/*`: swaps to the matching pre-generated WebP variant and
 *   keeps the `?v=` cache stamp.
 * - Everything else passes through untouched.
 *
 * @param {string} url
 * @param {{ width?: number, height?: number, quality?: number }} [options]
 *   Only `width` selects a variant; `height` and `quality` are accepted for
 *   call-site compatibility and ignored (variants are pre-generated).
 */
export function assetUrl(url, { width } = {}) {
  if (!url) return url
  if (isLocalAsset(url)) return localVariantUrl(url, width)
  return url
}

/**
 * Build a responsive `srcSet` for one local image. Widths are de-duplicated,
 * sorted and clamped to positive whole pixels; they map onto the generated
 * variant ladder (duplicate buckets collapse). Non-media URLs return
 * `undefined` so the caller keeps a plain `<img>`.
 *
 * @param {string} url
 * @param {number[]} widths
 */
export function assetSrcSet(url, widths) {
  if (!url || !isLocalAsset(url) || !Array.isArray(widths)) return undefined
  const list = [...new Set(widths)]
    .filter((width) => Number.isFinite(width) && width > 0)
    .map((width) => Math.round(width))
    .sort((a, b) => a - b)
  if (list.length === 0) return undefined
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
