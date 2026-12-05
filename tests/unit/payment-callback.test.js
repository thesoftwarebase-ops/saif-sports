import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({ valid: true, applied: 1, calls: [] }))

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
  applyCapture: async (input) => {
    state.calls.push(input)
    return { applied: state.applied, status: 'captured' }
  },
}))
vi.mock('@/lib/audit.js', () => ({ logAudit: async () => {} }))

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
  state.calls.length = 0
})

describe('POST /api/payments/callback', () => {
  it('verifies, applies and redirects to the receipt', async () => {
    const { POST } = await import('@/app/api/payments/callback/route')
    const res = await POST(request())
    expect(res.status).toBe(303)
    expect(res.headers.get('location')).toBe('http://test/orders/order_CB1')
    expect(state.calls).toEqual([
      { orderId: 'order_CB1', outcome: 'captured', paymentId: 'pay_CB1' },
    ])
  })

  it('rejects a bad signature', async () => {
    state.valid = false
    const { POST } = await import('@/app/api/payments/callback/route')
    const res = await POST(request())
    expect(res.status).toBe(403)
    expect(state.calls).toHaveLength(0)
  })
})
