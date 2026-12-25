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

function hook(url = 'https://example.com/api/payments/webhook', overrides = {}) {
  return {
    url,
    active: true,
    disabled_at: 0,
    secret_exists: true,
    updated_at: Math.floor(Date.now() / 1000),
    events: {
      'payment.captured': true,
      'payment.failed': true,
      'order.paid': true,
    },
    ...overrides,
  }
}

beforeEach(() => {
  resetStore()
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('structured integration tests', () => {
  it('tests unsaved payment values, including the webhook config', async () => {
    const fetchMock = vi.fn(async (url) => {
      if (String(url).includes('/v1/webhooks')) return response({ body: { items: [hook()] } })
      if (String(url).includes('/v1/orders')) return response({ body: { count: 0 } })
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
    expect(result.checks.find((c) => c.id === 'razorpay-webhook')).toMatchObject({ level: 'ok' })
    expect(result.checks.find((c) => c.id === 'webhook-probe')).toMatchObject({ level: 'ok' })
    expect(result.checks.find((c) => c.id === 'key-id').detail).toContain('rzp_test')
    expect(fetchMock).toHaveBeenCalledTimes(3)
    // The unsaved values are test-only; nothing was persisted.
    expect(integrationSettings.payments).toEqual({})
  })

  it('fails when Razorpay sends webhooks to a different URL', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url) => {
        if (String(url).includes('/v1/webhooks')) return response({ body: { items: [hook('https://example.com')] } })
        if (String(url).includes('/v1/orders')) return response({ body: { count: 0 } })
        if (String(url).includes('/api/payments/webhook')) return response({ body: { ok: true, ignored: true } })
        throw new Error(`unexpected fetch ${url}`)
      }),
    )
    const result = await testIntegration('payments', {
      values: {
        keyId: 'rzp_test_unsaved',
        keySecret: 'unsaved-secret',
        webhookSecret: 'unsaved-hook',
        webhookUrl: 'https://example.com/api/payments/webhook',
      },
    })
    expect(result.ok).toBe(false)
    expect(result.code).toBe('webhook-url-mismatch')
    expect(result.checks.find((c) => c.id === 'razorpay-webhook').detail).toContain('Expected https://example.com/api/payments/webhook')
  })

  it('fails when the Razorpay webhook has no secret or required events', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url) => {
        if (String(url).includes('/v1/webhooks')) {
          return response({
            body: {
              items: [
                hook('https://example.com/api/payments/webhook', {
                  secret_exists: false,
                  events: { 'payment.captured': false, 'payment.failed': true },
                }),
              ],
            },
          })
        }
        if (String(url).includes('/v1/orders')) return response({ body: { count: 0 } })
        if (String(url).includes('/api/payments/webhook')) return response({ body: { ok: true, ignored: true } })
        throw new Error(`unexpected fetch ${url}`)
      }),
    )
    const result = await testIntegration('payments', {
      values: {
        keyId: 'rzp_test_unsaved',
        keySecret: 'unsaved-secret',
        webhookSecret: 'unsaved-hook',
        webhookUrl: 'https://example.com/api/payments/webhook',
      },
    })
    expect(result.ok).toBe(false)
    expect(result.checks.find((c) => c.id === 'razorpay-webhook-events').level).toBe('fail')
    expect(result.checks.find((c) => c.id === 'razorpay-webhook-secret').level).toBe('fail')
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
        if (String(url).includes('/v1/webhooks')) return response({ body: { items: [hook()] } })
        if (String(url).includes('/v1/orders')) return response({ body: { count: 0 } })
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

  it('checks WhatsApp templates when a WABA id is present', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url) => {
        const text = String(url)
        if (text.includes('/message_templates')) {
          const name = text.includes('name=saif_otp') ? 'saif_otp' : 'saif_booking_confirmation'
          const otp = name === 'saif_otp'
          return response({
            body: {
              data: [
                {
                  name,
                  status: 'APPROVED',
                  language: 'en_US',
                  category: otp ? 'AUTHENTICATION' : 'UTILITY',
                  components: otp
                    ? [
                        { type: 'BODY', text: '{{1}} is your verification code.' },
                        {
                          type: 'BUTTONS',
                          buttons: [{ type: 'URL', text: 'Copy code', url: 'https://example.com/{{1}}' }],
                        },
                      ]
                    : [{ type: 'BODY', text: '{{1}} · {{2}} · {{3}} · {{4}} · {{5}} · {{6}}' }],
                },
              ],
            },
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
        adminPhone: '+91 90000 00000',
        token: 'token',
        phoneId: 'phone_1',
        businessAccountId: 'waba_1',
        otpTemplate: 'saif_otp',
        confirmationTemplate: 'saif_booking_confirmation',
        otpExpiryMinutes: 25,
      },
    })
    expect(result.ok).toBe(true)
    expect(result.checks.find((c) => c.id === 'phone')).toMatchObject({ level: 'ok' })
    expect(result.checks.find((c) => c.id === 'admin-phone')).toMatchObject({ level: 'ok' })
    expect(result.checks.find((c) => c.id === 'otp-expiry')).toMatchObject({
      level: 'ok',
      detail: '25 minutes',
    })
    expect(result.checks.find((c) => c.id === 'otpTemplate-template')).toMatchObject({ level: 'ok' })
    expect(result.checks.find((c) => c.id === 'confirmationTemplate-template')).toMatchObject({ level: 'ok' })
  })

  it('validates admin phone, template language and OTP expiry values', async () => {
    const result = await testIntegration('notifications', {
      values: {
        adminPhone: 'not-a-phone',
        templateLanguage: 'english',
        otpExpiryMinutes: 99,
        otpTemplate: 'saif_otp',
        confirmationTemplate: 'saif_booking_confirmation',
      },
    })
    expect(result.ok).toBe(false)
    expect(result.checks.find((c) => c.id === 'admin-phone')).toMatchObject({
      level: 'fail',
      code: 'invalid-phone',
    })
    expect(result.checks.find((c) => c.id === 'template-language')).toMatchObject({
      level: 'fail',
      code: 'invalid-template-language',
    })
    expect(result.checks.find((c) => c.id === 'otp-expiry')).toMatchObject({
      level: 'fail',
      code: 'invalid-otp-expiry',
    })
    expect(result.checks.find((c) => c.id === 'waba')).toMatchObject({ level: 'warn' })
  })

  it('checks template category, body params and the OTP auth button', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url) => {
        const text = String(url)
        if (text.includes('/message_templates')) {
          const name = text.includes('name=saif_otp') ? 'saif_otp' : 'saif_booking_confirmation'
          const otp = name === 'saif_otp'
          return response({
            body: {
              data: [
                {
                  name,
                  status: 'APPROVED',
                  language: 'en_US',
                  category: 'UTILITY',
                  components: otp
                    ? [{ type: 'BODY', text: '{{1}} is your verification code.' }]
                    : [
                        { type: 'BODY', text: '{{1}} · {{2}} · {{3}} · {{4}} · {{5}} · {{6}}' },
                        { type: 'BUTTONS', buttons: [{ type: 'URL', text: 'View {{1}}', url: 'https://example.com/{{1}}' }] },
                      ],
                },
              ],
            },
          })
        }
        if (text.includes('?fields=name,id')) return response({ body: { name: 'Saif WABA', id: 'waba_1' } })
        if (text.includes('?fields=display_phone_number')) {
          return response({ body: { verified_name: 'Saif Sports', display_phone_number: '+91 90000 00000' } })
        }
        throw new Error(`unexpected fetch ${url}`)
      }),
    )
    const result = await testIntegration('notifications', {
      values: {
        adminPhone: '+919000000000',
        token: 'token',
        phoneId: 'phone_1',
        businessAccountId: 'waba_1',
        otpTemplate: 'saif_otp',
        confirmationTemplate: 'saif_booking_confirmation',
      },
    })
    expect(result.ok).toBe(false)
    const otpCheck = result.checks.find((c) => c.id === 'otpTemplate-template')
    expect(otpCheck).toMatchObject({ level: 'fail', code: 'template-category' })
    expect(otpCheck.detail).toContain('missing copy-code/OTP button')
    expect(result.checks.find((c) => c.id === 'confirmationTemplate-template')).toMatchObject({
      level: 'fail',
      code: 'template-button',
    })
  })

  it('reports a missing WABA id as a failure in Live mode', async () => {
    integrationSettings.modes = { payments: 'mock', notifications: 'live', email: 'live' }
    integrationSettings.notifications = {
      adminPhone: '+919000000000',
      token: 'token',
      phoneId: 'phone_1',
      businessAccountId: '',
    }
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url) => {
        if (String(url).includes('?fields=display_phone_number')) {
          return response({
            body: { verified_name: 'Saif Sports', display_phone_number: '+91 90000 00000' },
          })
        }
        throw new Error(`unexpected fetch ${url}`)
      }),
    )
    const result = await testIntegration('notifications')
    expect(result.ok).toBe(false)
    expect(result.checks.find((c) => c.id === 'waba')).toMatchObject({ level: 'fail', code: 'missing-keys' })
  })

  it('rejects repeated or non-sequential body placeholders', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url) => {
        const text = String(url)
        if (text.includes('/message_templates')) {
          const name = text.includes('name=saif_otp') ? 'saif_otp' : 'saif_booking_confirmation'
          const otp = name === 'saif_otp'
          return response({
            body: {
              data: [
                {
                  name,
                  status: 'APPROVED',
                  language: 'en_US',
                  category: otp ? 'AUTHENTICATION' : 'UTILITY',
                  components: otp
                    ? [
                        { type: 'BODY', text: '{{1}} is your verification code.' },
                        {
                          type: 'BUTTONS',
                          buttons: [{ type: 'OTP', otp_type: 'COPY_CODE', text: 'Copy code' }],
                        },
                      ]
                    : [{ type: 'BODY', text: '{{1}} · {{1}} · {{2}} · {{3}} · {{4}} · {{5}}' }],
                },
              ],
            },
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
        adminPhone: '+91 90000 00000',
        token: 'token',
        phoneId: 'phone_1',
        businessAccountId: 'waba_1',
        otpTemplate: 'saif_otp',
        confirmationTemplate: 'saif_booking_confirmation',
        otpExpiryMinutes: 10,
      },
    })
    expect(result.ok).toBe(false)
    expect(result.checks.find((c) => c.id === 'otpTemplate-template')).toMatchObject({ level: 'ok' })
    const confirmationCheck = result.checks.find((c) => c.id === 'confirmationTemplate-template')
    expect(confirmationCheck).toMatchObject({ level: 'fail', code: 'template-params' })
    expect(confirmationCheck.detail).toContain('{{1}}..{{6}}')
  })
})
