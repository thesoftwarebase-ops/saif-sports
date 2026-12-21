import type { ImgHTMLAttributes } from 'react'
import { assetSrcSet, assetUrl } from '@/lib/asset-url.js'

type AssetImageProps = Omit<ImgHTMLAttributes<HTMLImageElement>, 'src' | 'srcSet'> & {
  src: string
  /** Responsive widths, e.g. [480, 800, 1200]. Omit for a fixed size. */
  widths?: readonly number[]
  /** Browser layout hint that pairs with `widths`. */
  sizes?: string
  /** ImageKit quality, 1-100. */
  quality?: number
  /** Width for the plain `src` fallback / fixed-size image. */
  baseWidth?: number
}

/**
 * One `<img>` for owner-uploaded assets.
 *
 * ImageKit URLs get a WebP transform and, when `widths` is present, a real
 * `srcSet`/`sizes` pair. Local `/media/*` assets point at the pre-generated
 * WebP variants (400/800/1200). Other local files, avatars and data URLs
 * pass through untouched. The asset in the library is never modified.
 */
export function AssetImage({ src, widths, sizes, quality, baseWidth, alt, ...rest }: AssetImageProps) {
  const srcSet = widths?.length ? assetSrcSet(src, [...widths], { quality }) : undefined
  const fallbackWidth =
    baseWidth ?? (widths?.length ? widths[Math.floor(widths.length / 2)] : undefined)
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={assetUrl(src, { width: fallbackWidth, quality })}
      srcSet={srcSet}
      sizes={srcSet ? sizes : undefined}
      alt={alt}
      {...rest}
    />
  )
}
