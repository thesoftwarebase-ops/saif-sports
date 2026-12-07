import { describe, expect, it } from 'vitest'
import { registerPage } from '@/data/mock/pages/register.js'
import { registerPageSchema } from '@/data/schemas.js'

describe('player register page content', () => {
  it('carries the shared back-to-home label', () => {
    const parsed = registerPageSchema.parse(registerPage)
    expect(parsed.backHomeLabel).toBe('Back to home')
    expect(parsed.heading).toBe('Create your player account.')
  })

  it('defaults the home label for older saved register documents', () => {
    const parsed = registerPageSchema.parse({ ...registerPage, backHomeLabel: undefined })
    expect(parsed.backHomeLabel).toBe('Back to home')
  })
})
