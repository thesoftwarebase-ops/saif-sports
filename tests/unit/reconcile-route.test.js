import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
  provider: 'razorpay',
  owner: '+919000000001',
  items: [{ id: 'pay_REC1', status: 'captured', order_id: 'order_REC1', amount: 100000, currency: 'INR' }],
  applied: 1,
  calls: [],
  capturedPayments: [],
  captureFails: false,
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
vi.mock('@/lib/audit.js', () => ({ logAudit: async () => {} }))
vi.mock('@/lib/integrations.js', () => ({
  getIntegrationConfig: async () => ({
    payments: { provider: state.provider, keyId: 'rzp_test_recon', keySecret: 'secret' },
  }),
}))
vi.mock('@/lib/payments.js', () => ({
  orderOwnerPhone: async () => state.owner,
  applyCapture: async ({ orderId, paymentId, amountPaise, currency }) => {
    state.calls.push({ orderId, paymentId, amountPaise, currency })
    return { applied: state.applied, status: 'captured' }
  },
  verifyCheckoutSignature: ({ signature }) => signature === 'good',
  captureRazorpayPayment: async (input) => {
    if (state.captureFails) throw new Error('capture-failed')
    state.capturedPayments.push(input)
    return { status: 'captured' }
  },
}))

function request(body = { orderId: 'order_REC1' }, headers = {}) {
  return new Request('http://test/api/payments/reconcile', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  })
}

beforeEach(() => {
  state.provider = 'razorpay'
  state.owner = '+919000000001'
  state.items = [{ id: 'pay_REC1', status: 'captured', order_id: 'order_REC1', amount: 100000, currency: 'INR' }]
  state.applied = 1
  state.calls.length = 0
  state.capturedPayments.length = 0
  state.captureFails = false
  vi.unstubAllGlobals()
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ entity: 'collection', items: state.items }),
      text: async () => '',
    })),
  )
})

describe('POST /api/payments/reconcile', () => {
  it('pulls a captured Razorpay payment and applies it with amount + currency', async () => {
    const { POST } = await import('@/app/api/payments/reconcile/route')
    const res = await POST(request())
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({
      ok: true,
      status: 'captured',
      applied: 1,
      paymentId: 'pay_REC1',
    })
    expect(state.calls).toEqual([
      { orderId: 'order_REC1', paymentId: 'pay_REC1', amountPaise: 100000, currency: 'INR' },
    ])
  })

  it('captures an authorized payment and applies it', async () => {
    state.items = [{ id: 'pay_REC1', status: 'authorized', order_id: 'order_REC1', amount: 100000, currency: 'INR' }]
    const { POST } = await import('@/app/api/payments/reconcile/route')
    const res = await POST(request())
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({
      ok: true,
      status: 'captured',
      applied: 1,
      paymentId: 'pay_REC1',
    })
    expect(state.capturedPayments).toHaveLength(1)
    expect(state.calls).toHaveLength(1)
  })

  it('stays pending when an authorized payment cannot be captured or none exists', async () => {
    state.items = [{ id: 'pay_REC1', status: 'authorized', order_id: 'order_REC1', amount: 100000, currency: 'INR' }]
    state.captureFails = true
    const { POST } = await import('@/app/api/payments/reconcile/route')
    let res = await POST(request())
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ ok: true, status: 'pending', applied: 0 })
    state.items = [{ id: 'pay_REC1', status: 'failed', order_id: 'order_REC1', amount: 100000, currency: 'INR' }]
    res = await POST(request())
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ ok: true, status: 'pending', applied: 0 })
    expect(state.calls).toHaveLength(0)
  })

  it('ignores a captured item missing amount, currency or matching order_id', async () => {
    const { POST } = await import('@/app/api/payments/reconcile/route')
    const base = { id: 'pay_REC1', status: 'captured', order_id: 'order_REC1', amount: 100000, currency: 'INR' }
    for (const bad of [
      { ...base, amount: undefined },
      { ...base, amount: 0 },
      { ...base, currency: '' },
      { ...base, order_id: undefined },
      { ...base, order_id: 'order_OTHER' },
    ]) {
      state.items = [bad]
      const res = await POST(request())
      expect(res.status).toBe(200)
      expect(await res.json()).toMatchObject({ ok: true, status: 'pending', applied: 0 })
    }
    expect(state.calls).toHaveLength(0)
  })

  it('refuses an order owned by another player', async () => {
    state.owner = '+919999999999'
    const { POST } = await import('@/app/api/payments/reconcile/route')
    const res = await POST(request())
    expect(res.status).toBe(404)
    expect((await res.json()).code).toBe('no-booking')
  })

  it('refuses to reconcile while Payments is Mock', async () => {
    state.provider = 'mock'
    const { POST } = await import('@/app/api/payments/reconcile/route')
    const res = await POST(request())
    expect(res.status).toBe(404)
    expect((await res.json()).code).toBe('mock-only')
  })
})
