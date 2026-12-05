import { beforeEach, describe, expect, it, vi } from 'vitest'

process.env.DATA_PROVIDER = 'mock'

const state = vi.hoisted(() => ({ applied: 0, audits: [] }))

vi.mock('next/server', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, after: () => {} }
})

vi.mock('@/lib/integrations.js', () => ({
  getIntegrationConfig: async () => ({
    payments: { provider: 'razorpay', keyId: 'rzp_test', keySecret: 'key', webhookSecret: 'hook' },
  }),
}))

vi.mock('@/lib/payments.js', () => ({
  verifyWebhookSignature: () => true,
  normalizeWebhookEvent: () => ({
    type: 'payment.failed',
    orderId: 'order_FAILED1',
    paymentId: 'pay_FAILED1',
    amountPaise: 50000,
    currency: 'INR',
    method: 'card',
    status: 'failed',
  }),
  applyCapture: async () => {
    state.applied += 1
    return { applied: 1, status: 'failed' }
  },
}))

vi.mock('@/lib/audit.js', () => ({
  logAudit: async (entry) => {
    state.audits.push(entry)
  },
}))

beforeEach(() => {
  state.applied = 0
  state.audits.length = 0
})

describe('Razorpay payment.failed webhook', () => {
  it('stays retryable instead of cancelling the Checkout order', async () => {
    const { POST } = await import('@/app/api/payments/webhook/route')
    const res = await POST(
      new Request('http://test/api/payments/webhook', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-razorpay-signature': 'signed' },
        body: JSON.stringify({ event: 'payment.failed' }),
      }),
    )
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true, ignored: true })
    expect(state.applied).toBe(0)
    expect(state.audits[0]).toMatchObject({ action: 'payment.failed', target: 'order_FAILED1' })
  })
})
