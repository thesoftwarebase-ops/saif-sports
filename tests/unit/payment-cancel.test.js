import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
  provider: 'razorpay',
  owner: '+919000000001',
  payments: [],
  providerOk: true,
  abandoned: { ok: true, kind: 'intent' },
  calls: [],
}))

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name) => (name === 'saif_access' ? { value: 'sess' } : undefined),
  }),
}))

vi.mock('@/lib/auth.js', () => ({
  sessionUser: async () => ({ user: { phone: '+919000000001' }, role: 'player' }),
}))
vi.mock('@/lib/csrf.js', () => ({ verifyCsrf: () => true }))
vi.mock('@/lib/audit.js', () => ({ logAudit: async () => {} }))
vi.mock('@/lib/integrations.js', () => ({
  getIntegrationConfig: async () => ({
    payments: { provider: state.provider, keyId: 'rzp_test_cancel', keySecret: 'secret' },
  }),
}))
vi.mock('@/lib/payments.js', () => ({
  orderOwnerPhone: async () => state.owner,
  abandonBookingOrder: async () => state.abandoned,
  applyCapture: async (input) => {
    state.calls.push(input)
    return { applied: 1, status: 'failed' }
  },
}))

function request(body = { orderId: 'order_CANCEL1' }) {
  return new Request('http://test/api/payments/cancel', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
}

beforeEach(() => {
  state.provider = 'razorpay'
  state.owner = '+919000000001'
  state.payments = []
  state.providerOk = true
  state.abandoned = { ok: true, kind: 'intent' }
  state.calls.length = 0
  vi.unstubAllGlobals()
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({
      ok: state.providerOk,
      status: state.providerOk ? 200 : 503,
      json: async () => ({ items: state.payments }),
      text: async () => '',
    })),
  )
})

describe('POST /api/payments/cancel', () => {
  it('abandons an unpaid booking order without touching its money path', async () => {
    const { POST } = await import('@/app/api/payments/cancel/route')
    const res = await POST(request())
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ ok: true, cancelled: true, abandoned: true })
    expect(state.calls).toHaveLength(0)
  })

  it('refuses when a live booking already exists', async () => {
    state.abandoned = { ok: false, kind: 'booked' }
    const { POST } = await import('@/app/api/payments/cancel/route')
    const res = await POST(request())
    expect(res.status).toBe(409)
    expect((await res.json()).code).toBe('paid')
    expect(state.calls).toHaveLength(0)
  })

  it('voids a balance order when there is no booking intent', async () => {
    state.abandoned = { ok: false, kind: 'none' }
    const { POST } = await import('@/app/api/payments/cancel/route')
    const res = await POST(request())
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ ok: true, cancelled: true, abandoned: false })
    expect(state.calls).toEqual([{ orderId: 'order_CANCEL1', outcome: 'failed' }])
  })

  it('refuses to cancel once Razorpay captured the payment', async () => {
    state.payments = [{ id: 'pay_C1', status: 'captured', order_id: 'order_CANCEL1' }]
    const { POST } = await import('@/app/api/payments/cancel/route')
    const res = await POST(request())
    expect(res.status).toBe(409)
    expect((await res.json()).code).toBe('paid')
    expect(state.calls).toHaveLength(0)
  })

  it('refuses to cancel while a payment is authorised', async () => {
    state.payments = [{ id: 'pay_C1', status: 'authorized', order_id: 'order_CANCEL1' }]
    const { POST } = await import('@/app/api/payments/cancel/route')
    const res = await POST(request())
    expect(res.status).toBe(409)
    expect((await res.json()).code).toBe('processing')
    expect(state.calls).toHaveLength(0)
  })

  it('does not release a slot when Razorpay cannot be reached', async () => {
    state.providerOk = false
    const { POST } = await import('@/app/api/payments/cancel/route')
    const res = await POST(request())
    expect(res.status).toBe(502)
    expect((await res.json()).code).toBe('provider')
    expect(state.calls).toHaveLength(0)
  })

  it('refuses another player order', async () => {
    state.owner = '+919999999999'
    const { POST } = await import('@/app/api/payments/cancel/route')
    const res = await POST(request())
    expect(res.status).toBe(404)
    expect((await res.json()).code).toBe('no-booking')
  })

  it('cancels mock orders without calling Razorpay', async () => {
    state.provider = 'mock'
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const { POST } = await import('@/app/api/payments/cancel/route')
    const res = await POST(request())
    expect(res.status).toBe(200)
    expect(fetchMock).not.toHaveBeenCalled()
    expect(state.calls).toHaveLength(0)
  })
})
