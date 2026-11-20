import { describe, expect, it } from 'vitest'
import {
  advanceFor,
  effectiveSlotPrice,
  isPeakSlot,
  priceForSlot,
  quoteForSlots,
  resolveAdvancePercent,
  resolveBasePrice,
  resolveCourtView,
  resolvePeakPrice,
  resolveSlotLengthMinutes,
} from '@/lib/pricing.js'

/**
 * Advance amount in paise: floor(totalPaise * percent / 100).
 * Multi-court totals are the sum of each court's slots first
 * (weighted by slot price per court — STACK §13).
 */
describe('advanceFor', () => {
  it('computes 30% of a single-court total', () => {
    expect(advanceFor(80000, 30)).toBe(24000)
  })

  it('weights multi-court totals by slot price', () => {
    const total = 80000 + 30000 // court A slot + court B slot
    expect(advanceFor(total, 30)).toBe(33000)
  })

  it('floors fractional paise', () => {
    expect(advanceFor(999, 30)).toBe(299)
  })

  it('handles 0% and 100%', () => {
    expect(advanceFor(50000, 0)).toBe(0)
    expect(advanceFor(50000, 100)).toBe(50000)
  })

  it('rejects non-integer paise', () => {
    expect(() => advanceFor(99.99, 30)).toThrow()
  })
})

describe('quoteForSlots (pay-sheet totals, weighted per court)', () => {
  it('sums prices and weights advance per line', () => {
    // Court A: ₹800 at 30%, Court B: ₹300 at 50%.
    expect(
      quoteForSlots([
        { pricePaise: 80000, advancePercent: 30 },
        { pricePaise: 30000, advancePercent: 50 },
      ]),
    ).toEqual({ totalPaise: 110000, advancePaise: 24000 + 15000 })
  })

  it('floors each line before summing', () => {
    expect(quoteForSlots([{ pricePaise: 999, advancePercent: 30 }])).toEqual({
      totalPaise: 999,
      advancePaise: 299,
    })
  })

  it('treats a missing advance as 0', () => {
    expect(quoteForSlots([{ pricePaise: 50000 }])).toEqual({ totalPaise: 50000, advancePaise: 0 })
  })

  it('rejects bad lines', () => {
    expect(() => quoteForSlots([{ pricePaise: -1, advancePercent: 30 }])).toThrow()
    expect(() => quoteForSlots('nope')).toThrow()
  })
})

describe('catalog resolution (court → sport → settings)', () => {
  const settings = { defaultAdvancePercent: 30, defaultSlotLengthMinutes: 30 }

  it('prefers the court advance, then sport, then default', () => {
    expect(resolveAdvancePercent({ court: { advancePercent: 50 }, sport: { advancePercent: 20 }, settings })).toBe(50)
    expect(resolveAdvancePercent({ court: { advancePercent: null }, sport: { advancePercent: 20 }, settings })).toBe(20)
    expect(resolveAdvancePercent({ court: {}, sport: {}, settings })).toBe(30)
  })

  it('empty courts inherit base price and advance from the sport', () => {
    const sport = { basePricePaise: 30000, advancePercent: 30 }
    const court = { basePricePaise: null, advancePercent: null }
    expect(resolveBasePrice({ court, sport })).toBe(30000)
    expect(resolveAdvancePercent({ court, sport, settings })).toBe(30)
    expect(priceForSlot({ slotPrice: null, slotStart: '10:00', court, sport: { ...sport, peakStart: null, peakEnd: null, peakPricePaise: null } })).toBe(30000)
  })

  it('resolveCourtView flags inherited values for the UI', () => {
    const sport = { basePricePaise: 30000, advancePercent: 30, slotLengthMinutes: 30 }
    const settingsDefault = { advancePercent: 30, slotLengthMinutes: 30 }
    const empty = resolveCourtView({ court: { basePricePaise: null, advancePercent: null, slotLengthMinutes: null }, sport, settings: settingsDefault })
    expect(empty).toMatchObject({ price: 30000, advance: 30, slotLength: 30, inheritsPrice: true, inheritsAdvance: true, inheritsSlot: true })
    const owned = resolveCourtView({ court: { basePricePaise: 90000, advancePercent: 40, slotLengthMinutes: 60 }, sport, settings: settingsDefault })
    expect(owned).toMatchObject({ price: 90000, advance: 40, slotLength: 60, inheritsPrice: false, inheritsAdvance: false, inheritsSlot: false })
  })

  it('prefers the court slot length, then sport, then default', () => {
    expect(
      resolveSlotLengthMinutes({ court: { slotLengthMinutes: 60 }, sport: { slotLengthMinutes: 30 }, settings }),
    ).toBe(60)
    expect(
      resolveSlotLengthMinutes({ court: { slotLengthMinutes: null }, sport: { slotLengthMinutes: 30 }, settings }),
    ).toBe(30)
    expect(resolveSlotLengthMinutes({ court: {}, sport: {}, settings })).toBe(30)
  })

  it('takes the per-slot override, else the court base price', () => {
    expect(effectiveSlotPrice({ slotPrice: { pricePaise: 100000 }, court: { basePricePaise: 80000 } })).toBe(100000)
    expect(effectiveSlotPrice({ slotPrice: null, court: { basePricePaise: 80000 } })).toBe(80000)
  })
})

describe('peak pricing (court override → sport standard → none)', () => {
  const sport = { peakStart: '18:00', peakEnd: '22:00', peakPricePaise: 120000 }

  it('resolves the court peak price over the sport standard', () => {
    expect(resolvePeakPrice({ court: { peakPricePaise: 150000 }, sport })).toEqual({
      window: { start: '18:00', end: '22:00' },
      pricePaise: 150000,
    })
    expect(resolvePeakPrice({ court: { peakPricePaise: null }, sport })).toEqual({
      window: { start: '18:00', end: '22:00' },
      pricePaise: 120000,
    })
  })

  it('returns no peak when the sport has no window or price', () => {
    expect(resolvePeakPrice({ court: {}, sport: { peakStart: null, peakEnd: null, peakPricePaise: null } })).toEqual({
      window: null,
      pricePaise: null,
    })
  })

  it('matches the peak window start-inclusive, end-exclusive', () => {
    const window = { start: '18:00', end: '22:00' }
    expect(isPeakSlot({ slotStart: '17:30', window })).toBe(false)
    expect(isPeakSlot({ slotStart: '18:00', window })).toBe(true)
    expect(isPeakSlot({ slotStart: '21:30', window })).toBe(true)
    expect(isPeakSlot({ slotStart: '22:00', window })).toBe(false)
    expect(isPeakSlot({ slotStart: '18:00', window: null })).toBe(false)
  })

  it('prices override → peak → court base', () => {
    const court = { basePricePaise: 80000, peakPricePaise: null }
    expect(priceForSlot({ slotPrice: { pricePaise: 100000 }, slotStart: '19:00', court, sport })).toBe(100000)
    expect(priceForSlot({ slotPrice: null, slotStart: '19:00', court, sport })).toBe(120000)
    expect(priceForSlot({ slotPrice: null, slotStart: '10:00', court, sport })).toBe(80000)
  })
})
