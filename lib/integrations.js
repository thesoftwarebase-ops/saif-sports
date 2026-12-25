import 'server-only'
import crypto from 'node:crypto'
import { getDb } from './db.js'
import { decryptSecret, encryptSecret, vaultDedicated, vaultReady } from './vault.js'
import { normalizePhone } from './phone.js'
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
const EMAIL = 'email'
const SECTION_KEYS = [PAYMENTS, NOTIFICATIONS, EMAIL]

const NOTIFY_DEFAULTS = {
  adminPhone: '',
  token: '',
  phoneId: '',
  businessAccountId: '',
  otpTemplate: 'saif_otp',
  confirmationTemplate: 'saif_booking_confirmation',
  templateLanguage: 'en_US',
  otpExpiryMinutes: 10,
}

const TEMPLATE_NAME_RE = /^[a-z0-9_]+$/i
const TEMPLATE_LANGUAGE_RE = /^[a-z]{2,3}(_[a-z]{2})?$/i

function defaultConfig() {
  return {
    mode: 'mock',
    modes: { payments: 'mock', notifications: 'mock', email: 'mock' },
    payments: { provider: 'mock', keyId: '', keySecret: '', webhookSecret: '', webhookUrl: '' },
    notifications: { provider: 'mock', ...NOTIFY_DEFAULTS },
    email: { provider: 'mock', accessKey: '', toEmail: '' },
  }
}

function normalizeTemplateLanguage(value) {
  const text = String(value ?? '').trim() || NOTIFY_DEFAULTS.templateLanguage
  const [lang, region, ...rest] = text.split('_')
  if (!lang || rest.length > 0) return text
  if (!region) return lang.toLowerCase()
  return `${lang.toLowerCase()}_${region.toUpperCase()}`
}

function parseExpiryMinutes(value, fallback = NOTIFY_DEFAULTS.otpExpiryMinutes) {
  if (value === undefined || value === null || value === '') return fallback
  return Number(value)
}

function storedExpiryMinutes(value, fallback = NOTIFY_DEFAULTS.otpExpiryMinutes) {
  const parsed = parseExpiryMinutes(value, fallback)
  return Number.isFinite(parsed) ? parsed : fallback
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

function resolveModes(doc, fallback = defaultConfig()) {
  const legacy = doc?.mode === 'live' ? 'live' : doc?.mode === 'mock' ? 'mock' : fallback.mode
  const raw = doc?.modes && typeof doc.modes === 'object' ? doc.modes : {}
  return {
    payments: raw.payments === 'live' || raw.payments === 'mock' ? raw.payments : fallback.modes?.payments ?? legacy,
    notifications:
      raw.notifications === 'live' || raw.notifications === 'mock'
        ? raw.notifications
        : fallback.modes?.notifications ?? legacy,
    // Web3Forms is a production-only service: there is no mock adapter to
    // fall back to, so its mode is always live.
    email: 'live',
  }
}

function summaryMode(modes) {
  return SECTION_KEYS.every((section) => modes[section] === 'live') ? 'live' : 'mock'
}

function configFromStored(doc, fallback = defaultConfig()) {
  const p = doc?.payments ?? {}
  const n = doc?.notifications ?? {}
  const e = doc?.email ?? {}
  const modes = resolveModes(doc, fallback)
  const mode = summaryMode(modes)
  return {
    mode,
    modes,
    payments: {
      provider: modes.payments === 'live' ? 'razorpay' : 'mock',
      keyId: plain(p.keyId, fallback.payments.keyId),
      keySecret: secret(p.keySecret, fallback.payments.keySecret),
      webhookSecret: secret(p.webhookSecret, fallback.payments.webhookSecret),
      webhookUrl: plain(p.webhookUrl, fallback.payments.webhookUrl),
    },
    notifications: {
      provider: modes.notifications === 'live' ? 'whatsapp' : 'mock',
      adminPhone: plain(n.adminPhone, NOTIFY_DEFAULTS.adminPhone),
      token: secret(n.token, NOTIFY_DEFAULTS.token),
      phoneId: plain(n.phoneId, NOTIFY_DEFAULTS.phoneId),
      businessAccountId: plain(n.businessAccountId, NOTIFY_DEFAULTS.businessAccountId),
      otpTemplate: plain(n.otpTemplate, NOTIFY_DEFAULTS.otpTemplate),
      confirmationTemplate: plain(n.confirmationTemplate, NOTIFY_DEFAULTS.confirmationTemplate),
      templateLanguage: normalizeTemplateLanguage(plain(n.templateLanguage, NOTIFY_DEFAULTS.templateLanguage)),
      otpExpiryMinutes: storedExpiryMinutes(n.otpExpiryMinutes, fallback.notifications.otpExpiryMinutes),
    },
    email: {
      provider: modes.email === 'live' ? 'web3forms' : 'mock',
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
  const modes = resolveModes(doc, d)
  const mode = summaryMode(modes)
  const p = doc?.payments ?? {}
  const n = doc?.notifications ?? {}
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
    modes,
    environment: {
      dataProvider: process.env.DATA_PROVIDER === 'atlas' ? 'atlas' : 'mock',
      nodeEnv: process.env.NODE_ENV ?? 'development',
      appUrl: base,
    },
    payments: {
      provider: modes.payments === 'live' ? 'razorpay' : 'mock',
      keyId: plain(p.keyId, d.payments.keyId),
      keySecret: secretState(p.keySecret),
      webhookSecret: secretState(p.webhookSecret),
      webhookUrl: savedWebhookUrl,
    },
    notifications: {
      provider: modes.notifications === 'live' ? 'whatsapp' : 'mock',
      adminPhone: plain(n.adminPhone, d.notifications.adminPhone),
      token: secretState(n.token),
      phoneId: plain(n.phoneId, d.notifications.phoneId),
      businessAccountId: plain(n.businessAccountId, d.notifications.businessAccountId),
      otpTemplate: plain(n.otpTemplate, d.notifications.otpTemplate),
      confirmationTemplate: plain(n.confirmationTemplate, d.notifications.confirmationTemplate),
      templateLanguage: normalizeTemplateLanguage(plain(n.templateLanguage, d.notifications.templateLanguage)),
      otpExpiryMinutes: storedExpiryMinutes(n.otpExpiryMinutes, d.notifications.otpExpiryMinutes),
    },
    email: {
      provider: modes.email === 'live' ? 'web3forms' : 'mock',
      accessKey: secretState(e.accessKey),
      toEmail: plain(e.toEmail, d.email.toEmail),
    },
  }
}

function requireFields(fields, values, code = 'missing-keys') {
  const missing = fields.filter((field) => !String(values[field] ?? '').trim())
  return missing.length > 0 ? { ok: false, code, fields: missing } : null
}

function validateNotificationFields(notifications) {
  const adminPhone = String(notifications.adminPhone ?? '').trim()
  if (adminPhone && !normalizePhone(adminPhone)) {
    return { ok: false, code: 'invalid-phone', fields: ['adminPhone'] }
  }
  for (const key of ['otpTemplate', 'confirmationTemplate']) {
    const value = String(notifications[key] ?? '').trim()
    if (!TEMPLATE_NAME_RE.test(value)) return { ok: false, code: 'invalid-template', fields: [key] }
  }
  const language = String(notifications.templateLanguage ?? '').trim()
  if (!TEMPLATE_LANGUAGE_RE.test(language)) {
    return { ok: false, code: 'invalid-template-language', fields: ['templateLanguage'] }
  }
  const minutes = Number(notifications.otpExpiryMinutes)
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 30) {
    return { ok: false, code: 'invalid-otp-expiry', fields: ['otpExpiryMinutes'] }
  }
  return null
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
  if (section === NOTIFICATIONS) {
    if (config.notifications.provider === 'whatsapp') {
      const missing = requireFields(
        ['adminPhone', 'token', 'phoneId', 'businessAccountId'],
        config.notifications,
      )
      if (missing) return missing
    }
    const invalid = validateNotificationFields(config.notifications)
    if (invalid) return invalid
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

/**
 * Validate a section as if it were switched to Live, without changing the
 * stored mode. Used by the Mock/Live gate so Live cannot be enabled with
 * missing keys or malformed phone/template/language/expiry values.
 */
export function validateSectionForLive(section, config) {
  return validateSection(section, {
    ...config,
    payments: { ...config.payments, provider: 'razorpay' },
    notifications: { ...config.notifications, provider: 'whatsapp' },
    email: { ...config.email, provider: 'web3forms' },
  })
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
    if (values.adminPhone !== undefined) next.adminPhone = String(values.adminPhone).trim()
    if (values.phoneId !== undefined) next.phoneId = String(values.phoneId).trim()
    if (values.businessAccountId !== undefined) next.businessAccountId = String(values.businessAccountId).trim()
    if (values.otpTemplate !== undefined) {
      next.otpTemplate = String(values.otpTemplate).trim() || NOTIFY_DEFAULTS.otpTemplate
    }
    if (values.confirmationTemplate !== undefined) {
      next.confirmationTemplate = String(values.confirmationTemplate).trim() || NOTIFY_DEFAULTS.confirmationTemplate
    }
    if (values.templateLanguage !== undefined) next.templateLanguage = normalizeTemplateLanguage(values.templateLanguage)
    if (values.otpExpiryMinutes !== undefined) {
      next.otpExpiryMinutes = parseExpiryMinutes(values.otpExpiryMinutes)
    }
    if (values.token) next.token = process.env.DATA_PROVIDER === 'atlas' ? encryptSecret(values.token) : values.token
    if ((values.clearSecrets ?? []).includes('token')) delete next.token
    return next
  }
  if (values.toEmail !== undefined) next.toEmail = String(values.toEmail).trim()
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

async function providerDetail(res) {
  const text = await res.text().catch(() => '')
  if (!text) return ''
  let detail = text
  try {
    const json = JSON.parse(text)
    detail =
      json?.error?.description ??
      json?.error?.message ??
      json?.message ??
      json?.errors?.[0]?.message ??
      (typeof json?.error === 'string' ? json.error : '') ??
      text
  } catch {
    // Plain-text provider errors are already usable.
  }
  return String(detail).replace(/\s+/g, ' ').trim().slice(0, 240)
}

function textValue(value) {
  if (value === undefined || value === null) return ''
  return String(value).trim()
}

/**
 * Overlay the values currently typed in the Super-Admin form on top of the
 * saved config for a test run only. Nothing here is persisted; secrets are
 * used server-side and never returned.
 */
function testConfigWithValues(config, section, values) {
  const next = {
    ...config,
    payments: { ...config.payments },
    notifications: { ...config.notifications },
    email: { ...config.email },
  }
  const v = /** @type {Record<string, unknown>} */ (values ?? {})
  const clear = Array.isArray(v.clearSecrets) ? v.clearSecrets.map(String) : []

  if (section === PAYMENTS) {
    if (v.keyId !== undefined) next.payments.keyId = textValue(v.keyId)
    if (v.webhookUrl !== undefined) next.payments.webhookUrl = textValue(v.webhookUrl)
    if (textValue(v.keySecret)) next.payments.keySecret = String(v.keySecret)
    if (textValue(v.webhookSecret)) next.payments.webhookSecret = String(v.webhookSecret)
    if (clear.includes('keySecret')) next.payments.keySecret = ''
    if (clear.includes('webhookSecret')) next.payments.webhookSecret = ''
  } else if (section === NOTIFICATIONS) {
    if (v.adminPhone !== undefined) next.notifications.adminPhone = textValue(v.adminPhone)
    if (v.phoneId !== undefined) next.notifications.phoneId = textValue(v.phoneId)
    if (v.businessAccountId !== undefined) next.notifications.businessAccountId = textValue(v.businessAccountId)
    if (v.otpTemplate !== undefined) {
      next.notifications.otpTemplate = textValue(v.otpTemplate) || NOTIFY_DEFAULTS.otpTemplate
    }
    if (v.confirmationTemplate !== undefined) {
      next.notifications.confirmationTemplate = textValue(v.confirmationTemplate) || NOTIFY_DEFAULTS.confirmationTemplate
    }
    if (v.templateLanguage !== undefined) next.notifications.templateLanguage = normalizeTemplateLanguage(v.templateLanguage)
    if (v.otpExpiryMinutes !== undefined) next.notifications.otpExpiryMinutes = parseExpiryMinutes(v.otpExpiryMinutes)
    if (textValue(v.token)) next.notifications.token = String(v.token)
    if (clear.includes('token')) next.notifications.token = ''
  } else {
    if (v.toEmail !== undefined) next.email.toEmail = textValue(v.toEmail)
    if (textValue(v.accessKey)) next.email.accessKey = String(v.accessKey)
    if (clear.includes('accessKey')) next.email.accessKey = ''
  }
  return next
}

function maskPublicKey(value) {
  const key = textValue(value)
  if (!key) return ''
  if (key.length <= 12) return key
  return `${key.slice(0, 8)}…${key.slice(-4)}`
}

function keyMode(keyId) {
  if (keyId.startsWith('rzp_test_')) return 'test'
  if (keyId.startsWith('rzp_live_')) return 'live'
  return 'unknown'
}

function checkRow(id, label, level, detail, extra = {}) {
  return {
    id,
    label,
    ok: level !== 'fail',
    level,
    detail,
    ...extra,
  }
}

async function probeWebhook(url, secret) {
  const event = JSON.stringify({
    event: 'payment.authorized',
    payload: { payment: { entity: { id: 'pay_probe', order_id: 'order_probe' } } },
  })
  const signature = crypto.createHmac('sha256', secret).update(event).digest('hex')
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-razorpay-signature': signature,
      'x-saif-integration-probe': '1',
    },
    body: event,
    signal: AbortSignal.timeout(10000),
  })
  const data = await res.json().catch(() => null)
  return { res, data }
}

function normalizeWebhookUrl(value) {
  try {
    const url = new URL(textValue(value))
    url.hash = ''
    return url.toString().replace(/\/$/, '')
  } catch {
    return textValue(value).replace(/\/$/, '')
  }
}

async function listRazorpayWebhooks(keyId, keySecret) {
  const res = await fetch('https://api.razorpay.com/v1/webhooks', {
    headers: {
      Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`,
    },
    signal: AbortSignal.timeout(10000),
  })
  if (!res.ok) {
    return { ok: false, status: res.status, detail: (await providerDetail(res)) || `HTTP ${res.status}` }
  }
  const data = await res.json().catch(() => null)
  return { ok: true, items: Array.isArray(data?.items) ? data.items : [] }
}

function webhookSignatureMatches(rawBody, signature, secret) {
  if (!rawBody || !signature || !secret) return false
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex')
  if (expected.length !== signature.length) return false
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature))
}

function templateCheck(key, row) {
  const issues = []
  let code = null
  const category = String(row.category ?? '').toUpperCase()
  const expectedCategory = key === 'otpTemplate' ? 'AUTHENTICATION' : 'UTILITY'
  if (category !== expectedCategory) {
    issues.push(`category ${category || 'missing'} (expected ${expectedCategory})`)
    code ||= 'template-category'
  }
  const components = Array.isArray(row.components) ? row.components : []
  const body = components.find((c) => String(c?.type).toUpperCase() === 'BODY')
  const bodyText = String(body?.text ?? '')
  const placeholders = [...bodyText.matchAll(/\{\{\s*(\d+)\s*\}\}/g)].map((m) => Number(m[1]))
  const count = placeholders.length
  const expected = key === 'otpTemplate' ? 1 : 6
  const sequential =
    count === expected &&
    new Set(placeholders).size === expected &&
    placeholders.every((n) => Number.isInteger(n) && n >= 1 && n <= expected)
  if (!sequential) {
    issues.push(
      count === expected
        ? `body params must use {{1}}..{{${expected}}} once each`
        : `body params ${count}/${expected}`,
    )
    code ||= 'template-params'
  }
  const buttonsComp = components.find((c) => String(c?.type).toUpperCase() === 'BUTTONS')
  const buttons = Array.isArray(buttonsComp?.buttons) ? buttonsComp.buttons : []
  if (key === 'otpTemplate') {
    const first = buttons[0]
    const type = String(first?.type ?? '').toUpperCase()
    const otpType = String(first?.otp_type ?? '').toUpperCase()
    const url = String(first?.url ?? '')
    const isOtpButton =
      (type === 'OTP' && ['COPY_CODE', 'ONE_TAP', 'ZERO_TAP', ''].includes(otpType)) ||
      ['COPY_CODE', 'ONE_TAP', 'ZERO_TAP'].includes(otpType) ||
      (type === 'URL' &&
        (String(first?.sub_type ?? '').toLowerCase() === 'url' || /\{\{\s*1\s*\}\}/.test(url) || url.length > 0))
    if (!isOtpButton) {
      issues.push('missing copy-code/OTP button at index 0')
      code ||= 'template-button'
    }
  } else {
    const variableButton = buttons.find((b) => /\{\{\s*\d+\s*\}\}/.test(`${b?.url ?? ''} ${b?.text ?? ''}`))
    if (variableButton) {
      issues.push('button has a variable parameter not sent by the app')
      code ||= 'template-button'
    }
  }
  return { ok: issues.length === 0, code, issues, category, count, expected }
}

/**
 * Structured integration test. `values` lets the settings screen test the
 * keys currently typed, not only the saved copy. Each check names exactly
 * which credential was exercised; secret values never leave the server.
 */
export async function testIntegration(section, { values = {} } = {}) {
  const saved = await getIntegrationConfig()
  const config = testConfigWithValues(saved, section, values)
  /** @type {Array<ReturnType<typeof checkRow>>} */
  const checks = []
  const add = (id, label, level, detail, extra = {}) => {
    checks.push(checkRow(id, label, level, detail, extra))
  }
  const finish = () => {
    const failed = checks.filter((c) => c.level === 'fail')
    const warnings = checks.filter((c) => c.level === 'warn')
    const passed = checks.filter((c) => c.level === 'ok')
    return {
      ok: failed.length === 0,
      level: failed.length > 0 ? 'fail' : warnings.length > 0 ? 'warn' : 'ok',
      code: failed[0]?.code ?? (warnings.length > 0 ? 'warnings' : null),
      status: failed[0]?.status,
      message:
        failed.length > 0
          ? failed[0].detail
          : warnings.length > 0
            ? `${passed.length} checks passed; ${warnings.length} warning${warnings.length === 1 ? '' : 's'}.`
            : `All ${checks.length} checks passed.`,
      checks,
      summary: {
        passed: passed.length,
        warnings: warnings.length,
        failed: failed.length,
        total: checks.length,
      },
    }
  }

  const mode = config.modes[section] ?? 'mock'
  const dataProvider = process.env.DATA_PROVIDER === 'atlas' ? 'Atlas (production data)' : 'Mock data'
  add(
    'environment',
    'Environment',
    'ok',
    `${dataProvider} · ${process.env.NODE_ENV ?? 'development'} · ${section}: ${mode}`,
  )

  try {
    if (section === PAYMENTS) {
      const p = config.payments
      add(
        'mode',
        'Payments mode',
        mode === 'live' ? 'ok' : 'warn',
        mode === 'live' ? 'Live (Razorpay)' : 'Mock. Saved keys are tested but not used until Live.',
      )
      add(
        'key-id',
        'Razorpay Key ID',
        p.keyId ? 'ok' : 'fail',
        p.keyId ? `${maskPublicKey(p.keyId)} · ${keyMode(p.keyId)} key` : 'Missing',
        p.keyId ? {} : { code: 'missing-keys' },
      )
      add(
        'key-secret',
        'Razorpay Key Secret',
        p.keySecret ? 'ok' : 'fail',
        p.keySecret ? 'Saved or typed · used server-side, never returned' : 'Missing',
        p.keySecret ? {} : { code: 'missing-keys' },
      )

      if (p.keyId && p.keySecret) {
        const started = Date.now()
        const res = await fetch('https://api.razorpay.com/v1/orders?count=1', {
          headers: {
            Authorization: `Basic ${Buffer.from(`${p.keyId}:${p.keySecret}`).toString('base64')}`,
          },
          signal: AbortSignal.timeout(10000),
        })
        if (!res.ok) {
          add('api', 'Razorpay API', 'fail', (await providerDetail(res)) || `HTTP ${res.status}`, {
            code: `http-${res.status}`,
            status: res.status,
          })
        } else {
          add('api', 'Razorpay API', 'ok', `Authenticated · HTTP 200 · ${Date.now() - started} ms`)
          const kind = keyMode(p.keyId)
          if (kind === 'test') {
            add(
              'key-mode',
              'Key mode',
              'warn',
              'Test key: Checkout opens Razorpay test mode; no real money moves.',
            )
          } else if (kind === 'live') {
            add('key-mode', 'Key mode', 'ok', 'Live key: Checkout can collect real money.')
          } else {
            add('key-mode', 'Key mode', 'warn', 'Unrecognised key prefix; expected rzp_test_… or rzp_live_….')
          }
        }
      }

      let razorpayHook = null
      if (p.keyId && p.keySecret) {
        const hooks = await listRazorpayWebhooks(p.keyId, p.keySecret)
        if (!hooks.ok) {
          add('razorpay-webhook', 'Razorpay webhook config', 'fail', hooks.detail, {
            code: `http-${hooks.status}`,
            status: hooks.status,
          })
        } else if (hooks.items.length === 0) {
          add('razorpay-webhook', 'Razorpay webhook config', 'fail', 'No webhook is configured in Razorpay.', {
            code: 'webhook-missing',
          })
        } else {
          const expected = normalizeWebhookUrl(p.webhookUrl)
          const match = hooks.items.find((w) => normalizeWebhookUrl(w.url) === expected)
          if (!match) {
            add(
              'razorpay-webhook',
              'Razorpay webhook destination',
              'fail',
              `Razorpay sends webhooks to ${hooks.items.map((w) => w.url).join(', ')}. Expected ${p.webhookUrl || '(missing)'}. Fix the URL in Razorpay → Account & Settings → Webhooks.`,
              { code: 'webhook-url-mismatch' },
            )
          } else {
            razorpayHook = match
            add(
              'razorpay-webhook',
              'Razorpay webhook destination',
              'ok',
              `${match.url} · matches this app`,
            )
            const disabled = match.active === false || Boolean(match.disabled_at)
            add(
              'razorpay-webhook-active',
              'Webhook active',
              disabled ? 'fail' : 'ok',
              disabled ? 'This webhook is disabled in Razorpay.' : 'Enabled',
              disabled ? { code: 'webhook-disabled' } : {},
            )
            const events = match.events ?? {}
            const required = ['payment.captured', 'payment.failed']
            const missing = required.filter((name) => events[name] !== true)
            add(
              'razorpay-webhook-events',
              'Webhook events',
              missing.length > 0 ? 'fail' : 'ok',
              missing.length > 0
                ? `Missing: ${missing.join(', ')}. Enable them in Razorpay.`
                : 'payment.captured + payment.failed subscribed',
              missing.length > 0 ? { code: 'webhook-events-missing' } : {},
            )
            if (events['order.paid'] !== true) {
              add('razorpay-webhook-order-paid', 'order.paid subscription', 'warn', 'Not subscribed (optional).')
            }
            add(
              'razorpay-webhook-secret',
              'Razorpay webhook secret',
              match.secret_exists === false ? 'fail' : match.secret_exists === true ? 'ok' : 'warn',
              match.secret_exists === false
                ? 'No secret is set on the Razorpay webhook. Add one and save the same value here.'
                : match.secret_exists === true
                  ? 'A secret is set in Razorpay. The value itself is not readable via API.'
                  : 'Razorpay did not return the secret state.',
              match.secret_exists === false ? { code: 'webhook-secret-missing' } : {},
            )
          }
        }
      }

      let webhookUrl = null
      if (!p.webhookUrl) {
        add('webhook-url', 'Webhook URL', 'fail', 'Missing', { code: 'missing-keys' })
      } else {
        try {
          const parsed = new URL(p.webhookUrl)
          if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') throw new Error('protocol')
          webhookUrl = parsed
          const local = ['localhost', '127.0.0.1', '0.0.0.0'].includes(parsed.hostname)
          add(
            'webhook-url',
            'Webhook URL',
            local && process.env.NODE_ENV === 'production' ? 'warn' : 'ok',
            `${p.webhookUrl}${local ? ' · local address; Razorpay cannot reach it from the internet' : ''}`,
          )
        } catch {
          add('webhook-url', 'Webhook URL', 'fail', 'Not a valid http(s) URL', { code: 'invalid-webhook-url' })
        }
      }
      add(
        'webhook-secret',
        'Webhook secret',
        p.webhookSecret ? 'ok' : 'fail',
        p.webhookSecret ? 'Saved or typed · used server-side, never returned' : 'Missing',
        p.webhookSecret ? {} : { code: 'missing-keys' },
      )
      if (webhookUrl && p.webhookSecret) {
        try {
          const { res, data } = await probeWebhook(webhookUrl.toString(), p.webhookSecret)
          if (res.ok && data?.ok === true) {
            add(
              'webhook-probe',
              'Webhook probe',
              'ok',
              `Your endpoint accepted the tested secret and returned the webhook JSON (HTTP ${res.status}).`,
            )
          } else if (res.status === 403) {
            add(
              'webhook-probe',
              'Webhook probe',
              'fail',
              'Your endpoint rejected the tested secret (HTTP 403). Save this value here and use the same value in Razorpay.',
              { code: 'webhook-signature' },
            )
          } else if (res.ok) {
            add(
              'webhook-probe',
              'Webhook probe',
              'fail',
              'The URL returned HTTP 200 but not the webhook JSON. It probably points at the wrong page.',
              { code: 'webhook-wrong-url' },
            )
          } else {
            add('webhook-probe', 'Webhook probe', 'fail', `Your endpoint returned HTTP ${res.status}.`, {
              code: `http-${res.status}`,
              status: res.status,
            })
          }
        } catch (error) {
          add(
            'webhook-probe',
            'Webhook probe',
            'fail',
            error instanceof Error && error.name === 'TimeoutError'
              ? 'The webhook endpoint did not respond in time.'
              : 'Could not reach the webhook endpoint.',
            { code: 'network' },
          )
        }
      }

      if (p.webhookSecret) {
        if (process.env.DATA_PROVIDER !== 'atlas') {
          add(
            'webhook-delivery',
            'Latest real Razorpay delivery',
            'warn',
            'Atlas is required to compare a real delivery signature; mock mode cannot prove the dashboard secret.',
          )
        } else {
          try {
            const { getDb } = await import('./db.js')
            const db = await getDb()
            const kind = keyMode(p.keyId)
            const sample = await db.collection('webhookSamples').findOne({ _id: kind })
            const updatedAt = razorpayHook?.updated_at ? Number(razorpayHook.updated_at) * 1000 : 0
            if (!sample) {
              add(
                'webhook-delivery',
                'Latest real Razorpay delivery',
                'fail',
                'No real Razorpay delivery captured yet. Send Razorpay’s Test Webhook (or make one test payment), then test again. This is the only way to prove the dashboard secret.',
                { code: 'webhook-proof-missing' },
              )
            } else if (updatedAt && new Date(sample.receivedAt).getTime() < updatedAt) {
              add(
                'webhook-delivery',
                'Latest real Razorpay delivery',
                'fail',
                'The latest delivery predates the current Razorpay webhook edit. Trigger a fresh Test Webhook, then test again.',
                { code: 'webhook-proof-stale' },
              )
            } else if (webhookSignatureMatches(sample.rawBody, sample.signature, p.webhookSecret)) {
              add(
                'webhook-delivery',
                'Latest real Razorpay delivery',
                'ok',
                `Razorpay’s latest delivery signature matches this secret · ${sample.eventType ?? 'event'}`,
              )
            } else {
              add(
                'webhook-delivery',
                'Latest real Razorpay delivery',
                'fail',
                'The latest real Razorpay delivery was signed with a different secret. Razorpay and this page do not match.',
                { code: 'webhook-secret-mismatch' },
              )
            }
          } catch {
            add(
              'webhook-delivery',
              'Latest real Razorpay delivery',
              'warn',
              'Could not read the latest delivery sample.',
            )
          }
        }
      }

      return finish()
    }

    if (section === NOTIFICATIONS) {
      const n = config.notifications
      add(
        'mode',
        'Notifications mode',
        mode === 'live' ? 'ok' : 'warn',
        mode === 'live' ? 'Live (WhatsApp Cloud API)' : 'Mock. Saved credentials are tested but not used until Live.',
      )
      add('token', 'WhatsApp token', n.token ? 'ok' : 'fail', n.token ? 'Saved or typed · used server-side' : 'Missing', n.token ? {} : { code: 'missing-keys' })
      add('phone-id', 'Phone number ID', n.phoneId ? 'ok' : 'fail', n.phoneId || 'Missing', n.phoneId ? {} : { code: 'missing-keys' })
      const adminPhone = String(n.adminPhone ?? '').trim()
      if (!adminPhone) {
        add(
          'admin-phone',
          'Admin phone',
          mode === 'live' ? 'fail' : 'warn',
          'Not set; admin confirmations will have no destination.',
          mode === 'live' ? { code: 'missing-keys' } : {},
        )
      } else if (!normalizePhone(adminPhone)) {
        add('admin-phone', 'Admin phone', 'fail', `“${adminPhone}” is not a valid phone number.`, {
          code: 'invalid-phone',
        })
      } else {
        add('admin-phone', 'Admin phone', 'ok', adminPhone)
      }
      const language = String(n.templateLanguage ?? '').trim() || NOTIFY_DEFAULTS.templateLanguage
      const languageOk = TEMPLATE_LANGUAGE_RE.test(language)
      add(
        'template-language',
        'Template language',
        languageOk ? 'ok' : 'fail',
        languageOk ? language : `“${language}” is not a Meta language code like en_US.`,
        languageOk ? {} : { code: 'invalid-template-language' },
      )
      const expiry = Number(n.otpExpiryMinutes)
      const expiryOk = Number.isInteger(expiry) && expiry >= 1 && expiry <= 30
      add(
        'otp-expiry',
        'OTP expiry',
        expiryOk ? 'ok' : 'fail',
        expiryOk
          ? `${expiry} minute${expiry === 1 ? '' : 's'}`
          : `“${String(n.otpExpiryMinutes)}” is not between 1 and 30 minutes.`,
        expiryOk ? {} : { code: 'invalid-otp-expiry' },
      )
      if (!n.businessAccountId) {
        add(
          'waba',
          'WhatsApp Business Account',
          mode === 'live' ? 'fail' : 'warn',
          'Not set; template checks skipped.',
          mode === 'live' ? { code: 'missing-keys' } : {},
        )
      }

      if (n.token && n.phoneId) {
        const res = await fetch(
          `https://graph.facebook.com/v27.0/${encodeURIComponent(n.phoneId)}?fields=display_phone_number,verified_name,quality_rating`,
          { headers: { Authorization: `Bearer ${n.token}` }, signal: AbortSignal.timeout(10000) },
        )
        if (!res.ok) {
          add('phone', 'Phone number', 'fail', (await providerDetail(res)) || `HTTP ${res.status}`, {
            code: `http-${res.status}`,
            status: res.status,
          })
        } else {
          const data = await res.json().catch(() => null)
          const label = [data?.verified_name, data?.display_phone_number].filter(Boolean).join(' · ')
          add(
            'phone',
            'Phone number',
            'ok',
            `${label || 'Reachable'}${data?.quality_rating ? ` · quality ${data.quality_rating}` : ''}`,
          )
        }
      }

      if (n.token && n.businessAccountId) {
        const waba = await fetch(
          `https://graph.facebook.com/v27.0/${encodeURIComponent(n.businessAccountId)}?fields=name,id`,
          { headers: { Authorization: `Bearer ${n.token}` }, signal: AbortSignal.timeout(10000) },
        )
        if (!waba.ok) {
          add('waba', 'WhatsApp Business Account', 'fail', (await providerDetail(waba)) || `HTTP ${waba.status}`, {
            code: `http-${waba.status}`,
            status: waba.status,
          })
        } else {
          const data = await waba.json().catch(() => null)
          add('waba', 'WhatsApp Business Account', 'ok', data?.name || n.businessAccountId)
          for (const [key, label] of [
            ['otpTemplate', 'OTP template'],
            ['confirmationTemplate', 'Confirmation template'],
          ]) {
            const name = n[key]
            if (!name) {
              add(`${key}-template`, label, 'warn', 'Template name not set.')
              continue
            }
            const template = await fetch(
              `https://graph.facebook.com/v27.0/${encodeURIComponent(n.businessAccountId)}/message_templates?name=${encodeURIComponent(name)}&fields=name,status,language,category,components&limit=50`,
              { headers: { Authorization: `Bearer ${n.token}` }, signal: AbortSignal.timeout(10000) },
            )
            if (!template.ok) {
              add(`${key}-template`, label, 'fail', (await providerDetail(template)) || `HTTP ${template.status}`, {
                code: `http-${template.status}`,
                status: template.status,
              })
              continue
            }
            const body = await template.json().catch(() => null)
            const rows = Array.isArray(body?.data) ? body.data : []
            const row = rows.find((r) => r.language === language) ?? null
            if (!row) {
              add(
                `${key}-template`,
                label,
                'fail',
                `“${name}” (${language}) was not found on this WABA. Found: ${rows.map((r) => `${r.language ?? '?'}:${r.status ?? '?'}`).join(', ') || 'none'}.`,
                { code: 'template-missing' },
              )
            } else if (row.status !== 'APPROVED') {
              add(`${key}-template`, label, 'fail', `“${name}” (${language}) is ${row.status ?? 'not approved'}.`, {
                code: 'template-not-approved',
              })
            } else {
              const checked = templateCheck(key, row)
              add(
                `${key}-template`,
                label,
                checked.ok ? 'ok' : 'fail',
                checked.ok
                  ? `“${name}” · APPROVED · ${language} · ${checked.category} · body params ${checked.count}/${checked.expected}${key === 'otpTemplate' ? ' · OTP button present' : ''}`
                  : `“${name}” · APPROVED · ${language} · ${checked.issues.join(' · ')}`,
                checked.ok ? {} : { code: checked.code },
              )
            }
          }
        }
      }
      return finish()
    }

    if (section === EMAIL) {
      const e = config.email
      add('access-key', 'Web3Forms access key', e.accessKey ? 'ok' : 'fail', e.accessKey ? 'Saved or typed · used in the browser' : 'Missing', e.accessKey ? {} : { code: 'missing-keys' })
      const validEmail = !e.toEmail || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e.toEmail)
      add(
        'to-email',
        'Destination email',
        validEmail ? (e.toEmail ? 'ok' : 'warn') : 'fail',
        e.toEmail || 'Not set; Web3Forms uses the fallback sender address.',
        validEmail ? {} : { code: 'invalid-email' },
      )
      add(
        'browser-path',
        'Delivery path',
        'warn',
        'Web3Forms sends from the visitor browser. Use the Test button to send a real test email.',
      )
      return finish()
    }

    add('section', 'Section', 'fail', 'No automatic test is available for this service.', { code: 'no-test' })
    return finish()
  } catch (error) {
    add(
      'network',
      'Provider request',
      'fail',
      error instanceof Error && error.name === 'TimeoutError'
        ? 'The provider did not respond in time.'
        : 'The provider could not be reached.',
      { code: 'network' },
    )
    return finish()
  }
}
