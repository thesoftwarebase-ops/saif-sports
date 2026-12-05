import { beforeEach, describe, expect, it, vi } from 'vitest'

process.env.DATA_PROVIDER = 'mock'

vi.mock('@/lib/quote.js', () => ({ quoteBooking: async () => ({ lines: [] }) }))
vi.mock('@/data/site', () => ({ getSettings: async () => ({ unpaidExpiryMinutes: 30 }) }))

import { abandonBookingOrder, applyCapture, normalizeWebhookEvent } from '@/lib/payments.js'
import { bookings } from '@/data/mock/booking/bookings.js'
import { intents } from '@/data/mock/booking/intents.js'
import { payments } from '@/data/mock/booking/payments.js'

const INTENT = {
  orderId: 'order_AB1',
  userPhone: '+919000000001',
  customerName: 'Abandon Test',
  sportSlug: 'cricket-football',
  date: '2099-01-01',
  mode: 'advance',
  lines: [
    {
      courtId: 'ctf-1',
      slotStart: '07:00',
      slotEnd: '08:00',
      pricePaise: 100000,
      advancePaise: 20000,
    },
  ],
  unpaidExpiresAt: '2099-01-01T00:30:00.000Z',
  createdAt: '2099-01-01T00:00:00.000Z',
}

beforeEach(() => {
  intents.length = 0
  bookings.length = 0
  payments.length = 0
})

describe('abandoned checkout intents', () => {
  it('marks the intent abandoned without writing bookings', async () => {
    intents.push({ ...INTENT })
    const result = await abandonBookingOrder({ orderId: 'order_AB1', reason: 'checkout-dismissed' })
    expect(result).toMatchObject({ ok: true, kind: 'intent' })
    expect(intents[0].abandonedAt).toBeTruthy()
    expect(intents[0].abandonedReason).toBe('checkout-dismissed')
    expect(bookings).toHaveLength(0)
  })

  it('refuses a late captured payment after the checkout was cancelled', async () => {
    intents.push({ ...INTENT })
    await abandonBookingOrder({ orderId: 'order_AB1', reason: 'checkout-dismissed' })
    await expect(
      applyCapture({ orderId: 'order_AB1', outcome: 'captured', paymentId: 'pay_LATE1' }),
    ).rejects.toMatchObject({ code: 'cancelled' })
    expect(bookings).toHaveLength(0)
    expect(payments).toHaveLength(0)
  })

  it('still captures a live intent', async () => {
    intents.push({ ...INTENT })
    const result = await applyCapture({ orderId: 'order_AB1', outcome: 'captured', paymentId: 'pay_LIVE1' })
    expect(result.applied).toBe(1)
    expect(bookings).toHaveLength(1)
    expect(payments).toHaveLength(1)
    expect(payments[0].razorpayPaymentId).toBe('pay_LIVE1')
  })

  it('flags a captured payment with no intent and no recorded row as orphan', async () => {
    await expect(
      applyCapture({ orderId: 'order_MISSING', outcome: 'captured', paymentId: 'pay_ORPHAN1' }),
    ).rejects.toMatchObject({ code: 'orphan' })
    expect(bookings).toHaveLength(0)
  })
})

describe('webhook normalization', () => {
  it('keeps payment.captured as the money event', () => {
    const norm = normalizeWebhookEvent({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: { id: 'pay_W1', order_id: 'order_W1', amount: 48000, method: 'card' },
        },
      },
    })
    expect(norm).toMatchObject({
      status: 'captured',
      orderId: 'order_W1',
      paymentId: 'pay_W1',
      method: 'card',
    })
  })

  it('does not treat order.paid as a payment capture', () => {
    const norm = normalizeWebhookEvent({
      event: 'order.paid',
      payload: { order: { entity: { id: 'order_W2', status: 'paid', amount: 48000 } } },
    })
    expect(norm.status).toBe('unknown')
  })
})
