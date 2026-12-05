import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { testIntegration } from '@/lib/integrations.js'
import { integrationSettings } from '@/data/mock/integrations.js'

process.env.DATA_PROVIDER = 'mock'
process.env.INTEGRATIONS_ENCRYPTION_KEY = 'test-vault-key'
process.env.NODE_ENV = 'test'

function resetStore() {
  integrationSettings.mode = 'mock'
  delete integrationSettings.modes
  integrationSettings.payments = {}
  integrationSettings.notifications = {}
  integrationSettings.media = {}
  integrationSettings.email = {}
}

function response({ ok = true, status = 200, body = null, text = '' } = {}) {
  return {
    ok,
    status,
    json: async () => body,
    text: async () => text,
  }
}

beforeEach(() => {
  resetStore()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('structured integration tests', () => {
  it('tests unsaved payment values, including the webhook secret', async () => {
    const fetchMock = vi.fn(async (url) => {
      if (String(url).includes('api.razorpay.com')) return response({ body: { count: 0 } })
      if (String(url).includes('/api/payments/webhook')) return response({ body: { ok: true, ignored: true } })
      throw new Error(`unexpected fetch ${url}`)
    })
    vi.stubGlobal('fetch', fetchMock)

    const result = await testIntegration('payments', {
      values: {
        keyId: 'rzp_test_unsaved',
        keySecret: 'unsaved-secret',
        webhookSecret: 'unsaved-hook',
        webhookUrl: 'https://example.com/api/payments/webhook',
      },
    })

    expect(result.ok).toBe(true)
    expect(result.level).toBe('warn')
    expect(result.checks.find((c) => c.id === 'api')).toMatchObject({ level: 'ok' })
    expect(result.checks.find((c) => c.id === 'webhook-probe')).toMatchObject({ level: 'ok' })
    expect(result.checks.find((c) => c.id === 'key-id').detail).toContain('rzp_test')
    expect(fetchMock).toHaveBeenCalledTimes(2)
    // The unsaved values are test-only; nothing was persisted.
    expect(integrationSettings.payments).toEqual({})
  })

  it('reports missing payment fields as failures', async () => {
    const result = await testIntegration('payments')
    expect(result.ok).toBe(false)
    expect(result.code).toBe('missing-keys')
    expect(result.checks.find((c) => c.id === 'key-id')).toMatchObject({ level: 'fail' })
    expect(result.checks.find((c) => c.id === 'key-secret')).toMatchObject({ level: 'fail' })
    expect(result.checks.find((c) => c.id === 'webhook-secret')).toMatchObject({ level: 'fail' })
  })

  it('fails the webhook probe when the endpoint rejects the saved secret', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url) => {
        if (String(url).includes('api.razorpay.com')) return response({ body: { count: 0 } })
        if (String(url).includes('/api/payments/webhook')) return response({ ok: false, status: 403, body: {} })
        throw new Error(`unexpected fetch ${url}`)
      }),
    )
    const result = await testIntegration('payments', {
      values: {
        keyId: 'rzp_test_unsaved',
        keySecret: 'unsaved-secret',
        webhookSecret: 'wrong-hook',
        webhookUrl: 'https://example.com/api/payments/webhook',
      },
    })
    expect(result.ok).toBe(false)
    expect(result.code).toBe('webhook-signature')
    expect(result.checks.find((c) => c.id === 'webhook-probe').level).toBe('fail')
  })

  it('checks ImageKit auth and the public endpoint before saving', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url, init) => {
        if (String(url).includes('api.imagekit.io')) return response({ body: [] })
        if (String(url).includes('ik.imagekit.io') && init?.method === 'HEAD') return response({ status: 404 })
        throw new Error(`unexpected fetch ${url}`)
      }),
    )
    const result = await testIntegration('media', {
      values: {
        privateKey: 'unsaved-private',
        publicKey: 'public-unsaved',
        urlEndpoint: 'https://ik.imagekit.io/example',
      },
    })
    expect(result.ok).toBe(true)
    expect(result.checks.find((c) => c.id === 'auth')).toMatchObject({ level: 'ok' })
    expect(result.checks.find((c) => c.id === 'endpoint-reach')).toMatchObject({ level: 'ok' })
    expect(integrationSettings.media).toEqual({})
  })

  it('checks WhatsApp templates when a WABA id is present', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url) => {
        const text = String(url)
        if (text.includes('/message_templates')) {
          return response({
            body: { data: [{ name: 'saif_otp', status: 'APPROVED', language: 'en' }] },
          })
        }
        if (text.includes('?fields=name,id')) return response({ body: { name: 'Saif WABA', id: 'waba_1' } })
        if (text.includes('?fields=display_phone_number')) {
          return response({
            body: { verified_name: 'Saif Sports', display_phone_number: '+91 90000 00000', quality_rating: 'GREEN' },
          })
        }
        throw new Error(`unexpected fetch ${url}`)
      }),
    )
    const result = await testIntegration('notifications', {
      values: {
        token: 'token',
        phoneId: 'phone_1',
        businessAccountId: 'waba_1',
        otpTemplate: 'saif_otp',
        confirmationTemplate: 'saif_booking_confirmation',
      },
    })
    expect(result.ok).toBe(true)
    expect(result.checks.find((c) => c.id === 'phone')).toMatchObject({ level: 'ok' })
    expect(result.checks.find((c) => c.id === 'otpTemplate-template')).toMatchObject({ level: 'ok' })
  })
})
