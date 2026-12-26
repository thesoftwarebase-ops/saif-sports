import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
  provider: 'razorpay',
  ownerPhone: '+919000000001',
  result: { applied: 1, status: 'captured' },
  captureError: null,
  payment: { id: 'pay_CHECKOUT1', orderId: 'order_CHECKOUT1', amountPaise: 100000, currency: 'INR', status: 'captured' },
  paymentError: null,
  captures: [],
  audits: [],
}))

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name) => (name === 'saif_access' ? { value: 'sess' } : undefined),
  }),
}))

vi.mock('next/server', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, after: () => {} }
})

vi.mock('@/lib/auth.js', () => ({
  sessionUser: async () => ({ user: { phone: '+919000000001' }, role: 'player' }),
}))

vi.mock('@/lib/csrf.js', () => ({ verifyCsrf: () => true }))
vi.mock('@/lib/audit.js', () => ({
  logAudit: async (entry) => {
    state.audits.push(entry)
  },
}))

vi.mock('@/lib/integrations.js', () => ({
  getIntegrationConfig: async () => ({
    payments: {
      provider: state.provider,
      keyId: 'rzp_test_public',
      keySecret: 'key_secret',
      webhookSecret: 'hook_secret',
    },
  }),
}))

vi.mock('@/lib/payments.js', () => ({
  verifyCheckoutSignature: ({ orderId, paymentId, signature, secret }) =>
    secret === 'key_secret' &&
    orderId === 'order_CHECKOUT1' &&
    paymentId === 'pay_CHECKOUT1' &&
    signature === 'good-signature',
  orderOwnerPhone: async () => state.ownerPhone,
  getRazorpayPayment: async () => {
    if (state.paymentError) throw state.paymentError
    return state.payment
  },
  applyCapture: async (input) => {
    state.captures.push(input)
    if (state.captureError) throw state.captureError
    return state.result
  },
}))

const BODY = {
  razorpay_order_id: 'order_CHECKOUT1',
  razorpay_payment_id: 'pay_CHECKOUT1',
  razorpay_signature: 'good-signature',
}

function request(body = BODY) {
  return new Request('http://test/api/payments/verify', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
}

beforeEach(() => {
  state.provider = 'razorpay'
  state.ownerPhone = '+919000000001'
  state.result = { applied: 1, status: 'captured' }
  state.captureError = null
  state.payment = { id: 'pay_CHECKOUT1', orderId: 'order_CHECKOUT1', amountPaise: 100000, currency: 'INR', status: 'captured' }
  state.paymentError = null
  state.captures.length = 0
  state.audits.length = 0
})

describe('POST /api/payments/verify', () => {
  it('verifies a signed checkout and applies the captured amount', async () => {
    const { POST } = await import('@/app/api/payments/verify/route')
    const res = await POST(request())
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true, applied: 1, status: 'captured' })
    expect(state.captures).toEqual([
      {
        orderId: 'order_CHECKOUT1',
        outcome: 'captured',
        paymentId: 'pay_CHECKOUT1',
        amountPaise: 100000,
        currency: 'INR',
      },
    ])
    expect(state.audits[0]).toMatchObject({ action: 'payment.captured', target: 'order_CHECKOUT1' })
  })

  it('is idempotent when the webhook already applied the order', async () => {
    state.result = { applied: 0, status: 'noop' }
    const { POST } = await import('@/app/api/payments/verify/route')
    const res = await POST(request())
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true, applied: 0, status: 'noop' })
  })

  it('rejects a bad signature before touching ownership or the gateway', async () => {
    const { POST } = await import('@/app/api/payments/verify/route')
    const res = await POST(request({ ...BODY, razorpay_signature: 'bad' }))
    expect(res.status).toBe(403)
    expect((await res.json()).code).toBe('bad-signature')
    expect(state.captures).toHaveLength(0)
  })

  it('rejects an order owned by another player', async () => {
    state.ownerPhone = '+919999999999'
    const { POST } = await import('@/app/api/payments/verify/route')
    const res = await POST(request())
    expect(res.status).toBe(404)
    expect((await res.json()).code).toBe('no-booking')
    expect(state.captures).toHaveLength(0)
  })

  it('refuses a payment whose gateway order does not match', async () => {
    state.payment = { ...state.payment, orderId: 'order_OTHER' }
    const { POST } = await import('@/app/api/payments/verify/route')
    const res = await POST(request())
    expect(res.status).toBe(409)
    expect((await res.json()).code).toBe('order-mismatch')
    expect(state.captures).toHaveLength(0)
  })

  it('refuses authorized and other non-captured gateway payments', async () => {
    const { POST } = await import('@/app/api/payments/verify/route')
    state.payment = { ...state.payment, status: 'authorized' }
    let res = await POST(request())
    expect(res.status).toBe(409)
    expect((await res.json()).code).toBe('processing')
    state.payment = { ...state.payment, status: 'failed' }
    res = await POST(request())
    expect(res.status).toBe(409)
    expect((await res.json()).code).toBe('not-captured')
    expect(state.captures).toHaveLength(0)
  })

  it('fails closed when the gateway payment cannot be fetched', async () => {
    state.paymentError = Object.assign(new Error('provider-http-500'), { code: 'provider-http-500', status: 502 })
    const { POST } = await import('@/app/api/payments/verify/route')
    const res = await POST(request())
    expect(res.status).toBe(502)
    expect((await res.json()).code).toBe('provider-http-500')
    expect(state.captures).toHaveLength(0)
  })

  it('keeps the payment and audits a refund when the slot was lost', async () => {
    state.captureError = Object.assign(new Error('taken'), { code: 'taken', status: 409 })
    const { POST } = await import('@/app/api/payments/verify/route')
    const res = await POST(request())
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ ok: true, code: 'taken', applied: 0 })
    expect(state.audits[0]).toMatchObject({ action: 'payment.needs-refund', target: 'order_CHECKOUT1' })
  })

  it('refuses verification while Payments is Mock', async () => {
    state.provider = 'mock'
    const { POST } = await import('@/app/api/payments/verify/route')
    const res = await POST(request())
    expect(res.status).toBe(404)
    expect((await res.json()).code).toBe('mock-only')
  })
})
