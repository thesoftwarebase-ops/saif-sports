import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { decryptSecret, encryptSecret, vaultDedicated, vaultReady } from '@/lib/vault.js'
import {
  getIntegrationAdminView,
  getIntegrationConfig,
  saveIntegrationSection,
} from '@/lib/integrations.js'
import { saveIntegrationMode, saveIntegrationSectionMode } from '@/lib/integration-mode.js'
import { integrationSettings } from '@/data/mock/integrations.js'

/**
 * Integration settings: the vault round-trip, the DB/mock save path, and the
 * one global Mock/Live switch. Provider keys live in the settings store, not
 * in the environment, so these tests exercise the same store the Super-Admin
 * screen writes.
 */

process.env.DATA_PROVIDER = 'mock'
process.env.INTEGRATIONS_ENCRYPTION_KEY = 'test-vault-key'

function resetStore() {
  integrationSettings.mode = 'mock'
  delete integrationSettings.modes
  integrationSettings.payments = {}
  integrationSettings.notifications = {}
  integrationSettings.email = {}
  integrationSettings.updatedAt = null
  integrationSettings.updatedBy = null
}

const requiredLiveKeys = [
  ['payments', { keyId: 'rzp_test_key', keySecret: 'rzp_test_secret', webhookSecret: 'rzp_test_hook' }],
  [
    'notifications',
    {
      adminPhone: '+919999999999',
      token: 'wa_token',
      phoneId: 'wa_phone',
      businessAccountId: 'waba_1',
    },
  ],
  ['email', { accessKey: 'w3f_key' }],
]

async function fillLiveKeys() {
  for (const [section, values] of requiredLiveKeys) {
    await saveIntegrationSection({ section, values, actor: 'test' })
  }
}

describe('vault', () => {
  beforeEach(() => {
    process.env.INTEGRATIONS_ENCRYPTION_KEY = 'test-vault-key'
  })

  it('encrypts and decrypts a value without storing plaintext', () => {
    const payload = encryptSecret('rzp_live_secret')
    expect(payload).not.toContain('rzp_live_secret')
    expect(payload.startsWith('v1.')).toBe(true)
    expect(decryptSecret(payload)).toBe('rzp_live_secret')
  })

  it('rejects tampered ciphertext instead of returning garbage', () => {
    const payload = encryptSecret('rzp_live_secret')
    const tampered = `${payload.slice(0, -1)}${payload.endsWith('A') ? 'B' : 'A'}`
    expect(decryptSecret(tampered)).toBeNull()
  })

  it('reports the dedicated key and readiness', () => {
    expect(vaultReady()).toBe(true)
    expect(vaultDedicated()).toBe(true)
  })
})

describe('integration settings', () => {
  beforeEach(resetStore)

  it('returns the saved secret values to the Super-Admin view', async () => {
    await saveIntegrationSection({
      section: 'payments',
      values: { keyId: 'rzp_test_key', keySecret: 'rzp_test_secret' },
      actor: 'test',
    })
    const view = await getIntegrationAdminView()
    expect(view.payments.keyId).toBe('rzp_test_key')
    expect(view.payments.keySecret).toEqual({ set: true, source: 'saved', value: 'rzp_test_secret' })
  })

  it('keeps the saved secret when the field is submitted blank', async () => {
    await saveIntegrationSection({
      section: 'payments',
      values: { keySecret: 'first_secret' },
      actor: 'test',
    })
    await saveIntegrationSection({
      section: 'payments',
      values: { keyId: 'rzp_test_key', keySecret: '' },
      actor: 'test',
    })
    const config = await getIntegrationConfig()
    expect(config.payments.keySecret).toBe('first_secret')
  })

  it('saves an editable webhook URL and returns it to the view', async () => {
    const url = 'https://saif-tunnel.example.com/api/payments/webhook'
    const result = await saveIntegrationSection({
      section: 'payments',
      values: { webhookUrl: url },
      actor: 'test',
    })
    expect(result.ok).toBe(true)
    const view = await getIntegrationAdminView()
    expect(view.webhookUrl).toBe(url)
    expect(view.payments.webhookUrl).toBe(url)
  })

  it('rejects a webhook URL that is not an http(s) URL', async () => {
    const result = await saveIntegrationSection({
      section: 'payments',
      values: { webhookUrl: 'not a url' },
      actor: 'test',
    })
    expect(result).toEqual({ ok: false, code: 'invalid-webhook-url', fields: ['webhookUrl'] })
  })

  it('clears a saved secret only when clearSecrets names it', async () => {
    await saveIntegrationSection({
      section: 'payments',
      values: { keySecret: 'rzp_test_secret' },
      actor: 'test',
    })
    await saveIntegrationSection({
      section: 'payments',
      values: { keyId: 'rzp_test_key', clearSecrets: ['keySecret'] },
      actor: 'test',
    })
    const view = await getIntegrationAdminView()
    expect(view.payments.keySecret).toEqual({ set: false, source: 'none', value: '' })
  })
})

describe('notification field validation', () => {
  beforeEach(resetStore)

  it('rejects an invalid admin phone even in Mock mode', async () => {
    const result = await saveIntegrationSection({
      section: 'notifications',
      values: { adminPhone: 'not-a-phone' },
      actor: 'test',
    })
    expect(result).toEqual({ ok: false, code: 'invalid-phone', fields: ['adminPhone'] })
  })

  it('rejects invalid template names, language and expiry in Mock mode', async () => {
    const template = await saveIntegrationSection({
      section: 'notifications',
      values: { otpTemplate: 'bad template!' },
      actor: 'test',
    })
    expect(template).toEqual({ ok: false, code: 'invalid-template', fields: ['otpTemplate'] })

    const language = await saveIntegrationSection({
      section: 'notifications',
      values: { templateLanguage: 'english' },
      actor: 'test',
    })
    expect(language).toEqual({ ok: false, code: 'invalid-template-language', fields: ['templateLanguage'] })

    const expiry = await saveIntegrationSection({
      section: 'notifications',
      values: { otpExpiryMinutes: 0 },
      actor: 'test',
    })
    expect(expiry).toEqual({ ok: false, code: 'invalid-otp-expiry', fields: ['otpExpiryMinutes'] })
  })

  it('normalizes blank template fields and language to their defaults', async () => {
    const result = await saveIntegrationSection({
      section: 'notifications',
      values: {
        adminPhone: '9876543210',
        otpTemplate: '',
        confirmationTemplate: '',
        templateLanguage: '',
        otpExpiryMinutes: '',
      },
      actor: 'test',
    })
    expect(result.ok).toBe(true)
    const config = await getIntegrationConfig()
    expect(config.notifications.adminPhone).toBe('9876543210')
    expect(config.notifications.otpTemplate).toBe('saif_otp')
    expect(config.notifications.confirmationTemplate).toBe('saif_booking_confirmation')
    expect(config.notifications.templateLanguage).toBe('en_US')
    expect(config.notifications.otpExpiryMinutes).toBe(10)

    await saveIntegrationSection({
      section: 'notifications',
      values: { templateLanguage: 'en_us' },
      actor: 'test',
    })
    expect((await getIntegrationConfig()).notifications.templateLanguage).toBe('en_US')
  })

  it('preserves untouched notification fields on a partial save', async () => {
    await saveIntegrationSection({
      section: 'notifications',
      values: {
        adminPhone: '+919876543210',
        token: 'wa_token',
        phoneId: 'wa_phone',
        businessAccountId: 'waba_1',
        otpTemplate: 'custom_otp',
        confirmationTemplate: 'custom_confirm',
        templateLanguage: 'hi',
        otpExpiryMinutes: 15,
      },
      actor: 'test',
    })
    const result = await saveIntegrationSection({
      section: 'notifications',
      values: { phoneId: 'wa_phone_2' },
      actor: 'test',
    })
    expect(result.ok).toBe(true)
    const config = await getIntegrationConfig()
    expect(config.notifications.phoneId).toBe('wa_phone_2')
    expect(config.notifications.adminPhone).toBe('+919876543210')
    expect(config.notifications.token).toBe('wa_token')
    expect(config.notifications.businessAccountId).toBe('waba_1')
    expect(config.notifications.otpTemplate).toBe('custom_otp')
    expect(config.notifications.confirmationTemplate).toBe('custom_confirm')
    expect(config.notifications.templateLanguage).toBe('hi')
    expect(config.notifications.otpExpiryMinutes).toBe(15)
  })

  it('preserves the email destination on a partial save', async () => {
    await saveIntegrationSection({
      section: 'email',
      values: { accessKey: 'w3f_key', toEmail: 'owner@example.com' },
      actor: 'test',
    })
    const result = await saveIntegrationSection({
      section: 'email',
      values: { accessKey: 'w3f_key_2' },
      actor: 'test',
    })
    expect(result.ok).toBe(true)
    const email = (await getIntegrationConfig()).email
    expect(email.toEmail).toBe('owner@example.com')
    expect(email.accessKey).toBe('w3f_key_2')
  })
})

describe('provider keys are database-only', () => {
  const envKeys = {
    RAZORPAY_KEY_ID: 'rzp_test_env_should_be_ignored',
    RAZORPAY_KEY_SECRET: 'env-secret-should-be-ignored',
    RAZORPAY_WEBHOOK_SECRET: 'env-hook-should-be-ignored',
    WHATSAPP_TOKEN: 'env-wa-token-should-be-ignored',
    WHATSAPP_PHONE_ID: 'env-wa-phone-should-be-ignored',
    WEB3FORMS_ACCESS_KEY: 'env-w3f-should-be-ignored',
  }

  beforeEach(resetStore)
  afterEach(() => {
    for (const key of Object.keys(envKeys)) delete process.env[key]
  })

  it('never falls back to provider environment variables', async () => {
    Object.assign(process.env, envKeys)
    const config = await getIntegrationConfig()
    expect(config.payments.keyId).toBe('')
    expect(config.payments.keySecret).toBe('')
    expect(config.payments.webhookSecret).toBe('')
    expect(config.notifications.token).toBe('')
    expect(config.notifications.phoneId).toBe('')
    expect(config.email.accessKey).toBe('')

    const view = await getIntegrationAdminView()
    expect(view.payments.keySecret.value).toBe('')
    expect(view.email.accessKey.value).toBe('')
  })
})

describe('global mode', () => {
  beforeEach(resetStore)

  it('accepts mock mode with no live keys', async () => {
    const result = await saveIntegrationMode({ mode: 'mock', actor: 'test' })
    expect(result.ok).toBe(true)
    expect((await getIntegrationAdminView()).mode).toBe('mock')
  })

  it('blocks live mode until every required key exists', async () => {
    const result = await saveIntegrationMode({ mode: 'live', actor: 'test' })
    expect(result.ok).toBe(false)
    expect(result.code).toBe('mode-blocked')
    expect(result.fields).toEqual(
      expect.arrayContaining([
        'keyId',
        'keySecret',
        'webhookSecret',
        'adminPhone',
        'token',
        'phoneId',
        'businessAccountId',
        'accessKey',
      ]),
    )
    expect((await getIntegrationAdminView()).mode).toBe('mock')
  })

  it('switches every provider together once the live keys are complete', async () => {
    await fillLiveKeys()
    const result = await saveIntegrationMode({ mode: 'live', actor: 'test' })
    expect(result.ok).toBe(true)
    const view = await getIntegrationAdminView()
    expect(view.mode).toBe('live')
    expect(view.modes).toEqual({
      payments: 'live',
      notifications: 'live',
      email: 'live',
    })
    expect(view.payments.provider).toBe('razorpay')
    expect(view.notifications.provider).toBe('whatsapp')
    expect(view.email.provider).toBe('web3forms')

    const back = await saveIntegrationMode({ mode: 'mock', actor: 'test' })
    expect(back.ok).toBe(true)
    const after = await getIntegrationAdminView()
    expect(after.payments.provider).toBe('mock')
    expect(after.modes).toEqual({
      payments: 'mock',
      notifications: 'mock',
      email: 'live',
    })
    expect(after.email.provider).toBe('web3forms')
  })

  it('keeps Web3Forms live while payments stay mock', async () => {
    await fillLiveKeys()
    const result = await saveIntegrationSectionMode({ section: 'email', mode: 'live', actor: 'test' })
    expect(result.ok).toBe(true)
    const view = await getIntegrationAdminView()
    expect(view.modes).toEqual({
      payments: 'mock',
      notifications: 'mock',
      email: 'live',
    })
    expect(view.email.provider).toBe('web3forms')
    expect(view.payments.provider).toBe('mock')
    expect(view.notifications.provider).toBe('mock')
  })

  it('refuses to put Web3Forms back on mock', async () => {
    const email = await saveIntegrationSectionMode({ section: 'email', mode: 'mock', actor: 'test' })
    expect(email).toEqual({ ok: false, code: 'live-only' })
    const view = await getIntegrationAdminView()
    expect(view.modes.email).toBe('live')
  })

  it('blocks a switchable section from going live until it has its keys', async () => {
    const result = await saveIntegrationSectionMode({ section: 'payments', mode: 'live', actor: 'test' })
    expect(result.ok).toBe(false)
    expect(result.code).toBe('mode-blocked')
    expect(result.fields).toEqual(['keyId', 'keySecret', 'webhookSecret'])
    expect((await getIntegrationAdminView()).payments.provider).toBe('mock')
  })

  it('blocks notifications live without a WABA id or valid field values', async () => {
    await saveIntegrationSection({
      section: 'notifications',
      values: { adminPhone: '+919999999999', token: 'wa_token', phoneId: 'wa_phone' },
      actor: 'test',
    })
    const missingWaba = await saveIntegrationSectionMode({
      section: 'notifications',
      mode: 'live',
      actor: 'test',
    })
    expect(missingWaba).toEqual({ ok: false, code: 'mode-blocked', fields: ['businessAccountId'] })

    integrationSettings.notifications = {
      ...integrationSettings.notifications,
      businessAccountId: 'waba_1',
      adminPhone: 'not-a-phone',
    }
    const badPhone = await saveIntegrationSectionMode({
      section: 'notifications',
      mode: 'live',
      actor: 'test',
    })
    expect(badPhone).toEqual({ ok: false, code: 'invalid-phone', fields: ['adminPhone'] })

    await saveIntegrationSection({
      section: 'notifications',
      values: { adminPhone: '+919999999999', businessAccountId: 'waba_1' },
      actor: 'test',
    })
    const ok = await saveIntegrationSectionMode({ section: 'notifications', mode: 'live', actor: 'test' })
    expect(ok.ok).toBe(true)
    expect((await getIntegrationAdminView()).notifications.provider).toBe('whatsapp')
  })
})
