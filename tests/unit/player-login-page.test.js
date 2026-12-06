import { describe, expect, it } from 'vitest'
import { loginPage } from '@/data/mock/pages/login.js'
import { loginPageSchema } from '@/data/schemas.js'

describe('player login page content', () => {
  it('carries the shared back-to-home label', () => {
    const parsed = loginPageSchema.parse(loginPage)
    expect(parsed.backHomeLabel).toBe('Back to home')
    expect(parsed.form.phoneLabel).toBe('Phone number')
  })

  it('defaults the home label for older saved login documents', () => {
    const parsed = loginPageSchema.parse({ ...loginPage, backHomeLabel: undefined })
    expect(parsed.backHomeLabel).toBe('Back to home')
  })
})
