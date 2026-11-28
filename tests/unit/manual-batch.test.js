import { describe, expect, it } from 'vitest'
import { buildManualDocs, cartFingerprint, createSlotLocks, findClash, isDup, slotKey } from '@/lib/manual-batch.js'

const lines = [
  { courtId: 'c1', slotStart: '07:00', slotEnd: '08:00', pricePaise: 90000, advancePercent: 20 },
  { courtId: 'c1', slotStart: '08:00', slotEnd: '09:00', pricePaise: 90000, advancePercent: 20 },
  { courtId: 'c2', slotStart: '07:00', slotEnd: '08:00', pricePaise: 50000, advancePercent: 30 },
  { courtId: 'c2', slotStart: '08:00', slotEnd: '09:00', pricePaise: 50000, advancePercent: 30 },
]

const advanceFor = (price, percent) => Math.round((price * percent) / 100)

describe('manual batch', () => {
  it('builds one shared order id for every slot of the cart', () => {
    const { bookings, payments } = buildManualDocs({
      orderId: 'manual-abc123',
      stamp: 'abc',
      nowIso: '2026-11-27T10:00:00.000Z',
      phone: '+919000000001',
      name: 'Ashfaq Khan',
      sport: 'cricket-football',
      date: '2026-11-28',
      method: 'cash',
      lines,
      advanceFor,
    })
    expect(bookings).toHaveLength(4)
    expect(payments).toHaveLength(4)
    // One cart, one order: every doc carries the same order id.
    for (const p of payments) expect(p.orderId).toBe('manual-abc123')
    // Every payment settles its own booking, pairs line up one to one.
    for (const b of bookings) {
      const pay = payments.find((p) => p.bookingId === b.id)
      expect(pay).toBeDefined()
      expect(pay.amountPaise).toBe(b.amountPaise)
    }
    // Full payment only: paid equals price on every booking.
    for (const b of bookings) {
      expect(b.status).toBe('paid')
      expect(b.paidPaise).toBe(b.amountPaise)
      expect(b.paymentMode).toBe('full')
      expect(b.orderId).toBe('manual-abc123')
    }
  })

  it('spots a taken slot before anything is written', () => {
    const existing = [{ courtId: 'c2', date: '2026-11-28', slotStart: '07:00', status: 'paid' }]
    expect(findClash(existing, '2026-11-28', lines)).toMatchObject({ courtId: 'c2', slotStart: '07:00' })
    expect(findClash([], '2026-11-28', lines)).toBeNull()
  })

  it('ignores closed bookings when checking clashes', () => {
    const history = [
      { courtId: 'c1', date: '2026-11-28', slotStart: '07:00', status: 'cancelled' },
      { courtId: 'c2', date: '2026-11-28', slotStart: '07:00', status: 'refund-done' },
    ]
    expect(findClash(history, '2026-11-28', lines)).toBeNull()
  })

  it('serializes overlapping confirms so a double-tap mints one order', () => {
    const locks = createSlotLocks()
    const date = '2026-11-28'
    const first = lines.map((l) => slotKey(date, l.courtId, l.slotStart))
    const overlap = [slotKey(date, 'c1', '07:00')]
    expect(locks.claim(first)).toBe(true)
    // Same cart tap twice, or a retry racing the first write: refused.
    expect(locks.claim(first)).toBe(false)
    expect(locks.claim(overlap)).toBe(false)
    // Unrelated slots still sell while the first cart writes.
    expect(locks.claim([slotKey(date, 'c9', '07:00')])).toBe(true)
    locks.release(first)
    // Once the first cart finishes, the slots are free to check again.
    expect(locks.claim(overlap)).toBe(true)
  })

  it('recognizes duplicate-key errors as taken', () => {
    expect(isDup({ code: 11000 })).toBe(true)
    expect(isDup({ message: 'E11000 duplicate key error' })).toBe(true)
    expect(isDup({ code: 'taken' })).toBe(false)
    expect(isDup(null)).toBe(false)
  })

  it('fingerprints the cart, not the order of the picks', () => {
    const base = {
      sport: 'cricket-football',
      date: '2099-12-01',
      phone: '+919000000001',
      name: 'Ashfaq Khan',
      method: 'cash',
      slots: [
        { courtId: 'c1', slotStart: '07:00' },
        { courtId: 'c2', slotStart: '08:00' },
      ],
    }
    const reordered = { ...base, slots: [...base.slots].reverse() }
    expect(cartFingerprint(base)).toBe(cartFingerprint(reordered))
    // Any real change to the cart changes the fingerprint.
    expect(cartFingerprint({ ...base, slots: [{ courtId: 'c1', slotStart: '07:00' }] })).not.toBe(cartFingerprint(base))
    expect(cartFingerprint({ ...base, date: '2099-12-02' })).not.toBe(cartFingerprint(base))
    expect(cartFingerprint({ ...base, method: 'gpay' })).not.toBe(cartFingerprint(base))
    expect(cartFingerprint({ ...base, name: 'Ravi' })).not.toBe(cartFingerprint(base))
    expect(cartFingerprint({ ...base, phone: '+919000000002' })).not.toBe(cartFingerprint(base))

    // Extras are part of the cart: their order does not matter, but any
    // change to label, amount or settlement mode is a different sale.
    const withExtras = {
      ...base,
      extras: [
        { label: 'Bat', amountPaise: 20000, paymentMode: 'online' },
        { label: 'Balls', amountPaise: 5000, paymentMode: 'pending' },
      ],
    }
    expect(cartFingerprint(withExtras)).not.toBe(cartFingerprint(base))
    expect(cartFingerprint({ ...withExtras, extras: [...withExtras.extras].reverse() })).toBe(cartFingerprint(withExtras))
    expect(
      cartFingerprint({ ...withExtras, extras: [{ ...withExtras.extras[0], amountPaise: 25000 }, withExtras.extras[1]] }),
    ).not.toBe(cartFingerprint(withExtras))
    expect(
      cartFingerprint({ ...withExtras, extras: [{ ...withExtras.extras[0], paymentMode: 'pending' }, withExtras.extras[1]] }),
    ).not.toBe(cartFingerprint(withExtras))
  })
})
