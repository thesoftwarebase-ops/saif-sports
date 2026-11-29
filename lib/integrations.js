import 'server-only'
import { getDb } from './db.js'
import { decryptSecret, encryptSecret, vaultDedicated, vaultReady } from './vault.js'
import { integrationSettings } from '@/data/mock/integrations.js'

/*
 * Integration settings (server-only).
 *
 * The Super-Admin screen stores provider choices and API keys in one
 * singleton: `integrationSettings/_id=integrations`. Non-secret values are
 * plain; secrets are encrypted with `lib/vault.js` before they touch the
 * database. The Super-Admin view intentionally receives the decrypted values
 * so the owner can verify every saved key.
 *
 * The database is the only source of provider keys. There is no environment
 * fallback; blank secret fields keep the saved value, and an explicit clear
 * removes it.
 */

const PAYMENTS = 'payments'
const NOTIFICATIONS = 'notifications'
const MEDIA = 'media'
const EMAIL = 'email'

function defaultConfig() {
  return {
    mode: 'mock',
    payments: { provider: 'mock', keyId: '', keySecret: '', webhookSecret: '', webhookUrl: '' },
    notifications: {
      provider: 'mock',
      adminPhone: '',
      token: '',
      phoneId: '',
      businessAccountId: '',
      otpTemplate: 'saif_otp',
      confirmationTemplate: 'saif_booking_confirmation',
      otpExpiryMinutes: 10,
    },
    media: { provider: 'mock', publicKey: '', privateKey: '', urlEndpoint: '' },
    email: { provider: 'mock', accessKey: '', toEmail: '' },
  }
}

function plain(stored, fallback) {
  return typeof stored === 'string' && stored.trim() ? stored.trim() : fallback ?? ''
}

function secret(stored, fallback) {
  if (typeof stored !== 'string' || !stored) return fallback ?? ''
  // Mock saves are memory-only and never leave this process.
  if (process.env.DATA_PROVIDER !== 'atlas') return stored
  return decryptSecret(stored) ?? fallback ?? ''
}

function secretState(stored) {
  if (typeof stored !== 'string' || !stored) return { set: false, source: 'none', value: '' }
  return { set: true, source: 'saved', value: secret(stored, '') }
}

function configFromStored(doc, fallback = defaultConfig()) {
  const p = doc?.payments ?? {}
  const n = doc?.notifications ?? {}
  const m = doc?.media ?? {}
  const e = doc?.email ?? {}
  const mode = doc?.mode === 'live' ? 'live' : fallback.mode
  return {
    mode,
    payments: {
      provider: mode === 'live' ? 'razorpay' : 'mock',
      keyId: plain(p.keyId, fallback.payments.keyId),
      keySecret: secret(p.keySecret, fallback.payments.keySecret),
      webhookSecret: secret(p.webhookSecret, fallback.payments.webhookSecret),
      webhookUrl: plain(p.webhookUrl, fallback.payments.webhookUrl),
    },
    notifications: {
      provider: mode === 'live' ? 'whatsapp' : 'mock',
      adminPhone: plain(n.adminPhone, fallback.notifications.adminPhone),
      token: secret(n.token, fallback.notifications.token),
      phoneId: plain(n.phoneId, fallback.notifications.phoneId),
      businessAccountId: plain(n.businessAccountId, fallback.notifications.businessAccountId),
      otpTemplate: plain(n.otpTemplate, fallback.notifications.otpTemplate),
      confirmationTemplate: plain(n.confirmationTemplate, fallback.notifications.confirmationTemplate),
      otpExpiryMinutes: Number(n.otpExpiryMinutes ?? fallback.notifications.otpExpiryMinutes),
    },
    media: {
      provider: mode === 'live' ? 'imagekit' : 'mock',
      publicKey: plain(m.publicKey, fallback.media.publicKey),
      privateKey: secret(m.privateKey, fallback.media.privateKey),
      urlEndpoint: plain(m.urlEndpoint, fallback.media.urlEndpoint),
    },
    email: {
      provider: mode === 'live' ? 'web3forms' : 'mock',
      accessKey: secret(e.accessKey, fallback.email.accessKey),
      toEmail: plain(e.toEmail, fallback.email.toEmail),
    },
  }
}

async function storedDoc() {
  if (process.env.DATA_PROVIDER !== 'atlas') return integrationSettings
  const db = await getDb()
  return (await db.collection('integrationSettings').findOne({ _id: 'integrations' })) ?? {}
}

export async function getIntegrationConfig() {
  return configFromStored(await storedDoc())
}

export async function getIntegrationAdminView() {
  const doc = await storedDoc()
  const d = defaultConfig()
  const mode = doc?.mode === 'live' ? 'live' : 'mock'
  const p = doc?.payments ?? {}
  const n = doc?.notifications ?? {}
  const m = doc?.media ?? {}
  const e = doc?.email ?? {}
  const base = (process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000').replace(/\/$/, '')
  let defaultWebhookUrl = `${base}/api/payments/webhook`
  try {
    defaultWebhookUrl = new URL('/api/payments/webhook', base.endsWith('/') ? base : `${base}/`).toString()
  } catch {
    // Keep the plain fallback; a malformed public URL must not break settings.
  }
  const savedWebhookUrl = plain(p.webhookUrl, '')
  const webhookUrl = savedWebhookUrl || defaultWebhookUrl
  return {
    vaultReady: vaultReady(),
    vaultDedicated: vaultDedicated(),
    updatedAtLabel: doc?.updatedAt
      ? new Date(doc.updatedAt).toLocaleString('en-GB', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })
      : null,
    updatedBy: doc?.updatedBy ?? null,
    webhookUrl,
    mode,
    payments: {
      provider: mode === 'live' ? 'razorpay' : 'mock',
      keyId: plain(p.keyId, d.payments.keyId),
      keySecret: secretState(p.keySecret),
      webhookSecret: secretState(p.webhookSecret),
      webhookUrl: savedWebhookUrl,
    },
    notifications: {
      provider: mode === 'live' ? 'whatsapp' : 'mock',
      adminPhone: plain(n.adminPhone, d.notifications.adminPhone),
      token: secretState(n.token),
      phoneId: plain(n.phoneId, d.notifications.phoneId),
      businessAccountId: plain(n.businessAccountId, d.notifications.businessAccountId),
      otpTemplate: plain(n.otpTemplate, d.notifications.otpTemplate),
      confirmationTemplate: plain(n.confirmationTemplate, d.notifications.confirmationTemplate),
      otpExpiryMinutes: Number(n.otpExpiryMinutes ?? d.notifications.otpExpiryMinutes),
    },
    media: {
      provider: mode === 'live' ? 'imagekit' : 'mock',
      publicKey: plain(m.publicKey, d.media.publicKey),
      privateKey: secretState(m.privateKey),
      urlEndpoint: plain(m.urlEndpoint, d.media.urlEndpoint),
    },
    email: {
      provider: mode === 'live' ? 'web3forms' : 'mock',
      accessKey: secretState(e.accessKey),
      toEmail: plain(e.toEmail, d.email.toEmail),
    },
  }
}

function requireFields(fields, values, code = 'missing-keys') {
  const missing = fields.filter((field) => !String(values[field] ?? '').trim())
  return missing.length > 0 ? { ok: false, code, fields: missing } : null
}

function validateSection(section, config) {
  if (section === PAYMENTS) {
    const webhookUrl = String(config.payments.webhookUrl ?? '').trim()
    if (webhookUrl) {
      try {
        const url = new URL(webhookUrl)
        if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('bad protocol')
      } catch {
        return { ok: false, code: 'invalid-webhook-url', fields: ['webhookUrl'] }
      }
    }
    if (config.payments.provider === 'razorpay') {
      const missing = requireFields(['keyId', 'keySecret', 'webhookSecret'], config.payments)
      if (missing) return missing
    }
  }
  if (section === NOTIFICATIONS && config.notifications.provider === 'whatsapp') {
    const missing = requireFields(
      ['adminPhone', 'token', 'phoneId'],
      config.notifications,
    )
    if (missing) return missing
    for (const key of ['otpTemplate', 'confirmationTemplate']) {
      const value = String(config.notifications[key] ?? '')
      if (value && !/^[a-z0-9_]+$/i.test(value)) return { ok: false, code: 'invalid-template', fields: [key] }
    }
    const minutes = Number(config.notifications.otpExpiryMinutes)
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 30) {
      return { ok: false, code: 'invalid-otp-expiry', fields: ['otpExpiryMinutes'] }
    }
  }
  if (section === MEDIA && config.media.provider === 'imagekit') {
    const missing = requireFields(['privateKey', 'urlEndpoint'], config.media)
    if (missing) return missing
    try {
      const url = new URL(config.media.urlEndpoint)
      if (url.protocol !== 'https:') return { ok: false, code: 'invalid-url', fields: ['urlEndpoint'] }
    } catch {
      return { ok: false, code: 'invalid-url', fields: ['urlEndpoint'] }
    }
  }
  if (section === EMAIL && config.email.provider === 'web3forms') {
    const missing = requireFields(['accessKey'], config.email)
    if (missing) return missing
  }
  if (section === EMAIL && String(config.email.toEmail ?? '').trim()) {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(config.email.toEmail)) {
      return { ok: false, code: 'invalid-email', fields: ['toEmail'] }
    }
  }
  return null
}

function nextSection(section, current, values) {
  const next = { ...(current ?? {}) }
  if (section === PAYMENTS) {
    if (values.keyId !== undefined) next.keyId = String(values.keyId).trim()
    if (values.webhookUrl !== undefined) next.webhookUrl = String(values.webhookUrl).trim()
    if (values.keySecret) {
      next.keySecret = process.env.DATA_PROVIDER === 'atlas' ? encryptSecret(values.keySecret) : values.keySecret
    }
    if (values.webhookSecret) {
      next.webhookSecret =
        process.env.DATA_PROVIDER === 'atlas' ? encryptSecret(values.webhookSecret) : values.webhookSecret
    }
    for (const key of values.clearSecrets ?? []) delete next[key === 'keySecret' ? 'keySecret' : 'webhookSecret']
    return next
  }
  if (section === NOTIFICATIONS) {
    next.adminPhone = String(values.adminPhone ?? '').trim()
    next.phoneId = String(values.phoneId ?? '').trim()
    next.businessAccountId = String(values.businessAccountId ?? '').trim()
    next.otpTemplate = String(values.otpTemplate ?? '').trim()
    next.confirmationTemplate = String(values.confirmationTemplate ?? '').trim()
    next.otpExpiryMinutes = Number(values.otpExpiryMinutes ?? 10)
    if (values.token) next.token = process.env.DATA_PROVIDER === 'atlas' ? encryptSecret(values.token) : values.token
    if ((values.clearSecrets ?? []).includes('token')) delete next.token
    return next
  }
  if (section === MEDIA) {
    next.publicKey = String(values.publicKey ?? '').trim()
    next.urlEndpoint = String(values.urlEndpoint ?? '').trim()
    if (values.privateKey) {
      next.privateKey =
        process.env.DATA_PROVIDER === 'atlas' ? encryptSecret(values.privateKey) : values.privateKey
    }
    if ((values.clearSecrets ?? []).includes('privateKey')) delete next.privateKey
    return next
  }
  next.toEmail = String(values.toEmail ?? '').trim()
  if (values.accessKey) {
    next.accessKey = process.env.DATA_PROVIDER === 'atlas' ? encryptSecret(values.accessKey) : values.accessKey
  }
  if ((values.clearSecrets ?? []).includes('accessKey')) delete next.accessKey
  return next
}

export async function saveIntegrationSection({ section, values, actor }) {
  const doc = await storedDoc()
  const next = nextSection(section, doc?.[section], values)
  const candidate = { ...doc, [section]: next }
  const invalid = validateSection(section, configFromStored(candidate))
  if (invalid) return invalid
  const updatedAt = new Date().toISOString()
  const updatedBy = actor ?? null
  if (process.env.DATA_PROVIDER === 'atlas') {
    const db = await getDb()
    await db.collection('integrationSettings').updateOne(
      { _id: 'integrations' },
      { $set: { [section]: next, updatedAt, updatedBy } },
      { upsert: true },
    )
  } else {
    integrationSettings[section] = next
    integrationSettings.updatedAt = updatedAt
    integrationSettings.updatedBy = updatedBy
  }
  return { ok: true, view: await getIntegrationAdminView() }
}

export async function testIntegration(section) {
  const config = await getIntegrationConfig()
  try {
    if (section === PAYMENTS) {
      if (!config.payments.keyId || !config.payments.keySecret) {
        return { ok: false, code: 'missing-keys' }
      }
      const res = await fetch('https://api.razorpay.com/v1/orders?count=1', {
        headers: {
          Authorization: `Basic ${Buffer.from(`${config.payments.keyId}:${config.payments.keySecret}`).toString('base64')}`,
        },
        signal: AbortSignal.timeout(10000),
      })
      return res.ok ? { ok: true } : { ok: false, code: `http-${res.status}` }
    }
    if (section === NOTIFICATIONS) {
      if (!config.notifications.token || !config.notifications.phoneId) return { ok: false, code: 'missing-keys' }
      const res = await fetch(
        `https://graph.facebook.com/v25.0/${encodeURIComponent(config.notifications.phoneId)}?fields=display_phone_number,verified_name`,
        {
          headers: { Authorization: `Bearer ${config.notifications.token}` },
          signal: AbortSignal.timeout(10000),
        },
      )
      return res.ok ? { ok: true } : { ok: false, code: `http-${res.status}` }
    }
    if (section === MEDIA) {
      if (!config.media.privateKey) return { ok: false, code: 'missing-keys' }
      const res = await fetch('https://api.imagekit.io/v1/files?limit=1', {
        headers: {
          Authorization: `Basic ${Buffer.from(`${config.media.privateKey}:`).toString('base64')}`,
        },
        signal: AbortSignal.timeout(10000),
      })
      return res.ok ? { ok: true } : { ok: false, code: `http-${res.status}` }
    }
    return { ok: false, code: 'no-test' }
  } catch {
    return { ok: false, code: 'network' }
  }
}
