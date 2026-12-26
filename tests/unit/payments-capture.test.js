import { beforeEach, describe, expect, it, vi } from 'vitest'

process.env.DATA_PROVIDER = 'mock'

vi.mock('@/lib/quote.js', () => ({ quoteBooking: async () => ({ lines: [] }) }))
vi.mock('@/data/site', () => ({ getSettings: async () => ({ unpaidExpiryMinutes: 30 }) }))

import { applyCapture, normalizeWebhookEvent } from '@/lib/payments.js'
import { bookings } from '@/data/mock/booking/bookings.js'
import { intents } from '@/data/mock/booking/intents.js'
import { payments } from '@/data/mock/booking/payments.js'

function makeIntent(overrides = {}) {
  return {
    orderId: 'order_CAP1',
    userPhone: '+919000000001',
    customerName: 'Capture Test',
    sportSlug: 'cricket-football',
    date: '2099-01-01',
    mode: 'advance',
    lines: [
      {
        courtId: 'ctf-1',
        slotStart: '07:00',
        slotEnd: '07:30',
        pricePaise: 100000,
        advancePaise: 30000,
      },
      {
        courtId: 'ctf-1',
        slotStart: '07:30',
        slotEnd: '08:00',
        pricePaise: 50000,
        advancePaise: 15000,
      },
    ],
    unpaidExpiresAt: '2099-01-01T00:30:00.000Z',
    createdAt: '2099-01-01T00:00:00.000Z',
    ...overrides,
  }
}

beforeEach(() => {
  bookings.length = 0
  intents.length = 0
  payments.length = 0
})

describe('applyCapture amount and currency validation', () => {
  it('refuses a non-INR currency before consuming the intent', async () => {
    intents.push(makeIntent())
    await expect(
      applyCapture({
        orderId: 'order_CAP1',
        outcome: 'captured',
        paymentId: 'pay_C1',
        amountPaise: 45000,
        currency: 'USD',
      }),
    ).rejects.toMatchObject({ code: 'currency-mismatch', status: 409 })
    expect(intents).toHaveLength(1)
    expect(bookings).toHaveLength(0)
    expect(payments).toHaveLength(0)
  })

  it('refuses non-positive or non-integer amounts', async () => {
    intents.push(makeIntent())
    for (const amountPaise of [0, -100, 45000.5, NaN]) {
      await expect(
        applyCapture({
          orderId: 'order_CAP1',
          outcome: 'captured',
          paymentId: 'pay_C1',
          amountPaise,
          currency: 'INR',
        }),
      ).rejects.toMatchObject({ code: 'amount-mismatch', status: 409 })
    }
    expect(intents).toHaveLength(1)
    expect(bookings).toHaveLength(0)
    expect(payments).toHaveLength(0)
  })

  it('matches the advance intent due across every line', async () => {
    intents.push(makeIntent({ mode: 'advance' }))
    // 45000 is the sum of the two advance lines (30000 + 15000).
    await expect(
      applyCapture({
        orderId: 'order_CAP1',
        outcome: 'captured',
        paymentId: 'pay_C1',
        amountPaise: 150000,
        currency: 'INR',
      }),
    ).rejects.toMatchObject({ code: 'amount-mismatch', status: 409 })
    expect(intents).toHaveLength(1)

    const result = await applyCapture({
      orderId: 'order_CAP1',
      outcome: 'captured',
      paymentId: 'pay_C1',
      amountPaise: 45000,
      currency: 'INR',
    })
    expect(result).toMatchObject({ applied: 2, status: 'captured' })
    expect(intents).toHaveLength(0)
    expect(bookings).toHaveLength(2)
    expect(bookings.map((b) => [b.paidPaise, b.status])).toEqual([
      [30000, 'pending'],
      [15000, 'pending'],
    ])
    expect(payments).toHaveLength(2)
    expect(payments.every((p) => p.razorpayPaymentId === 'pay_C1' && p.status === 'captured')).toBe(true)
  })

  it('matches the full intent due (sum of line prices)', async () => {
    intents.push(makeIntent({ mode: 'full' }))
    await expect(
      applyCapture({
        orderId: 'order_CAP1',
        outcome: 'captured',
        paymentId: 'pay_C2',
        amountPaise: 45000,
        currency: 'INR',
      }),
    ).rejects.toMatchObject({ code: 'amount-mismatch', status: 409 })

    const result = await applyCapture({
      orderId: 'order_CAP1',
      outcome: 'captured',
      paymentId: 'pay_C2',
      amountPaise: 150000,
      currency: 'INR',
    })
    expect(result.applied).toBe(2)
    expect(bookings.map((b) => [b.paidPaise, b.status])).toEqual([
      [100000, 'paid'],
      [50000, 'paid'],
    ])
  })

  it('matches open created payments (balance top-ups) against their total', async () => {
    bookings.push({
      id: 'bk-top',
      userPhone: '+919000000001',
      customerName: 'Top Up',
      sportSlug: 'cricket-football',
      date: '2099-01-02',
      courtId: 'ctf-1',
      slotStart: '07:00',
      slotEnd: '07:30',
      status: 'pending',
      amountPaise: 100000,
      advancePaise: 30000,
      paidPaise: 50000,
      paymentMode: 'advance',
      createdAt: '2099-01-01T00:00:00.000Z',
    })
    payments.push(
      {
        id: 'p-top-1',
        bookingId: 'bk-top',
        orderId: 'order_TOP1',
        razorpayPaymentId: '',
        amountPaise: 40000,
        currency: 'INR',
        status: 'created',
        method: 'mock',
        createdAt: '2099-01-02T00:00:00.000Z',
      },
      {
        id: 'p-top-2',
        bookingId: 'bk-top',
        orderId: 'order_TOP1',
        razorpayPaymentId: '',
        amountPaise: 10000,
        currency: 'INR',
        status: 'created',
        method: 'mock',
        createdAt: '2099-01-02T00:00:00.000Z',
      },
    )
    await expect(
      applyCapture({
        orderId: 'order_TOP1',
        outcome: 'captured',
        paymentId: 'pay_TOP1',
        amountPaise: 40000,
        currency: 'INR',
      }),
    ).rejects.toMatchObject({ code: 'amount-mismatch', status: 409 })
    expect(payments.every((p) => p.status === 'created')).toBe(true)

    const result = await applyCapture({
      orderId: 'order_TOP1',
      outcome: 'captured',
      paymentId: 'pay_TOP1',
      amountPaise: 50000,
      currency: 'INR',
    })
    expect(result).toMatchObject({ applied: 2, status: 'captured' })
    expect(payments.every((p) => p.status === 'captured' && p.razorpayPaymentId === 'pay_TOP1')).toBe(true)
    expect(bookings[0].paidPaise).toBe(100000)
    expect(bookings[0].status).toBe('paid')
  })

  it('skips amount expectation when no intent or open payments exist (duplicate noop)', async () => {
    payments.push({
      id: 'p-dup',
      bookingId: 'bk-dup',
      orderId: 'order_DUP',
      razorpayPaymentId: 'pay_DUP',
      amountPaise: 50000,
      currency: 'INR',
      status: 'captured',
      method: 'mock',
      createdAt: '2099-01-01T00:00:00.000Z',
    })
    const result = await applyCapture({
      orderId: 'order_DUP',
      outcome: 'captured',
      paymentId: 'pay_DUP',
      amountPaise: 50000,
      currency: 'INR',
    })
    expect(result).toEqual({ applied: 0, status: 'noop' })
  })

  it('keeps legacy callers without amount/currency working', async () => {
    intents.push(makeIntent({ orderId: 'order_LEGACY' }))
    const result = await applyCapture({
      orderId: 'order_LEGACY',
      outcome: 'captured',
      paymentId: 'pay_LEGACY',
    })
    expect(result.applied).toBe(2)
    expect(payments).toHaveLength(2)
  })
})

describe('webhook normalization currency default', () => {
  it('defaults missing currency to INR and keeps an explicit one', () => {
    const missing = normalizeWebhookEvent({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: { id: 'pay_W1', order_id: 'order_W1', amount: 48000, method: 'card' },
        },
      },
    })
    expect(missing).toMatchObject({
      status: 'captured',
      amountPaise: 48000,
      currency: 'INR',
    })
    const explicit = normalizeWebhookEvent({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: 'pay_W2',
            order_id: 'order_W2',
            amount: 48000,
            currency: 'USD',
            method: 'card',
          },
        },
      },
    })
    expect(explicit.currency).toBe('USD')
  })

  it('keeps a missing amount null so the route can reject it', () => {
    const missing = normalizeWebhookEvent({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: { id: 'pay_W3', order_id: 'order_W3', currency: 'INR' },
        },
      },
    })
    expect(missing.amountPaise).toBeNull()
  })
})
