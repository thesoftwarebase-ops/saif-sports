import { describe, expect, it } from 'vitest'
import { homeConfigInputSchema, homeHeroSchema } from '@/data/schemas'
import { homeHero, homeSections } from '@/data/mock/pages/home.js'
import { testimonials } from '@/data/mock/pages/testimonials.js'
import { MAX_VIDEO_BYTES, normalizeMime, uploadStamp, validateUpload } from '@/lib/media.js'

const base = () => ({
  hero: { ...homeHero },
  sections: structuredClone(homeSections),
  testimonials: structuredClone(testimonials),
})

describe('home config input', () => {
  it('accepts the live mock content and defaults slide timing', () => {
    const hero = homeHeroSchema.parse(homeHero)
    expect(hero.slideSeconds).toBe(10)
    expect(homeConfigInputSchema.safeParse(base()).success).toBe(true)
  })

  it('allows relative image paths used by the public page', () => {
    const input = base()
    input.sections.experience.image = '/home-images/portrait-2.jpeg'
    input.sections.firstVisit.points[0].image = '/home-images/walk-in.jpeg'
    expect(homeConfigInputSchema.safeParse(input).success).toBe(true)
  })

  it('rejects duplicate slide ids, which would break the carousel keys', () => {
    const input = base()
    input.hero.slides[1].id = input.hero.slides[0].id
    expect(homeConfigInputSchema.safeParse(input).success).toBe(false)
  })
})

describe('media upload formats', () => {
  it('accepts common image and video formats, including extension fallbacks', () => {
    expect(validateUpload({ mime: 'image/svg+xml', bytes: 100 }).ok).toBe(true)
    expect(validateUpload({ mime: 'image/gif', bytes: 100 }).ok).toBe(true)
    expect(validateUpload({ mime: 'image/heic', bytes: 100 }).ok).toBe(true)
    expect(validateUpload({ mime: 'video/quicktime', bytes: 100, kind: 'video' }).ok).toBe(true)
    expect(validateUpload({ mime: 'video/x-matroska', bytes: 100, kind: 'video' }).ok).toBe(true)
    expect(
      validateUpload({ mime: 'application/octet-stream', name: 'clip.mkv', bytes: 100, kind: 'video' }).ok,
    ).toBe(true)
    expect(normalizeMime('', 'photo.HEIC')).toBe('image/heic')
  })

  it('still rejects unknown formats and oversized videos', () => {
    expect(validateUpload({ mime: 'application/pdf', bytes: 100 }).ok).toBe(false)
    expect(
      validateUpload({
        mime: 'video/mp4',
        bytes: MAX_VIDEO_BYTES + 1,
        kind: 'video',
      }).ok,
    ).toBe(false)
  })

  it('stamps upload names with milliseconds so same-second uploads stay distinct', () => {
    const first = uploadStamp(new Date('2026-12-21T14:41:42.001Z'))
    const second = uploadStamp(new Date('2026-12-21T14:41:42.900Z'))
    expect(first).toBe('20261221144142001')
    expect(second).toBe('20261221144142900')
    expect(first).not.toBe(second)
  })
})
