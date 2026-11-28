import { describe, expect, it } from 'vitest'
import { buildExtraChargeRows, extraChargeStatus } from '@/lib/extra-charges.js'

const base = {
  id: 'xc-1',
  paymentId: 'pay-xc-1',
  bookingId: 'bk-1',
  orderId: 'manual-1',
  label: 'Borrowed Bat',
  amountPaise: 20000,
  recordedBy: 'owner@saif',
  createdAt: '2026-11-29T10:00:00.000Z',
}

describe('counter extra-charge rows', () => {
  it('leaves a pending extra without a payment row', () => {
    const { charge, payment } = buildExtraChargeRows({ ...base, paymentMode: 'pending' })
    expect(charge).toEqual({
      id: 'xc-1',
      bookingId: 'bk-1',
      orderId: 'manual-1',
      label: 'Borrowed Bat',
      amountPaise: 20000,
      recordedBy: 'owner@saif',
      paymentMode: 'pending',
      status: 'pending',
      createdAt: '2026-11-29T10:00:00.000Z',
    })
    expect(payment).toBeNull()
    expect(extraChargeStatus('pending')).toBe('pending')
  })

  it('writes a captured chargeId payment for cash, with no second order id', () => {
    const { charge, payment } = buildExtraChargeRows({ ...base, paymentMode: 'cash' })
    expect(charge.status).toBe('paid')
    expect(charge.paymentMode).toBe('cash')
    expect(payment).toMatchObject({
      id: 'pay-xc-1',
      bookingId: 'bk-1',
      chargeId: 'xc-1',
      amountPaise: 20000,
      currency: 'INR',
      status: 'captured',
      method: 'cash',
      createdAt: '2026-11-29T10:00:00.000Z',
    })
    expect(payment.orderId).toBeUndefined()
    expect(payment.razorpayPaymentId).toMatch(/^cash_MOCK/)
  })

  it('labels a GPay charge as online, exactly like the staff form', () => {
    const { charge, payment } = buildExtraChargeRows({ ...base, paymentMode: 'online' })
    expect(charge.status).toBe('paid')
    expect(charge.paymentMode).toBe('online')
    expect(payment.method).toBe('online')
    expect(payment.razorpayPaymentId).toMatch(/^manual_MOCK/)
    expect(extraChargeStatus('online')).toBe('paid')
  })
})
