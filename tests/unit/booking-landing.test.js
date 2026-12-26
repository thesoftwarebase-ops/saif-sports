import { describe, expect, it } from 'vitest'
import { bookingLandingTarget } from '@/lib/booking-landing.js'

describe('bookingLandingTarget', () => {
  it('sends an advance with a remaining balance to Pending', () => {
    expect(
      bookingLandingTarget({
        mode: 'advance',
        totalPaise: 200000,
        advancePaise: 60000,
        orderId: 'order_ABC',
      }),
    ).toBe('/pending')
  })

  it('sends a full payment to the order receipt', () => {
    expect(
      bookingLandingTarget({
        mode: 'full',
        totalPaise: 200000,
        advancePaise: 200000,
        orderId: 'order_ABC',
      }),
    ).toBe('/orders/order_ABC')
  })

  it('treats a 100% advance as settled and opens the receipt', () => {
    expect(
      bookingLandingTarget({
        mode: 'advance',
        totalPaise: 200000,
        advancePaise: 200000,
        orderId: 'order_ABC',
      }),
    ).toBe('/orders/order_ABC')
  })

  it('falls back to the receipt when terms are missing', () => {
    expect(bookingLandingTarget({ orderId: 'order_ABC' })).toBe('/orders/order_ABC')
  })

  it('encodes the order id in the receipt path', () => {
    expect(
      bookingLandingTarget({
        mode: 'full',
        totalPaise: 100,
        advancePaise: 100,
        orderId: 'order/A B',
      }),
    ).toBe('/orders/order%2FA%20B')
  })
})
