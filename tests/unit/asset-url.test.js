import { describe, expect, it } from 'vitest'
import { assetSrcSet, assetUrl, isImageKitAsset, isTransformableImage, isVideoAsset, videoPoster } from '@/lib/asset-url.js'

const IK = 'https://ik.imagekit.io/thesoftwarebase/saif-sports/sports/sport-03.webp'
const IK_QUERY = 'https://ik.imagekit.io/thesoftwarebase/saif-sports/hero/poster.webp?updatedAt=179633046806'
const VIDEO = 'https://ik.imagekit.io/thesoftwarebase/saif-sports/about/videos/about-video.mp4?updatedAt=1796331585978'

describe('asset delivery URLs', () => {
  it('adds a WebP transform, caps enlargement and keeps the existing query', () => {
    expect(assetUrl(IK_QUERY, { width: 800, quality: 80 })).toBe(
      `${IK_QUERY}&tr=w-800,q-80,f-webp,c-at_max`
    )
    expect(assetUrl(IK, { width: 400 })).toBe(`${IK}?tr=w-400,q-80,f-webp,c-at_max`)
  })

  it('replaces an existing transform instead of stacking them', () => {
    expect(assetUrl(`${IK}?tr=w-2000,q-90&updatedAt=1`, { width: 600 })).toBe(
      `${IK}?updatedAt=1&tr=w-600,q-80,f-webp,c-at_max`
    )
    expect(assetUrl(`${IK}?updatedAt=1&tr=w-2000`, { width: 600 })).toBe(
      `${IK}?updatedAt=1&tr=w-600,q-80,f-webp,c-at_max`
    )
  })

  it('passes local, mock and data URLs through untouched', () => {
    expect(assetUrl('/avatars/fighter-1.webp', { width: 200 })).toBe('/avatars/fighter-1.webp')
    expect(assetUrl('data:image/png;base64,abc', { width: 200 })).toBe('data:image/png;base64,abc')
    expect(assetUrl('https://example.com/photo.jpg', { width: 200 })).toBe('https://example.com/photo.jpg')
    expect(assetUrl('', { width: 200 })).toBe('')
  })

  it('never transforms SVG, GIF or video files', () => {
    expect(assetUrl(`${IK}.svg`, { width: 200 })).toBe(`${IK}.svg`)
    expect(assetUrl(`${IK}.gif`, { width: 200 })).toBe(`${IK}.gif`)
    expect(assetUrl(VIDEO, { width: 800 })).toBe(VIDEO)
    expect(isTransformableImage(VIDEO)).toBe(false)
    expect(isVideoAsset(VIDEO)).toBe(true)
  })

  it('clamps quality and rounds widths', () => {
    expect(assetUrl(IK, { width: 799.6, quality: 140 })).toBe(`${IK}?tr=w-800,q-100,f-webp,c-at_max`)
    expect(assetUrl(IK, { width: 0, quality: 0 })).toBe(`${IK}?tr=f-webp`)
  })

  it('builds a sorted, de-duplicated srcSet', () => {
    expect(assetSrcSet(IK, [1200, 480, 800, 480], { quality: 75 })).toBe(
      [
        `${IK}?tr=w-480,q-75,f-webp,c-at_max 480w`,
        `${IK}?tr=w-800,q-75,f-webp,c-at_max 800w`,
        `${IK}?tr=w-1200,q-75,f-webp,c-at_max 1200w`,
      ].join(', ')
    )
    expect(assetSrcSet('/avatars/fighter-1.webp', [200, 400])).toBeUndefined()
    expect(assetSrcSet(IK, [])).toBeUndefined()
  })

  it('derives an ImageKit video poster without touching the video', () => {
    expect(videoPoster(VIDEO, { width: 720 })).toBe(
      'https://ik.imagekit.io/thesoftwarebase/saif-sports/about/videos/about-video.mp4/ik-thumbnail.jpg?tr=w-720,q-75,f-webp,c-at_max'
    )
    expect(videoPoster(IK)).toBeUndefined()
    expect(videoPoster('https://example.com/clip.mp4')).toBeUndefined()
  })

  it('recognises the ImageKit host', () => {
    expect(isImageKitAsset(IK)).toBe(true)
    expect(isImageKitAsset('https://ik.imagekit.io/other/file.webp')).toBe(true)
    expect(isImageKitAsset('https://example.com/ik.imagekit.io/file.webp')).toBe(false)
  })
})
