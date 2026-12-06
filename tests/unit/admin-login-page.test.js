import { describe, expect, it } from 'vitest'
import { adminLoginPage, superAdminLoginPage } from '@/data/mock/pages/super-admin.js'
import { adminLoginPageSchema, superAdminLoginPageSchema } from '@/data/schemas.js'

describe('staff login page content', () => {
  it('keeps the Admin door phone-first and carries its own side panel', () => {
    const parsed = adminLoginPageSchema.parse(adminLoginPage)
    expect(parsed.form.emailLabel).toBe('Phone number')
    expect(parsed.aside.items).toHaveLength(3)
    expect(parsed.aside.badge).toBe('Staff access only')
    expect(parsed.links.superAdminLabel).toContain('Super-Admin')
    expect(parsed.links.playerLabel).toContain('player')
  })

  it('still parses the Super-Admin page without Admin-only fields', () => {
    const parsed = superAdminLoginPageSchema.parse(superAdminLoginPage)
    expect(parsed.form.emailLabel).toBe('Email address')
    expect(parsed).not.toHaveProperty('aside')
    expect(parsed).not.toHaveProperty('links')
  })

  it('strips Admin-only sections from the Super-Admin parser', () => {
    const parsed = superAdminLoginPageSchema.parse(adminLoginPage)
    expect(parsed.form.emailLabel).toBe('Phone number')
    expect(parsed).not.toHaveProperty('aside')
  })
})
