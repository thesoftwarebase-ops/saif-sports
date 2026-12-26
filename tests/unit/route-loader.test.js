import { describe, expect, it } from 'vitest'
import { isRouteNavigation } from '@/lib/navigation-intent.js'

const CURRENT = { origin: 'https://saif.test', pathname: '/admin/bookings', search: '?date=2026-12-08' }

function click(overrides = {}) {
  return {
    href: '/admin/calendar',
    target: null,
    hasDownload: false,
    button: 0,
    defaultPrevented: false,
    metaKey: false,
    ctrlKey: false,
    shiftKey: false,
    altKey: false,
    resolved: { origin: 'https://saif.test', pathname: '/admin/calendar', search: '' },
    current: CURRENT,
    ...overrides,
  }
}

describe('route loader intent', () => {
  it('shows the loader for a plain internal link', () => {
    expect(isRouteNavigation(click())).toBe(true)
  })

  it('shows the loader when only the query changes', () => {
    expect(
      isRouteNavigation(
        click({
          href: '/admin/bookings?date=2026-12-09',
          resolved: { origin: 'https://saif.test', pathname: '/admin/bookings', search: '?date=2026-12-09' },
        }),
      ),
    ).toBe(true)
  })

  it('stays quiet for the page that is already open', () => {
    expect(
      isRouteNavigation(
        click({
          href: '/admin/bookings?date=2026-12-08',
          resolved: { origin: 'https://saif.test', pathname: '/admin/bookings', search: '?date=2026-12-08' },
        }),
      ),
    ).toBe(false)
    // The same page with a hash is not a page load either.
    expect(
      isRouteNavigation(
        click({
          href: '/admin/bookings?date=2026-12-08#main',
          resolved: { origin: 'https://saif.test', pathname: '/admin/bookings', search: '?date=2026-12-08' },
        }),
      ),
    ).toBe(false)
  })

  it('stays quiet for a refresh-only tap (active tab with a different href)', () => {
    expect(
      isRouteNavigation(
        click({
          href: '/dashboard',
          resolved: { origin: 'https://saif.test', pathname: '/dashboard', search: '' },
          current: { origin: 'https://saif.test', pathname: '/dashboard/cricket-football', search: '' },
          refreshOnly: true,
        }),
      ),
    ).toBe(false)
  })

  it('stays quiet for links that leave the page alone', () => {
    expect(isRouteNavigation(click({ ctrlKey: true }))).toBe(false)
    expect(isRouteNavigation(click({ metaKey: true }))).toBe(false)
    expect(isRouteNavigation(click({ shiftKey: true }))).toBe(false)
    expect(isRouteNavigation(click({ altKey: true }))).toBe(false)
    expect(isRouteNavigation(click({ button: 1 }))).toBe(false)
    expect(isRouteNavigation(click({ defaultPrevented: true }))).toBe(false)
    expect(isRouteNavigation(click({ target: '_blank' }))).toBe(false)
    expect(isRouteNavigation(click({ hasDownload: true }))).toBe(false)
    expect(isRouteNavigation(click({ href: '#main' }))).toBe(false)
    expect(isRouteNavigation(click({ href: 'mailto:owner@saif.test' }))).toBe(false)
    expect(isRouteNavigation(click({ href: 'tel:+919000000000' }))).toBe(false)
    expect(isRouteNavigation(click({ href: '' }))).toBe(false)
  })

  it('stays quiet for another origin', () => {
    expect(
      isRouteNavigation(
        click({
          href: 'https://maps.google.com/place',
          resolved: { origin: 'https://maps.google.com', pathname: '/place', search: '' },
        }),
      ),
    ).toBe(false)
  })

  it('never shows the loader when the target cannot be resolved', () => {
    expect(isRouteNavigation(click({ resolved: null }))).toBe(false)
  })
})
