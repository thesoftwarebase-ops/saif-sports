import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
  valid: true,
  applied: 1,
  terms: { mode: 'full', totalPaise: 100000, advancePaise: 100000 },
  balanceTopUp: false,
  payment: { id: 'pay_CB1', orderId: 'order_CB1', amountPaise: 100000, currency: 'INR', status: 'captured' },
  paymentError: null,
  captureError: null,
  capturePaymentError: null,
  capturedPayments: [],
  calls: [],
  audits: [],
}))

vi.mock('next/server', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, after: () => {} }
})

vi.mock('@/lib/integrations.js', () => ({
  getIntegrationConfig: async () => ({
    payments: { provider: 'razorpay', keyId: 'rzp_test_cb', keySecret: 'secret' },
  }),
}))
vi.mock('@/lib/payments.js', () => ({
  verifyCheckoutSignature: () => state.valid,
  orderBookingTerms: async () => state.terms,
  orderIsBalanceTopUp: async () => state.balanceTopUp,
  getRazorpayPayment: async () => {
    if (state.paymentError) throw state.paymentError
    return state.payment
  },
  captureRazorpayPayment: async (input) => {
    if (state.capturePaymentError) throw state.capturePaymentError
    state.capturedPayments.push(input)
    return { status: 'captured' }
  },
  applyCapture: async (input) => {
    state.calls.push(input)
    if (state.captureError) throw state.captureError
    return { applied: state.applied, status: 'captured' }
  },
}))
vi.mock('@/lib/audit.js', () => ({
  logAudit: async (entry) => {
    state.audits.push(entry)
  },
}))

function request() {
  const form = new FormData()
  form.set('razorpay_order_id', 'order_CB1')
  form.set('razorpay_payment_id', 'pay_CB1')
  form.set('razorpay_signature', 'sig_CB1')
  return new Request('http://test/api/payments/callback', { method: 'POST', body: form })
}

beforeEach(() => {
  state.valid = true
  state.applied = 1
  state.terms = { mode: 'full', totalPaise: 100000, advancePaise: 100000 }
  state.balanceTopUp = false
  state.payment = { id: 'pay_CB1', orderId: 'order_CB1', amountPaise: 100000, currency: 'INR', status: 'captured' }
  state.paymentError = null
  state.captureError = null
  state.capturePaymentError = null
  state.capturedPayments.length = 0
  state.calls.length = 0
  state.audits.length = 0
})

describe('POST /api/payments/callback', () => {
  it('verifies, applies and redirects to the receipt for a full payment', async () => {
    const { POST } = await import('@/app/api/payments/callback/route')
    const res = await POST(request())
    expect(res.status).toBe(303)
    expect(res.headers.get('location')).toBe('http://test/orders/order_CB1')
    expect(state.calls).toEqual([
      {
        orderId: 'order_CB1',
        outcome: 'captured',
        paymentId: 'pay_CB1',
        amountPaise: 100000,
        currency: 'INR',
      },
    ])
  })

  it('sends an advance with a balance to Pending', async () => {
    state.terms = { mode: 'advance', totalPaise: 100000, advancePaise: 30000 }
    state.payment = { ...state.payment, amountPaise: 30000 }
    const { POST } = await import('@/app/api/payments/callback/route')
    const res = await POST(request())
    expect(res.status).toBe(303)
    expect(res.headers.get('location')).toBe('http://test/pending')
    expect(state.calls[0]).toMatchObject({ amountPaise: 30000, currency: 'INR' })
  })

  it('sends a balance top-up with no sale row back to Pending', async () => {
    state.terms = null
    state.balanceTopUp = true
    state.payment = { ...state.payment, amountPaise: 40000 }
    const { POST } = await import('@/app/api/payments/callback/route')
    const res = await POST(request())
    expect(res.status).toBe(303)
    expect(res.headers.get('location')).toBe('http://test/pending')
  })

  it('rejects a bad signature before asking the gateway', async () => {
    state.valid = false
    const { POST } = await import('@/app/api/payments/callback/route')
    const res = await POST(request())
    expect(res.status).toBe(403)
    expect(state.calls).toHaveLength(0)
  })

  it('redirects to Pending when the gateway cannot be reached', async () => {
    state.paymentError = Object.assign(new Error('provider-unreachable'), {
      code: 'provider-unreachable',
      status: 502,
    })
    const { POST } = await import('@/app/api/payments/callback/route')
    const res = await POST(request())
    expect(res.status).toBe(303)
    expect(res.headers.get('location')).toBe('http://test/pending')
    expect(state.calls).toHaveLength(0)
  })

  it('captures an authorized payment before applying the booking', async () => {
    state.payment = { ...state.payment, status: 'authorized' }
    state.terms = { mode: 'advance', totalPaise: 100000, advancePaise: 30000 }
    const { POST } = await import('@/app/api/payments/callback/route')
    const res = await POST(request())
    expect(res.status).toBe(303)
    expect(res.headers.get('location')).toBe('http://test/pending')
    expect(state.capturedPayments).toEqual([
      {
        paymentId: 'pay_CB1',
        amountPaise: 100000,
        currency: 'INR',
        keyId: 'rzp_test_cb',
        keySecret: 'secret',
      },
    ])
    expect(state.calls).toHaveLength(1)
  })

  it('refuses a payment for another order or a non-captured status', async () => {
    const { POST } = await import('@/app/api/payments/callback/route')
    state.payment = { ...state.payment, orderId: 'order_OTHER' }
    let res = await POST(request())
    expect(res.status).toBe(303)
    expect(res.headers.get('location')).toBe('http://test/pending')
    state.payment = { ...state.payment, orderId: 'order_CB1', status: 'failed' }
    res = await POST(request())
    expect(res.status).toBe(303)
    expect(res.headers.get('location')).toBe('http://test/pending')
    expect(state.calls).toHaveLength(0)
  })

  it('audits a coded capture refusal and sends the player to Pending', async () => {
    state.captureError = Object.assign(new Error('amount-mismatch'), { code: 'amount-mismatch', status: 409 })
    const { POST } = await import('@/app/api/payments/callback/route')
    const res = await POST(request())
    expect(res.status).toBe(303)
    expect(res.headers.get('location')).toBe('http://test/pending')
    expect(state.audits[0]).toMatchObject({
      action: 'payment.needs-refund',
      target: 'order_CB1',
      meta: { code: 'amount-mismatch', paymentId: 'pay_CB1' },
    })
  })
})
