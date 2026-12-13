import { describe, expect, it } from 'vitest'
import { slotDisplayState } from '@/lib/slot-state.js'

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
