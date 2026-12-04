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
  integrationSettings.media = {}
  integrationSettings.email = {}
  integrationSettings.updatedAt = null
  integrationSettings.updatedBy = null
}

const requiredLiveKeys = [
  ['payments', { keyId: 'rzp_test_key', keySecret: 'rzp_test_secret', webhookSecret: 'rzp_test_hook' }],
  ['notifications', { adminPhone: '+919999999999', token: 'wa_token', phoneId: 'wa_phone' }],
  ['media', { privateKey: 'ik_private', urlEndpoint: 'https://ik.imagekit.io/saif' }],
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
      section: 'media',
      values: { privateKey: 'ik_private' },
      actor: 'test',
    })
    await saveIntegrationSection({
      section: 'media',
      values: { publicKey: 'ik_public', clearSecrets: ['privateKey'] },
      actor: 'test',
    })
    const view = await getIntegrationAdminView()
    expect(view.media.privateKey).toEqual({ set: false, source: 'none', value: '' })
  })
})

describe('provider keys are database-only', () => {
  const envKeys = {
    RAZORPAY_KEY_ID: 'rzp_test_env_should_be_ignored',
    RAZORPAY_KEY_SECRET: 'env-secret-should-be-ignored',
    RAZORPAY_WEBHOOK_SECRET: 'env-hook-should-be-ignored',
    WHATSAPP_TOKEN: 'env-wa-token-should-be-ignored',
    WHATSAPP_PHONE_ID: 'env-wa-phone-should-be-ignored',
    IMAGEKIT_PRIVATE_KEY: 'env-ik-private-should-be-ignored',
    IMAGEKIT_URL_ENDPOINT: 'https://env.imagekit.io/ignored',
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
    expect(config.media.privateKey).toBe('')
    expect(config.media.urlEndpoint).toBe('')
    expect(config.email.accessKey).toBe('')

    const view = await getIntegrationAdminView()
    expect(view.payments.keySecret.value).toBe('')
    expect(view.media.privateKey.value).toBe('')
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
        'privateKey',
        'urlEndpoint',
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
      media: 'live',
      email: 'live',
    })
    expect(view.payments.provider).toBe('razorpay')
    expect(view.notifications.provider).toBe('whatsapp')
    expect(view.media.provider).toBe('imagekit')
    expect(view.email.provider).toBe('web3forms')

    const back = await saveIntegrationMode({ mode: 'mock', actor: 'test' })
    expect(back.ok).toBe(true)
    const after = await getIntegrationAdminView()
    expect(after.payments.provider).toBe('mock')
    expect(after.modes).toEqual({
      payments: 'mock',
      notifications: 'mock',
      media: 'live',
      email: 'live',
    })
    expect(after.media.provider).toBe('imagekit')
    expect(after.email.provider).toBe('web3forms')
  })

  it('keeps ImageKit and Web3Forms live while payments stay mock', async () => {
    await fillLiveKeys()
    const result = await saveIntegrationSectionMode({ section: 'media', mode: 'live', actor: 'test' })
    expect(result.ok).toBe(true)
    const view = await getIntegrationAdminView()
    expect(view.modes).toEqual({
      payments: 'mock',
      notifications: 'mock',
      media: 'live',
      email: 'live',
    })
    expect(view.media.provider).toBe('imagekit')
    expect(view.email.provider).toBe('web3forms')
    expect(view.payments.provider).toBe('mock')
    expect(view.notifications.provider).toBe('mock')
  })

  it('refuses to put ImageKit or Web3Forms back on mock', async () => {
    const media = await saveIntegrationSectionMode({ section: 'media', mode: 'mock', actor: 'test' })
    expect(media).toEqual({ ok: false, code: 'live-only' })
    const email = await saveIntegrationSectionMode({ section: 'email', mode: 'mock', actor: 'test' })
    expect(email).toEqual({ ok: false, code: 'live-only' })
    const view = await getIntegrationAdminView()
    expect(view.modes.media).toBe('live')
    expect(view.modes.email).toBe('live')
  })

  it('blocks a switchable section from going live until it has its keys', async () => {
    const result = await saveIntegrationSectionMode({ section: 'payments', mode: 'live', actor: 'test' })
    expect(result.ok).toBe(false)
    expect(result.code).toBe('mode-blocked')
    expect(result.fields).toEqual(['keyId', 'keySecret', 'webhookSecret'])
    expect((await getIntegrationAdminView()).payments.provider).toBe('mock')
  })
})
