import { beforeEach, describe, expect, it, vi } from 'vitest'

process.env.DATA_PROVIDER = 'mock'

const state = vi.hoisted(() => ({
  valid: true,
  norm: null,
  result: { applied: 1, status: 'captured' },
  captureError: null,
  captureFails: false,
  captures: [],
  payment: { id: 'pay_WEB1', orderId: 'order_WEB1', amountPaise: 45000, currency: 'INR', status: 'captured' },
  calls: [],
  audits: [],
}))

vi.mock('next/server', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, after: () => {} }
})

vi.mock('@/lib/integrations.js', () => ({
  getIntegrationConfig: async () => ({
    payments: { provider: 'razorpay', keyId: 'rzp_test_webhook', webhookSecret: 'hook_secret' },
  }),
}))

vi.mock('@/lib/payments.js', () => ({
  verifyWebhookSignature: () => state.valid,
  normalizeWebhookEvent: () => state.norm,
  applyCapture: async (input) => {
    state.calls.push(input)
    if (state.captureError) throw state.captureError
    return state.result
  },
  captureRazorpayPayment: async (input) => {
    if (state.captureFails) throw new Error('capture-failed')
    state.captures.push(input)
    return { status: 'captured' }
  },
  getRazorpayPayment: async () => state.payment,
}))

vi.mock('@/lib/audit.js', () => ({
  logAudit: async (entry) => {
    state.audits.push(entry)
  },
}))

function request() {
  return new Request('http://test/api/payments/webhook', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-razorpay-signature': 'sig_WEBHOOK',
    },
    body: JSON.stringify({ event: 'payment.captured' }),
  })
}

function captured(overrides = {}) {
  return {
    type: 'payment.captured',
    orderId: 'order_WEB1',
    paymentId: 'pay_WEB1',
    amountPaise: 45000,
    currency: 'INR',
    status: 'captured',
    ...overrides,
  }
}

beforeEach(() => {
  state.valid = true
  state.norm = captured()
  state.result = { applied: 1, status: 'captured' }
  state.captureError = null
  state.captureFails = false
  state.captures.length = 0
  state.payment = { id: 'pay_WEB1', orderId: 'order_WEB1', amountPaise: 45000, currency: 'INR', status: 'captured' }
  state.calls.length = 0
  state.audits.length = 0
})

describe('POST /api/payments/webhook capture validation', () => {
  it('passes amount and currency through to applyCapture and audits the capture', async () => {
    const { POST } = await import('@/app/api/payments/webhook/route')
    const res = await POST(request())
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true, applied: 1 })
    expect(state.calls).toEqual([
      {
        orderId: 'order_WEB1',
        outcome: 'captured',
        paymentId: 'pay_WEB1',
        amountPaise: 45000,
        currency: 'INR',
      },
    ])
    expect(state.audits).toHaveLength(1)
    expect(state.audits[0]).toMatchObject({
      actor: 'razorpay-webhook',
      action: 'payment.captured',
      target: 'order_WEB1',
      meta: { applied: 1 },
    })
  })

  it('rejects a verified captured event with a bad amount or currency without applying', async () => {
    const { POST } = await import('@/app/api/payments/webhook/route')
    const badShapes = [
      { amountPaise: 0 },
      { amountPaise: -100 },
      { amountPaise: 45000.5 },
      { amountPaise: null },
      { amountPaise: NaN },
      { currency: '' },
      { currency: null },
      { currency: 123 },
    ]
    for (const shape of badShapes) {
      state.norm = captured(shape)
      const res = await POST(request())
      expect(res.status).toBe(422)
      expect(await res.json()).toEqual({ ok: false, code: 'invalid' })
    }
    expect(state.calls).toHaveLength(0)
    expect(state.audits).toHaveLength(0)
  })

  it('flags a coded apply refusal as needing a manual refund while answering 200', async () => {
    state.captureError = Object.assign(new Error('amount mismatch'), {
      code: 'amount-mismatch',
      status: 409,
    })
    const { POST } = await import('@/app/api/payments/webhook/route')
    const res = await POST(request())
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true, code: 'amount-mismatch' })
    expect(state.calls).toHaveLength(1)
    expect(state.audits).toEqual([
      {
        actor: 'razorpay-webhook',
        action: 'payment.needs-refund',
        target: 'order_WEB1',
        meta: { code: 'amount-mismatch', paymentId: 'pay_WEB1' },
      },
    ])
  })

  it('captures an authorized payment from the webhook before applying', async () => {
    state.norm = { ...captured(), type: 'payment.authorized', status: 'authorized' }
    const { POST } = await import('@/app/api/payments/webhook/route')
    const res = await POST(request())
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true, applied: 1 })
    expect(state.captures).toEqual([
      {
        paymentId: 'pay_WEB1',
        amountPaise: 45000,
        currency: 'INR',
        keyId: 'rzp_test_webhook',
        keySecret: undefined,
      },
    ])
    expect(state.calls).toHaveLength(1)
    expect(state.audits[0]).toMatchObject({ action: 'payment.captured', target: 'order_WEB1' })
  })

  it('answers 503 when an authorized payment cannot be captured or found captured', async () => {
    state.norm = { ...captured(), type: 'payment.authorized', status: 'authorized' }
    state.captureFails = true
    const { POST } = await import('@/app/api/payments/webhook/route')
    let res = await POST(request())
    expect(res.status).toBe(200)
    expect(state.calls).toHaveLength(1)
    state.payment = { ...state.payment, status: 'authorized' }
    state.calls.length = 0
    res = await POST(request())
    expect(res.status).toBe(503)
    expect(await res.json()).toEqual({ ok: false, code: 'capture-failed' })
    expect(state.calls).toHaveLength(0)
  })

  it('leaves unknown and failed statuses unaffected by captured validation', async () => {
    const { POST } = await import('@/app/api/payments/webhook/route')

    state.norm = { type: 'payment.authorized', orderId: 'order_WEB1', paymentId: 'pay_WEB1', status: 'unknown' }
    let res = await POST(request())
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true, ignored: true })
    expect(state.calls).toHaveLength(0)
    expect(state.audits).toHaveLength(0)

    state.norm = { type: 'payment.failed', orderId: 'order_WEB1', paymentId: 'pay_WEB1', status: 'failed' }
    res = await POST(request())
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true, ignored: true })
    expect(state.calls).toHaveLength(0)
    expect(state.audits).toHaveLength(1)
    expect(state.audits[0]).toMatchObject({
      actor: 'razorpay-webhook',
      action: 'payment.failed',
      target: 'order_WEB1',
      meta: { paymentId: 'pay_WEB1', retryable: true },
    })
  })

  it('returns 503 for an uncoded apply failure so the gateway retries', async () => {
    const { POST } = await import('@/app/api/payments/webhook/route')
    for (const error of [
      new Error('boom'),
      Object.assign(new Error('only code'), { code: 'amount-mismatch' }),
    ]) {
      state.captureError = error
      const res = await POST(request())
      expect(res.status).toBe(503)
      expect(await res.json()).toEqual({ ok: false, code: 'store-failed' })
    }
    expect(state.calls).toHaveLength(2)
    expect(state.audits).toHaveLength(0)
  })

  it('rejects an unverifiable delivery before applying anything', async () => {
    state.valid = false
    const { POST } = await import('@/app/api/payments/webhook/route')
    const res = await POST(request())
    expect(res.status).toBe(403)
    expect(await res.json()).toEqual({ ok: false, code: 'forbidden' })
    expect(state.calls).toHaveLength(0)
    expect(state.audits).toHaveLength(0)
  })
})
