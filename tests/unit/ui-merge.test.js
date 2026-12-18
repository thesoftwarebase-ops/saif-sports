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

  it('fills the new Money picker copy into a stale Atlas doc', () => {
    const stale = JSON.parse(JSON.stringify({ ui }))
    delete stale.ui.money.monthPickerHeading
    delete stale.ui.money.earlierYearsLabel
    expect(() => uiSchema.parse(stale.ui)).toThrow()
    const merged = mergeUi(ui, stale.ui)
    expect(() => uiSchema.parse(merged)).not.toThrow()
    expect(merged.money.monthPickerHeading).toBe('Pick a month')
    expect(merged.money.earlierYearsLabel).toBe('Earlier years')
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

  it('keeps the player chip label honest when Atlas only overrides part of it', () => {
    // The live UI doc stores a partial stubs.pending block; the merged copy
    // must still carry the chip label that says what the chip counts.
    const partial = JSON.parse(JSON.stringify({ ui }))
    partial.ui.stubs.pending = { historyTitle: 'History' }
    const merged = mergeUi(ui, partial.ui)
    expect(merged.stubs.pending.paidChipLabel).toBe('Upcoming')
    expect(merged.stubs.pending.emptyPaidLabel).toBe('No upcoming paid bookings.')
  })
})
