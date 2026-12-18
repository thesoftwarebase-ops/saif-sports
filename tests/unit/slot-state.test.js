import { describe, expect, it } from 'vitest'
import { slotDisplayState, slotElapsed } from '@/lib/slot-state.js'

describe('staff slot state', () => {
  it('reports a free block when nothing applies', () => {
    expect(slotDisplayState({})).toBe('free')
    expect(slotDisplayState()).toBe('free')
    expect(slotDisplayState({ closed: false, taken: false, held: false, elapsed: false })).toBe('free')
  })

  it('reports each single state', () => {
    expect(slotDisplayState({ closed: true })).toBe('closed')
    expect(slotDisplayState({ taken: true })).toBe('booked')
    expect(slotDisplayState({ held: true })).toBe('held')
    expect(slotDisplayState({ elapsed: true })).toBe('passed')
  })

  it('puts the state that changes staff work first', () => {
    // A shut block over a sold one stays closed: the refund is the job.
    expect(slotDisplayState({ closed: true, taken: true, held: true, elapsed: true })).toBe('closed')
    // A sold slot on a past day still reads booked, not passed.
    expect(slotDisplayState({ taken: true, elapsed: true })).toBe('booked')
    // A payment in flight outranks the clock.
    expect(slotDisplayState({ held: true, elapsed: true })).toBe('held')
    expect(slotDisplayState({ taken: true, held: true })).toBe('booked')
  })
})

describe('staff slot elapsed', () => {
  // 09:30 IST on 18 Dec 2026.
  const NOW = new Date('2026-12-18T04:00:00.000Z')

  it('treats every block of an earlier date as elapsed, whatever the clock says', () => {
    expect(slotElapsed({ date: '2026-12-15', start: '22:00', now: NOW })).toBe(true)
    expect(slotElapsed({ date: '2026-12-17', start: '06:00', now: NOW })).toBe(true)
  })

  it("uses the venue clock for today's blocks only", () => {
    expect(slotElapsed({ date: '2026-12-18', start: '09:00', now: NOW })).toBe(true)
    expect(slotElapsed({ date: '2026-12-18', start: '09:30', now: NOW })).toBe(true)
    expect(slotElapsed({ date: '2026-12-18', start: '10:00', now: NOW })).toBe(false)
    expect(slotElapsed({ date: '2026-12-19', start: '00:00', now: NOW })).toBe(false)
  })

  it('honours a slot the API already marked past', () => {
    expect(slotElapsed({ date: '2026-12-18', start: '22:00', status: 'past', now: NOW })).toBe(true)
  })

  it('lets a booked or held past-day block outrank elapsed on the tile', () => {
    const elapsed = slotElapsed({ date: '2026-12-15', start: '07:00', status: 'free', now: NOW })
    expect(elapsed).toBe(true)
    expect(slotDisplayState({ taken: true, elapsed })).toBe('booked')
    expect(slotDisplayState({ elapsed })).toBe('passed')
  })
})
