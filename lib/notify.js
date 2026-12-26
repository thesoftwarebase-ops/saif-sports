/**
 * Notifications adapter (mock-first).
 *
 * Scope is fixed by the brief: (1) phone verification OTPs and
 * (2) booking confirmations to player + admin via Meta template.
 * No other WhatsApp activity. No email invoices.
 *
 * Mock mode → OTPs + confirmations land in the dev inbox (OTP also prints
 *             in the server terminal).
 * Live mode → WhatsApp Cloud API using the keys saved in
 *             /super-admin/settings.
 *
 * WhatsApp activation checklist (no code changes):
 *   1. Access token = system-user token (Business Settings → System users,
 *      assets assigned, business_management + whatsapp_business_messaging +
 *      whatsapp_business_management). Temp API-Setup tokens die in ~24h.
 *   2. Phone number ID = sender's Phone Number ID (API Setup panel).
 *   3. `saif_otp` (or the saved OTP template) APPROVED in WhatsApp Manager.
 *      Auth templates are created via API/UI; utility templates CANNOT carry
 *      OTP content (review rejects them). Direct Send is NOT a fallback
 *      (auth needs restricted access, utility isn't enabled on new accounts).
 *   4. Recipient must be a verified test recipient (sandbox) and, for
 *      template sends outside the 24h window, reachable by template rules.
 *   5. Choose Live mode in /super-admin/settings. verifyOtp is
 *      channel-blind (checks the stored hash) — endpoints, form, and
 *      register flow work identically on both providers.
 */
import 'server-only'
import crypto from 'node:crypto'
import os from 'node:os'
import path from 'node:path'
import { promises as fsp } from 'node:fs'
import { getIntegrationConfig } from './integrations.js'
import { normalizePhone } from './phone.js'

const GRAPH_VERSION = 'v27.0'
// A code dies after this many wrong guesses, even if the IP limit allows
// more attempts from elsewhere.
const MAX_OTP_ATTEMPTS = 5

function whatsappPhone(raw) {
  const value = String(raw ?? '').trim()
  if (!value) return null
  if (value.startsWith('00')) return whatsappPhone(`+${value.slice(2)}`)
  const normalized = normalizePhone(value)
  if (!normalized) return null
  return normalized
}

function templateLanguage(config) {
  return String(config?.templateLanguage || 'en_US').trim() || 'en_US'
}

function metaError(data) {
  const error = data?.error
  if (!error) return ''
  return [error.code, error.error_subcode, error.error_user_msg || error.message]
    .filter((part) => part !== undefined && part !== null && part !== '')
    .join(' · ')
    .slice(0, 300)
}

function metaMessageId(data) {
  return typeof data?.messages?.[0]?.id === 'string' ? data.messages[0].id : null
}

function metaRetryable(status) {
  return status === 429 || status >= 500
}

function formatDate(iso) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso ?? ''
  const [y, m, d] = iso.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  return dt.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' })
}

function formatTime(start, end) {
  const one = (text) => {
    if (!text || !/^\d{2}:\d{2}$/.test(text)) return text ?? ''
    const [h, m] = text.split(':').map(Number)
    const ap = h >= 12 ? 'PM' : 'AM'
    const hh = h % 12 === 0 ? 12 : h % 12
    return `${String(hh).padStart(2, '0')}:${String(m).padStart(2, '0')} ${ap}`
  }
  if (!start || !end) return one(start)
  return `${one(start)} – ${one(end)}`
}

function formatMoney(paise) {
  if (typeof paise !== 'number' || !Number.isFinite(paise)) return ''
  return `₹${(paise / 100).toLocaleString('en-IN')}`
}

// Dedicated admin alert template. It has its own clear wording and 8
// fields: sport, date, time, total, paid, player name, player phone,
// order ID. The player template stays untouched.
const ADMIN_CONFIRMATION_TEMPLATE = 'saif_admin_alert'

function bookingTime(booking) {
  return (
    booking?.timeLabel ||
    (booking?.slotStart && booking?.slotEnd
      ? formatTime(booking.slotStart, booking.slotEnd)
      : formatTime(booking?.slotStart, ''))
  )
}

// Player copy: the approved 6-field confirmation template.
function bookingParams(booking) {
  const sport = booking?.sportName ?? booking?.sportSlug ?? ''
  return {
    sport,
    date: formatDate(booking?.date),
    time: bookingTime(booking),
    amount: formatMoney(booking?.amountPaise),
    paid: formatMoney(booking?.paidPaise),
    orderId: booking?.orderId ?? '',
  }
}

// Admin copy: its own template with named, separate fields.
function adminBookingParams(booking) {
  const sport = booking?.sportName ?? booking?.sportSlug ?? ''
  const playerName = typeof booking?.playerName === 'string' ? booking.playerName.trim() : ''
  const playerPhone = typeof booking?.playerPhone === 'string' ? booking.playerPhone.trim() : ''
  return {
    sport,
    date: formatDate(booking?.date),
    time: bookingTime(booking),
    amount: formatMoney(booking?.amountPaise),
    paid: formatMoney(booking?.paidPaise),
    playerName,
    playerPhone,
    orderId: booking?.orderId ?? '',
  }
}

// ── Mock store (dev/test only) ───────────────────────

const mockInbox = []
const mockOtps = new Map()

// The inbox is a dev/test convenience only; getMockInbox refuses production.
// Gating writes keeps a long-running production process from growing an
// unbounded array nothing can read.
function recordMock(entry) {
  if (process.env.NODE_ENV === 'production') return
  mockInbox.push(entry)
}

function pruneOtps(now = Date.now()) {
  for (const [phone, record] of mockOtps) {
    if (!record || !Number.isFinite(record.expiresAt) || now > record.expiresAt) mockOtps.delete(phone)
  }
}

// Dev-only spillover: OTP hashes also land in a temp file so a dev-server
// restart (or HMR) between send and verify doesn't orphan a correct code.
// Production and the live WhatsApp path never touch disk; entries carry
// expiry and are pruned on read. Hashes only — never the code itself.
function otpSpillPath() {
  try {
    return path.join(os.tmpdir(), 'saif-sports-otp.json')
  } catch {
    return null
  }
}

async function readOtpSpill() {
  if (process.env.NODE_ENV === 'production') return {}
  const file = otpSpillPath()
  if (!file) return {}
  try {
    const parsed = JSON.parse(await fsp.readFile(file, 'utf8'))
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

async function spillOtp(phone, record) {
  if (process.env.NODE_ENV === 'production') return
  const file = otpSpillPath()
  if (!file) return
  try {
    const store = await readOtpSpill()
    if (record) store[phone] = record
    else delete store[phone]
    await fsp.writeFile(file, JSON.stringify(store))
  } catch {
    // Ephemeral by design — memory remains the source of truth.
  }
}

function storedOtpRecord(record) {
  if (!record || typeof record !== 'object') return null
  if (typeof record.hash !== 'string' || !Number.isFinite(record.expiresAt)) return null
  return record
}

// A live send that the provider explicitly rejected must not lose a prior,
// still-valid code: put the previous record back (or forget the unsent code
// when there was none). The prior code keeps its original expiry. Skip the
// restore if a newer send or a verification replaced the entry meanwhile.
async function restoreOtp(phone, record, prior) {
  if (mockOtps.get(phone) !== record) return
  const kept = prior && Date.now() <= prior.expiresAt ? prior : null
  if (kept) {
    mockOtps.set(phone, kept)
    await spillOtp(phone, kept)
  } else {
    mockOtps.delete(phone)
    await spillOtp(phone, null)
  }
}

function otpExpiryMs(config) {
  const minutes = Number(config?.otpExpiryMinutes ?? 10)
  return (Number.isFinite(minutes) && minutes > 0 ? minutes : 10) * 60 * 1000
}

// ── Public API ───────────────────────────────────────

export async function sendOtp(phone) {
  let config
  try {
    config = await getIntegrationConfig()
  } catch {
    return { ok: false, provider: 'unknown', reason: 'config' }
  }
  pruneOtps()
  let prior = mockOtps.get(phone) ?? null
  if (!prior) {
    // Dev restart can leave the previous valid code only in the spill file.
    prior = storedOtpRecord((await readOtpSpill())[phone])
  }
  const otp = String(crypto.randomInt(0, 1000000)).padStart(6, '0')
  const hash = crypto.createHash('sha256').update(otp).digest('hex')
  const record = { hash, expiresAt: Date.now() + otpExpiryMs(config.notifications) }
  mockOtps.set(phone, record)
  await spillOtp(phone, record)
  if (config.notifications.provider !== 'whatsapp') {
    recordMock({ to: phone, kind: 'otp', at: new Date().toISOString(), otp })
    if (process.env.NODE_ENV !== 'production') {
      // Dev-only: mock SMS is visible in the server terminal. Never log OTPs live.
      console.log(`[mock-sms] OTP for ${phone}: ${otp}`)
    }
    return { ok: true, provider: 'mock' }
  }
  // Live channel. The new hash is stored above; verifyOtp never knows the
  // channel. Never throws — the route maps { ok:false } to a 503.
  try {
    const sent = await sendWhatsappTemplate(phone, otp, config.notifications)
    recordMock({ to: phone, kind: 'otp', at: new Date().toISOString() })
    if (sent.ok) return { ok: true, provider: 'whatsapp' }
    // Explicit rejection: the new code never reached the player. Restore the
    // previous code if it is still valid, otherwise drop the unsent one.
    await restoreOtp(phone, record, prior)
    return { ok: false, provider: 'whatsapp', reason: sent.reason }
  } catch {
    // Ambiguous network failure: Meta may have delivered the new code, so
    // keep its hash stored for verification.
    return { ok: false, provider: 'whatsapp', reason: 'network' }
  }
}

// Template send per the Cloud API authentication-template schema:
// body carries the OTP, copy-code button carries it again (Meta requires
// the value twice, max 15 chars — our 6-digit code fits).
async function sendWhatsappTemplate(phone, otp, config) {
  const phoneId = config.phoneId
  const token = config.token
  if (!phoneId || !token) return { ok: false, reason: 'missing-keys', retryable: false }
  const to = whatsappPhone(phone)
  if (!to) return { ok: false, reason: 'invalid-phone', retryable: false }
  const templateName = config.otpTemplate || 'saif_otp'
  const res = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${phoneId}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to,
      type: 'template',
      template: {
        name: templateName,
        language: { code: templateLanguage(config) },
        components: [
          { type: 'body', parameters: [{ type: 'text', text: otp }] },
          {
            type: 'button',
            sub_type: 'url',
            index: '0',
            parameters: [{ type: 'text', text: otp }],
          },
        ],
      },
    }),
    signal: AbortSignal.timeout(15000),
  })
  const data = await res.json().catch(() => null)
  if (res.ok) return { ok: true, messageId: metaMessageId(data), retryable: false }
  return {
    ok: false,
    status: res.status,
    reason: `rejected-${data?.error?.code ?? '?'}`,
    error: metaError(data),
    retryable: metaRetryable(res.status),
  }
}

export async function verifyOtp(phone, otp) {
  let record = mockOtps.get(phone) ?? null
  if (!record) {
    // Server restarted after the send — rehydrate from the spill file.
    record = storedOtpRecord((await readOtpSpill())[phone])
    if (record) mockOtps.set(phone, record)
  }
  if (!record) return { ok: false, reason: 'no-otp' }
  if (Date.now() > record.expiresAt) {
    mockOtps.delete(phone)
    await spillOtp(phone, null)
    return { ok: false, reason: 'expired' }
  }
  const expected = Buffer.from(String(record.hash ?? ''), 'hex')
  const actual = crypto.createHash('sha256').update(String(otp ?? '')).digest()
  if (expected.length === 0 || expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
    const attempts = (Number.isInteger(record.attempts) ? record.attempts : 0) + 1
    if (attempts >= MAX_OTP_ATTEMPTS) {
      mockOtps.delete(phone)
      await spillOtp(phone, null)
      return { ok: false, reason: 'attempts' }
    }
    const next = { ...record, attempts }
    mockOtps.set(phone, next)
    await spillOtp(phone, next)
    return { ok: false, reason: 'mismatch' }
  }
  mockOtps.delete(phone)
  await spillOtp(phone, null)
  return { ok: true }
}

export async function sendBookingConfirmation({ playerPhone, adminPhone, booking }) {
  const config = await getIntegrationConfig()
  const playerParams = bookingParams(booking)
  const adminParams = adminBookingParams(booking)
  const template = config.notifications.confirmationTemplate || 'saif_booking_confirmation'
  const adminTemplate = ADMIN_CONFIRMATION_TEMPLATE
  const recipients = []
  for (const [role, raw] of [
    ['player', playerPhone],
    ['admin', adminPhone],
  ]) {
    if (!raw) continue
    const phone = whatsappPhone(raw)
    recipients.push({
      role,
      phone: phone ?? String(raw),
      valid: Boolean(phone),
      reason: phone ? null : 'invalid-phone',
    })
  }
  const entry = {
    to: recipients.map((r) => r.phone),
    roles: recipients.map((r) => r.role),
    kind: 'booking-confirmation',
    template,
    adminTemplate,
    language: templateLanguage(config.notifications),
    params: playerParams,
    adminParams,
    bookingId: booking?.id ?? null,
    at: new Date().toISOString(),
  }
  if (recipients.length === 0) {
    recordMock({ ...entry, results: [] })
    return { ok: false, provider: config.notifications.provider === 'whatsapp' ? 'whatsapp' : 'mock', reason: 'no-recipients', results: [] }
  }
  if (config.notifications.provider !== 'whatsapp') {
    const results = recipients.map((r) => ({ ...r, ok: r.valid, attempts: 0 }))
    recordMock({ ...entry, results })
    return { ok: results.every((r) => r.ok), provider: 'mock', results }
  }

  const results = []
  for (const recipient of recipients) {
    if (!recipient.valid) {
      results.push({ ...recipient, ok: false, attempts: 0, reason: 'invalid-phone' })
      continue
    }
    let attempts = 0
    let last = null
    const isAdmin = recipient.role === 'admin'
    const params = isAdmin ? adminParams : playerParams
    const templateName = isAdmin ? adminTemplate : template
    const values = isAdmin
      ? [params.sport, params.date, params.time, params.amount, params.paid, params.playerName, params.playerPhone, params.orderId]
      : [params.sport, params.date, params.time, params.amount, params.paid, params.orderId]
    while (attempts < 3) {
      attempts += 1
      try {
        last = await sendBookingTemplate(recipient.phone, templateName, values, config.notifications)
      } catch {
        last = { ok: false, reason: 'network', retryable: true }
      }
      if (last.ok || last.retryable === false) break
      if (attempts < 3) await new Promise((r) => setTimeout(r, attempts === 1 ? 300 : 1200))
    }
    results.push({
      ...recipient,
      ok: Boolean(last?.ok),
      attempts,
      messageId: last?.messageId ?? null,
      reason: last?.reason ?? null,
      error: last?.error ?? null,
    })
  }
  recordMock({ ...entry, live: results.map((r) => r.ok), results })
  return { ok: results.every((r) => r.ok), provider: 'whatsapp', results }
}

// Utility-template send for booking confirmations: every param is plain
// booking data (no OTP content — review-safe by construction). The values
// follow the approved template's positional placeholders in order.
async function sendBookingTemplate(phone, template, values, config) {
  const phoneId = config.phoneId
  const token = config.token
  if (!phoneId || !token) return { ok: false, reason: 'missing-keys', retryable: false }
  const to = whatsappPhone(phone)
  if (!to) return { ok: false, reason: 'invalid-phone', retryable: false }
  const text = (v) => (v === null || v === undefined ? '' : String(v))
  const res = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${phoneId}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to,
      type: 'template',
      template: {
        name: template,
        language: { code: templateLanguage(config) },
        components: [
          {
            type: 'body',
            parameters: values.map((v) => ({ type: 'text', text: text(v) })),
          },
        ],
      },
    }),
    signal: AbortSignal.timeout(15000),
  })
  const data = await res.json().catch(() => null)
  if (res.ok) return { ok: true, messageId: metaMessageId(data), retryable: false }
  return {
    ok: false,
    status: res.status,
    reason: `rejected-${data?.error?.code ?? '?'}`,
    error: metaError(data),
    retryable: metaRetryable(res.status),
  }
}

/*
 * Order-level confirmation fan-out. Called with just an order id (from
 * `after()` in the capture routes, so webhooks stay fast-200): resolves
 * the bookings, notifies player + admin side, retries twice, and on
 * total failure writes a failure record + audit entry for staff.
 * Never throws — notifications can never break the money path.
 */
export async function notifyBookingConfirmed({ orderId }) {
  const outcome = { ok: false, attempts: 0 }
  try {
    const { getOrderReceipt, getSports } = await import('@/data/site')
    const receipt = await getOrderReceipt(orderId)
    if (!receipt || receipt.bookings.length === 0) return { ...outcome, reason: 'no-order' }
    // Only the sale order that created these bookings confirms. Balance
    // top-ups and extra-charge orders reuse existing booking ids under a
    // fresh orderId — never resend a confirmation for those.
    const saleBookings = receipt.bookings.filter((b) => b.orderId === orderId)
    if (saleBookings.length === 0) return { ...outcome, reason: 'not-booking-order' }
    const first = saleBookings[0]
    const playerPhone = first.userPhone
    const config = await getIntegrationConfig()
    const adminPhone = (config.notifications.adminPhone ?? '').trim() || null
    const sports = await getSports().catch(() => [])
    const sportName = sports.find((s) => s.slug === first.sportSlug)?.name ?? first.sportSlug
    // A sale can hold several slots on one date: list each distinct range in
    // start-time order while totals sum every slot in the sale.
    const timeLabel = [
      ...new Map(
        saleBookings
          .filter((b) => b.slotStart)
          .map((b) => [`${b.slotStart}|${b.slotEnd ?? ''}`, b]),
      ).values(),
    ]
      .sort(
        (a, b) =>
          String(a.slotStart).localeCompare(String(b.slotStart)) ||
          String(a.slotEnd ?? '').localeCompare(String(b.slotEnd ?? '')),
      )
      .map((b) => formatTime(b.slotStart, b.slotEnd))
      .join(', ')
    const booking = {
      id: first.id,
      playerName: first.customerName || first.userPhone || '',
      playerPhone: first.userPhone || '',
      sportSlug: first.sportSlug,
      sportName,
      date: first.date,
      slotStart: first.slotStart,
      slotEnd: first.slotEnd,
      timeLabel,
      amountPaise: saleBookings.reduce((n, b) => n + b.amountPaise, 0),
      paidPaise: saleBookings.reduce((n, b) => n + b.paidPaise, 0),
      orderId,
    }

    const sent = await sendBookingConfirmation({ playerPhone, adminPhone, booking })
    const results = sent.results ?? []
    outcome.attempts = results.reduce((n, r) => Math.max(n, r.attempts ?? 0), 0)
    const failed = results.filter((r) => !r.ok)
    for (const result of failed) {
      await logNotifyFailure({
        orderId,
        bookingId: booking.id,
        reason: result.reason ?? result.error ?? 'send-failed',
        role: result.role,
        phone: result.phone,
      })
    }
    if (!playerPhone) {
      await logNotifyFailure({ orderId, bookingId: booking.id, reason: 'no-player-number', role: 'player' })
    }
    if (!adminPhone) {
      await logNotifyFailure({ orderId, bookingId: booking.id, reason: 'no-admin-number', role: 'admin' })
    }

    if (sent.ok && playerPhone && adminPhone) {
      await logNotifyAudit({ orderId, bookingId: booking.id, attempts: outcome.attempts, results })
      return { ok: true, attempts: outcome.attempts, results }
    }
    return {
      ...outcome,
      reason: !playerPhone ? 'no-player-number' : !adminPhone ? 'no-admin-number' : 'send-failed',
      results,
    }
  } catch {
    await logNotifyFailure({ orderId, reason: 'internal' }).catch(() => {})
    return { ...outcome, reason: 'internal' }
  }
}

async function logNotifyAudit({ orderId, bookingId, attempts, results = [] }) {
  try {
    const { logAudit } = await import('./audit.js')
    await logAudit({
      actor: 'notify',
      action: 'notify.sent',
      target: orderId,
      meta: {
        bookingId,
        attempts,
        results: results.map((r) => ({ role: r.role, ok: r.ok, attempts: r.attempts, messageId: r.messageId })),
      },
    })
  } catch {
    // Auditing is best-effort by contract.
  }
}

async function logNotifyFailure({ orderId, reason, bookingId, role = null, phone = null }) {
  const record = {
    kind: 'notify-failed',
    orderId,
    bookingId: bookingId ?? null,
    role,
    phone,
    reason,
    at: new Date(),
  }
  try {
    if (process.env.DATA_PROVIDER === 'atlas') {
      const { getDb } = await import('./db.js')
      const db = await getDb()
      await db.collection('paymentLogs').insertOne(record)
    }
  } catch {
    // Storage is best-effort; the audit below is the durable trace.
  }
  try {
    const { logAudit } = await import('./audit.js')
    await logAudit({
      actor: 'notify',
      action: 'notify.failed',
      target: orderId,
      meta: { bookingId: bookingId ?? null, role, reason },
    })
  } catch {
    // Auditing is best-effort by contract.
  }
}

/** Dev-only inbox. Never expose in production. */
export function getMockInbox() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Mock inbox is not available in production.')
  }
  return [...mockInbox]
}
