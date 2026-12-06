import { describe, expect, it } from 'vitest'
import { adminLoginPage, superAdminLoginPage } from '@/data/mock/pages/super-admin.js'
import { superAdminLoginPageSchema } from '@/data/schemas.js'

describe('staff login page content', () => {
  it('keeps the Admin door phone-first', () => {
    const parsed = superAdminLoginPageSchema.parse(adminLoginPage)
    expect(parsed.form.emailLabel).toBe('Phone number')
    expect(parsed.form.emailPlaceholder).toBe('10-digit mobile number')
    expect(parsed.backHomeLabel).toBe('Back to home')
  })

  it('keeps the Super-Admin door email-first', () => {
    const parsed = superAdminLoginPageSchema.parse(superAdminLoginPage)
    expect(parsed.form.emailLabel).toBe('Email address')
    expect(parsed.heading).toBe('Super-admin login.')
    expect(parsed.backHomeLabel).toBe('Back to home')
  })

  it('defaults the home label for older saved staff documents', () => {
    const parsed = superAdminLoginPageSchema.parse({ ...adminLoginPage, backHomeLabel: undefined })
    expect(parsed.backHomeLabel).toBe('Back to home')
  })
})
