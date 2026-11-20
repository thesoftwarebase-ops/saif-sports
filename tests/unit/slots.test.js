import { describe, expect, it } from 'vitest'
import { buildSlots } from '@/lib/slots.js'

describe('buildSlots', () => {
  it('splits one hour into two 30-min slots', () => {
    expect(buildSlots({ open: '06:00', close: '07:00', slotLengthMinutes: 30 })).toEqual([
      { start: '06:00', end: '06:30' },
      { start: '06:30', end: '07:00' },
    ])
  })

  it('covers a full day and drops a short tail', () => {
    const full = buildSlots({ open: '06:00', close: '23:00', slotLengthMinutes: 30 })
    expect(full.length).toBe(34)
    expect(full[0]).toEqual({ start: '06:00', end: '06:30' })
    expect(full[full.length - 1]).toEqual({ start: '22:30', end: '23:00' })
    const tail = buildSlots({ open: '06:00', close: '06:45', slotLengthMinutes: 30 })
    expect(tail).toEqual([{ start: '06:00', end: '06:30' }])
  })

  it('rejects bad hours and lengths', () => {
    expect(() => buildSlots({ open: '23:00', close: '06:00', slotLengthMinutes: 30 })).toThrow()
    expect(() => buildSlots({ open: '06:00', close: '07:00', slotLengthMinutes: 10 })).toThrow()
    expect(() => buildSlots({ open: 'bad', close: '07:00', slotLengthMinutes: 30 })).toThrow()
  })
})
