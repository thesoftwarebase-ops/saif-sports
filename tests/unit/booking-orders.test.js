import { describe, expect, it } from 'vitest'
import { orderIdByBooking } from '@/lib/booking-orders.js'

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
