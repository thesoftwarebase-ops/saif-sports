import { beforeEach, describe, expect, it, vi } from 'vitest'

process.env.DATA_PROVIDER = 'atlas'

const state = vi.hoisted(() => ({ valid: true, samples: [], verifiedSample: false }))

vi.mock('next/server', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, after: () => {} }
})

vi.mock('@/lib/integrations.js', () => ({
  getIntegrationConfig: async () => ({
    payments: { provider: 'razorpay', keyId: 'rzp_test_sample', webhookSecret: 'hook' },
  }),
}))

vi.mock('@/lib/payments.js', () => ({
  verifyWebhookSignature: () => state.valid,
  normalizeWebhookEvent: () => ({
    type: 'payment.authorized',
    orderId: 'order_SAMPLE1',
    paymentId: 'pay_SAMPLE1',
    status: 'unknown',
    raw: {},
  }),
  applyCapture: async () => ({ applied: 0, status: 'noop' }),
}))

vi.mock('@/lib/db', () => ({
  getDb: async () => ({
    collection(name) {
      if (name === 'webhookSamples') {
        return {
          updateOne: async (query, update) => {
            if (query.verified && state.verifiedSample) {
              throw Object.assign(new Error('E11000 duplicate key error'), { code: 11000 })
            }
            state.samples.push({ query, update })
            return {}
          },
        }
      }
      if (name === 'paymentLogs') return { insertOne: async () => ({}) }
      return {}
    },
  }),
}))

vi.mock('@/lib/audit.js', () => ({ logAudit: async () => {} }))

function request(headers = {}) {
  return new Request('http://test/api/payments/webhook', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-razorpay-event-id': 'evt_SAMPLE1',
      'x-razorpay-signature': 'sig_SAMPLE1',
      ...headers,
    },
    body: JSON.stringify({ event: 'payment.authorized' }),
  })
}

beforeEach(() => {
  state.valid = true
  state.samples.length = 0
  state.verifiedSample = false
})

describe('real Razorpay delivery sample', () => {
  it('stores the latest real delivery signature for secret proof', async () => {
    const { POST } = await import('@/app/api/payments/webhook/route')
    const res = await POST(request())
    expect(res.status).toBe(200)
    expect(state.samples).toHaveLength(1)
    expect(state.samples[0].query).toEqual({ _id: 'test' })
    expect(state.samples[0].update.$set).toMatchObject({
      signature: 'sig_SAMPLE1',
      eventId: 'evt_SAMPLE1',
      verified: true,
    })
  })

  it('stores a mismatched real delivery as unverified when no verified sample exists', async () => {
    state.valid = false
    const { POST } = await import('@/app/api/payments/webhook/route')
    const res = await POST(request())
    expect(res.status).toBe(403)
    expect(state.samples).toHaveLength(1)
    expect(state.samples[0].query).toEqual({ _id: 'test', verified: { $ne: true } })
    expect(state.samples[0].update.$set).toMatchObject({ verified: false })
  })

  it('cannot overwrite an already-verified sample with an invalid delivery', async () => {
    state.valid = false
    state.verifiedSample = true
    const { POST } = await import('@/app/api/payments/webhook/route')
    const res = await POST(request())
    expect(res.status).toBe(403)
    expect(state.samples).toHaveLength(0)
  })

  it('never stores the settings probe as a real sample', async () => {
    const { POST } = await import('@/app/api/payments/webhook/route')
    await POST(request({ 'x-saif-integration-probe': '1' }))
    expect(state.samples).toHaveLength(0)
  })
})
