import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))

// `@/` alias is provided by vitest.config.ts (test.alias).
import { getPageContent, getSports, getCourts, getSettings, isDateDisabled } from '@/data/site'
import { getHomeHero, getTestimonials } from '@/data/site'

describe('site.js doorway (mock provider)', () => {
  it('returns validated events content', async () => {
    const { getEventsPage } = await import('@/data/site')
    const page = await getEventsPage()
    expect(page.heading.length).toBeGreaterThan(0)
    expect(page.sections.length).toBeGreaterThan(0)
  })

  it('returns null for unknown pages', async () => {
    await expect(getPageContent('nope')).resolves.toBeNull()
  })

  it('returns null for pages with dedicated modules (home, about, enquiry, events)', async () => {
    // Home, About, Enquiry, and Events live in their own modules —
    // never in siteContent.
    await expect(getPageContent('home')).resolves.toBeNull()
    await expect(getPageContent('about')).resolves.toBeNull()
    await expect(getPageContent('enquiry')).resolves.toBeNull()
    await expect(getPageContent('events')).resolves.toBeNull()
  })

  it('returns sports and courts', async () => {
    const sports = await getSports()
    expect(sports.length).toBe(2)
    // Mock courts stay empty by design (legacy ids retired) — empty
    // courts inherit everything from their sport (lib/pricing.js).
    const courts = await getCourts('badminton')
    expect(courts).toEqual([])
  })

  it('returns settings with the 7-day window', async () => {
    const settings = await getSettings()
    expect(settings.bookingWindowDays).toBe(7)
    expect(settings.currency).toBe('INR')
  })

  it('flags disabled days', async () => {
    await expect(isDateDisabled('2026-11-15')).resolves.toBe(true)
    await expect(isDateDisabled('2026-11-11')).resolves.toBe(false)
  })

  it('returns the home hero with 2–4 slides', async () => {
    const { hero, slideSeconds, sections } = await getHomeHero()
    expect(hero.slides.length).toBeGreaterThanOrEqual(1)
    expect(hero.slides.length).toBeLessThanOrEqual(4)
    expect(slideSeconds).toBe(10)
    expect(sections.steps.length).toBe(3)
  })

  it('returns the about hero with closer', async () => {
    const { getAboutHero } = await import('@/data/site')
    const { hero, closer } = await getAboutHero()
    expect(hero.slides.length).toBeGreaterThanOrEqual(1)
    expect(closer.ctaLabel.length).toBeGreaterThan(0)
  })

  it('returns placeholder testimonials', async () => {
    const wall = await getTestimonials()
    expect(wall.length).toBe(12)
    expect(wall[0]?.quote.length).toBeGreaterThan(0)
  })
})
