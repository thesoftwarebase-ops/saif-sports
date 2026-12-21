import { describe, expect, it } from 'vitest'
import { navbarConfigInputSchema } from '../../data/schemas.js'

const base = {
  venueName: 'Saif Sports',
  venueArea: 'Thanjavur, Tamil Nadu',
  logoUrl: '/saif-sports-logo.png',
  links: [
    { href: '/', label: 'Home' },
    { href: '/about', label: 'About' },
    { href: '/enquiry', label: 'Enquiry' },
    { href: '/events', label: 'Events' },
  ],
  loginLabel: 'Login / Register',
  dashboardLabel: 'Dashboard',
  menuOpenLabel: 'Open menu',
  menuCloseLabel: 'Close menu',
  skipLabel: 'Skip to content',
  publicPagesLabel: 'Public pages',
  primaryLabel: 'Primary',
  installTitle: 'Install the App',
  installCaption: 'Free · iOS & Android',
}

describe('navbar config schema', () => {
  it('accepts the shipped navbar', () => {
    expect(navbarConfigInputSchema.safeParse(base).success).toBe(true)
  })

  it('accepts an external https URL and a mock data URL for the logo', () => {
    expect(navbarConfigInputSchema.safeParse({ ...base, logoUrl: 'https://cdn.example.com/logo.webp' }).success).toBe(true)
    expect(navbarConfigInputSchema.safeParse({ ...base, logoUrl: 'data:image/webp;base64,AAAA' }).success).toBe(true)
  })

  it('rejects duplicate destinations', () => {
    const result = navbarConfigInputSchema.safeParse({
      ...base,
      links: [...base.links, { href: '/about', label: 'About again' }],
    })
    expect(result.success).toBe(false)
  })

  it('rejects external, hash-only and spaced destinations', () => {
    for (const href of ['https://example.com', '#contact', 'about', '/bad path']) {
      const result = navbarConfigInputSchema.safeParse({ ...base, links: [{ href, label: 'Bad' }] })
      expect(result.success).toBe(false)
    }
  })

  it('requires at least one link and no more than eight', () => {
    expect(navbarConfigInputSchema.safeParse({ ...base, links: [] }).success).toBe(false)
    const nine = Array.from({ length: 9 }, (_, index) => ({ href: `/p${index}`, label: `P${index}` }))
    expect(navbarConfigInputSchema.safeParse({ ...base, links: nine }).success).toBe(false)
  })
})
