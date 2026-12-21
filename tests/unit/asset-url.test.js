import { describe, expect, it } from 'vitest'
import {
  assetSrcSet,
  assetUrl,
  isImageKitAsset,
  isLocalAsset,
  isTransformableImage,
  isVideoAsset,
  videoPoster,
} from '@/lib/asset-url.js'

const IK = 'https://ik.imagekit.io/thesoftwarebase/saif-sports/sports/sport-03.webp'
const IK_QUERY = 'https://ik.imagekit.io/thesoftwarebase/saif-sports/hero/poster.webp?updatedAt=179633046806'
const VIDEO = 'https://ik.imagekit.io/thesoftwarebase/saif-sports/about/videos/about-video.mp4?updatedAt=1796331585978'
const LOCAL_BASE = '/media/saif-sports/about/hero/about-hero-20261203205924'
const LOCAL = `${LOCAL_BASE}.webp?v=1796331566190`
const LOCAL_JPG = '/media/saif-sports/sports/sport-03-202611172120.jpg?v=1796331566190'
const LOCAL_MP4 = '/media/saif-sports/about/videos/about-video-20261203205944.mp4?v=1796331585978'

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

describe('local /media delivery URLs', () => {
  it('maps a requested width onto the 400/800/1200 WebP variant ladder', () => {
    expect(assetUrl(LOCAL, { width: 200 })).toBe(`${LOCAL_BASE}-400.webp?v=1796331566190`)
    expect(assetUrl(LOCAL, { width: 400 })).toBe(`${LOCAL_BASE}-400.webp?v=1796331566190`)
    expect(assetUrl(LOCAL, { width: 401 })).toBe(`${LOCAL_BASE}-800.webp?v=1796331566190`)
    expect(assetUrl(LOCAL, { width: 640, quality: 30 })).toBe(`${LOCAL_BASE}-800.webp?v=1796331566190`)
    expect(assetUrl(LOCAL, { width: 960 })).toBe(`${LOCAL_BASE}-1200.webp?v=1796331566190`)
    expect(assetUrl(LOCAL, { width: 2000 })).toBe(`${LOCAL_BASE}-1200.webp?v=1796331566190`)
    expect(assetUrl(LOCAL)).toBe(LOCAL)
  })

  it('replaces the original extension and keeps the cache stamp', () => {
    expect(assetUrl(LOCAL_JPG, { width: 800 })).toBe(
      '/media/saif-sports/sports/sport-03-202611172120-800.webp?v=1796331566190'
    )
  })

  it('never swaps SVG, GIF or video to a variant', () => {
    expect(assetUrl('/media/saif-sports/site/logo.svg', { width: 400 })).toBe(
      '/media/saif-sports/site/logo.svg'
    )
    expect(assetUrl('/media/saif-sports/site/anim.gif', { width: 400 })).toBe(
      '/media/saif-sports/site/anim.gif'
    )
    expect(assetUrl(LOCAL_MP4, { width: 800 })).toBe(LOCAL_MP4)
    expect(isTransformableImage(LOCAL_MP4)).toBe(false)
    expect(isTransformableImage('/media/saif-sports/site/logo.svg')).toBe(false)
    expect(isTransformableImage(LOCAL)).toBe(true)
    expect(videoPoster(LOCAL_MP4, { width: 720 })).toBeUndefined()
  })

  it('builds a de-duplicated variant srcSet', () => {
    expect(assetSrcSet(LOCAL, [640, 960, 1280])).toBe(
      [
        `${LOCAL_BASE}-800.webp?v=1796331566190 800w`,
        `${LOCAL_BASE}-1200.webp?v=1796331566190 1200w`,
      ].join(', ')
    )
    expect(assetSrcSet(LOCAL, [1200, 210, 420, 630, 210])).toBe(
      [
        `${LOCAL_BASE}-400.webp?v=1796331566190 400w`,
        `${LOCAL_BASE}-800.webp?v=1796331566190 800w`,
        `${LOCAL_BASE}-1200.webp?v=1796331566190 1200w`,
      ].join(', ')
    )
    expect(assetSrcSet(LOCAL_JPG, [800, 480])).toBe(
      '/media/saif-sports/sports/sport-03-202611172120-800.webp?v=1796331566190 800w'
    )
    expect(assetSrcSet(LOCAL_MP4, [400, 800])).toBeUndefined()
  })

  it('recognises only root-relative /media asset URLs', () => {
    expect(isLocalAsset(LOCAL)).toBe(true)
    expect(isLocalAsset('/media/saif-sports/site/photo.png')).toBe(true)
    expect(isLocalAsset(IK)).toBe(false)
    expect(isLocalAsset('/avatars/fighter-1.webp')).toBe(false)
    expect(isLocalAsset('//media/saif-sports/site/photo.webp')).toBe(false)
    expect(isLocalAsset('')).toBe(false)
  })
})
