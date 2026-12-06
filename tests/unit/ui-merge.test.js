import { describe, expect, it } from 'vitest'
import { mergeUi } from '@/data/site.js'
import { uiSchema } from '@/data/schemas.js'
import { ui } from '@/data/mock/ui.js'

describe('mergeUi', () => {
  it('fills keys missing from a stale Atlas doc with mock words', () => {
    const stale = JSON.parse(JSON.stringify({ ui }))
    delete stale.ui.staff.sportsCurrentLabel
    delete stale.ui.staff.sportsNameHint
    expect(() => uiSchema.parse(stale.ui)).toThrow()
    const merged = mergeUi(ui, stale.ui)
    expect(() => uiSchema.parse(merged)).not.toThrow()
    expect(merged.staff.sportsCurrentLabel).toBe(ui.staff.sportsCurrentLabel)
  })

  it('prefers Atlas words over mock words', () => {
    const custom = JSON.parse(JSON.stringify({ ui }))
    custom.ui.staff.sportsCurrentLabel = 'Now'
    expect(mergeUi(ui, custom.ui).staff.sportsCurrentLabel).toBe('Now')
  })

  it('keeps arrays from Atlas wholesale', () => {
    const custom = JSON.parse(JSON.stringify({ ui }))
    custom.ui.tabs = custom.ui.tabs.slice(0, 1)
    expect(mergeUi(ui, custom.ui).tabs).toHaveLength(1)
  })

  it('fills the new Admin profile copy into a stale Atlas doc', () => {
    const stale = JSON.parse(JSON.stringify({ ui }))
    delete stale.ui.staff.adminProfile
    expect(() => uiSchema.parse(stale.ui)).toThrow()
    const merged = mergeUi(ui, stale.ui)
    expect(() => uiSchema.parse(merged)).not.toThrow()
    expect(merged.staff.adminProfile.heading).toBe('Your profile')
    expect(merged.staffTabs.some((tab) => tab.href === '/admin/profile' && tab.adminOnly === true)).toBe(true)
  })
})
