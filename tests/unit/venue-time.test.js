import { describe, expect, it } from 'vitest'
import { addDays, isSlotElapsed, venueMinutes, venueToday } from '@/lib/venue-time.js'

/*
 * The venue is in Thanjavur (Asia/Kolkata). Vercel runs UTC, so these
 * assertions deliberately use UTC timestamps that are already the next
 * IST minute/hour/day.
 */
describe('venue clock (Asia/Kolkata)', () => {
  it('keeps 10:00 free at 09:59 IST and marks it elapsed at 10:00 IST', () => {
    const before = new Date('2026-12-05T04:29:00.000Z') // 09:59 IST
    const at = new Date('2026-12-05T04:30:00.000Z') // 10:00 IST
    expect(venueToday(before)).toBe('2026-12-05')
    expect(venueMinutes(before)).toBe(9 * 60 + 59)
    expect(venueMinutes(at)).toBe(10 * 60)
    expect(isSlotElapsed('2026-12-05', '10:00', before)).toBe(false)
    expect(isSlotElapsed('2026-12-05', '10:00', at)).toBe(true)
  })

  it('marks earlier slots past and later same-day slots future', () => {
    const at = new Date('2026-12-05T04:30:00.000Z') // 10:00 IST
    expect(isSlotElapsed('2026-12-05', '09:00', at)).toBe(true)
    expect(isSlotElapsed('2026-12-05', '08:00', at)).toBe(true)
    expect(isSlotElapsed('2026-12-05', '10:30', at)).toBe(false)
    expect(isSlotElapsed('2026-12-06', '09:00', at)).toBe(false)
  })

  it('rolls the venue date at IST midnight, not UTC midnight', () => {
    const afterMidnightIst = new Date('2026-12-05T19:30:00.000Z') // 01:00 IST on 6 Dec
    expect(venueToday(afterMidnightIst)).toBe('2026-12-06')
    expect(venueMinutes(afterMidnightIst)).toBe(60)
  })

  it('adds date-only days without timezone drift', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01')
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29')
  })
})
