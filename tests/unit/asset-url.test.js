import { describe, expect, it } from 'vitest'
import {
  assetSrcSet,
  assetUrl,
  isLocalAsset,
  isTransformableImage,
  isVideoAsset,
} from '@/lib/asset-url.js'

const LOCAL_BASE = '/media/saif-sports/about/hero/about-hero-20261203205924'
const LOCAL = `${LOCAL_BASE}.webp?v=1796331566190`
const LOCAL_JPG = '/media/saif-sports/sports/sport-03-202611172120.jpg?v=1796331566190'
const LOCAL_MP4 = '/media/saif-sports/about/videos/about-video-20261203205944.mp4?v=1796331585978'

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
    expect(isVideoAsset(LOCAL_MP4)).toBe(true)
  })

  it('passes non-local, mock, data and external URLs through untouched', () => {
    expect(assetUrl('/avatars/fighter-1.webp', { width: 200 })).toBe('/avatars/fighter-1.webp')
    expect(assetUrl('data:image/png;base64,abc', { width: 200 })).toBe('data:image/png;base64,abc')
    expect(assetUrl('https://example.com/photo.jpg', { width: 200 })).toBe('https://example.com/photo.jpg')
    expect(assetUrl('', { width: 200 })).toBe('')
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
    expect(assetSrcSet('/avatars/fighter-1.webp', [200, 400])).toBeUndefined()
    expect(assetSrcSet(LOCAL, [])).toBeUndefined()
  })

  it('recognises only root-relative /media asset URLs', () => {
    expect(isLocalAsset(LOCAL)).toBe(true)
    expect(isLocalAsset('/media/saif-sports/site/photo.png')).toBe(true)
    expect(isLocalAsset('https://example.com/media/photo.png')).toBe(false)
    expect(isLocalAsset('/avatars/fighter-1.webp')).toBe(false)
    expect(isLocalAsset('//media/saif-sports/site/photo.webp')).toBe(false)
    expect(isLocalAsset('')).toBe(false)
  })
})
