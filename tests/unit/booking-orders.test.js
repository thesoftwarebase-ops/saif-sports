import { describe, expect, it } from 'vitest'
import { orderIdByBooking, payableTargets } from '@/lib/booking-orders.js'

describe('booking order lookup', () => {
  it('maps every booking to its single order id', () => {
    const map = orderIdByBooking(['b1', 'b2', 'b3', 'b4'], [
      { bookingId: 'b1', orderId: 'order-9' },
      { bookingId: 'b2', orderId: 'order-9' },
      { bookingId: 'b3', orderId: 'order-9' },
      { bookingId: 'b4', orderId: 'order-9' },
    ])
    expect([...map.values()]).toEqual(['order-9', 'order-9', 'order-9', 'order-9'])
  })

  it('leaves bookings with no payments orderless', () => {
    const map = orderIdByBooking(['b1', 'b2'], [{ bookingId: 'b1', orderId: 'order-1' }])
    expect(map.get('b1')).toBe('order-1')
    expect(map.get('b2')).toBeNull()
  })

  it('ignores stray and empty rows', () => {
    const map = orderIdByBooking(['b1'], [null, {}, { bookingId: 'zzz', orderId: 'order-x' }, { bookingId: 'b1' }])
    expect(map.get('b1')).toBeNull()
  })
})

describe('payable targets', () => {
  const paid = { id: 'b1', status: 'paid' }
  const pending = { id: 'b2', status: 'pending' }
  const cancelled = { id: 'b3', status: 'cancelled' }
  const refunded = { id: 'b4', status: 'refund-done' }

  it('skips closed slots when paying a whole order', () => {
    const out = payableTargets([paid, cancelled, refunded, pending], { wholeOrder: true })
    expect(out.error).toBeNull()
    expect(out.targets).toEqual([paid, pending])
  })

  it('refuses a whole order with nothing live left', () => {
    expect(payableTargets([cancelled, refunded], { wholeOrder: true })).toEqual({ targets: [], error: 'invalid' })
  })

  it('refuses a single tap on a closed slot', () => {
    expect(payableTargets([cancelled])).toEqual({ targets: [], error: 'invalid' })
    expect(payableTargets([refunded])).toEqual({ targets: [], error: 'invalid' })
  })

  it('allows a single tap on a live slot', () => {
    expect(payableTargets([paid])).toEqual({ targets: [paid], error: null })
    expect(payableTargets([pending])).toEqual({ targets: [pending], error: null })
  })
})
