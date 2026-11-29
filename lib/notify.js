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

// ── Mock store (dev/test only) ───────────────────────

const mockInbox = []
const mockOtps = new Map()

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

function otpExpiryMs(config) {
  const minutes = Number(config?.otpExpiryMinutes ?? 10)
  return (Number.isFinite(minutes) && minutes > 0 ? minutes : 10) * 60 * 1000
}

// ── Public API ───────────────────────────────────────

export async function sendOtp(phone) {
  const config = await getIntegrationConfig()
  const otp = String(crypto.randomInt(0, 1000000)).padStart(6, '0')
  const hash = crypto.createHash('sha256').update(otp).digest('hex')
  const record = { hash, expiresAt: Date.now() + otpExpiryMs(config.notifications) }
  mockOtps.set(phone, record)
  await spillOtp(phone, record)
  if (config.notifications.provider !== 'whatsapp') {
    mockInbox.push({ to: phone, kind: 'otp', at: new Date().toISOString(), otp })
    if (process.env.NODE_ENV !== 'production') {
      // Dev-only: mock SMS is visible in the server terminal. Never log OTPs live.
      console.log(`[mock-sms] OTP for ${phone}: ${otp}`)
    }
    return { ok: true, provider: 'mock' }
  }
  // Live channel. Hash stays stored above; verifyOtp never knows the channel.
  // Never throws — the route maps { ok:false } to a 503, the OTP stays valid
  // for retry within its 10-minute window.
  try {
    const sent = await sendWhatsappTemplate(phone, otp, config.notifications)
    mockInbox.push({ to: phone, kind: 'otp', at: new Date().toISOString() })
    return sent.ok
      ? { ok: true, provider: 'whatsapp' }
      : { ok: false, provider: 'whatsapp', reason: sent.reason }
  } catch {
    return { ok: false, provider: 'whatsapp', reason: 'network' }
  }
}

// Template send per the Cloud API authentication-template schema:
// body carries the OTP, copy-code button carries it again (Meta requires
// the value twice, max 15 chars — our 6-digit code fits).
async function sendWhatsappTemplate(phone, otp, config) {
  const phoneId = config.phoneId
  const token = config.token
  if (!phoneId || !token) return { ok: false, reason: 'missing-keys' }
  const templateName = config.otpTemplate || 'saif_otp'
  const res = await fetch(`https://graph.facebook.com/v25.0/${phoneId}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: phone,
      type: 'template',
      template: {
        name: templateName,
        language: { code: 'en_US' },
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
  if (res.ok) return { ok: true }
  const data = await res.json().catch(() => null)
  return { ok: false, reason: `rejected-${data?.error?.code ?? '?'}` }
}

export async function verifyOtp(phone, otp) {
  let record = mockOtps.get(phone) ?? null
  if (!record) {
    // Server restarted after the send — rehydrate from the spill file.
    const spilled = (await readOtpSpill())[phone] ?? null
    if (spilled && typeof spilled.hash === 'string' && typeof spilled.expiresAt === 'number') {
      record = spilled
      mockOtps.set(phone, record)
    }
  }
  if (!record) return { ok: false, reason: 'no-otp' }
  if (Date.now() > record.expiresAt) {
    mockOtps.delete(phone)
    await spillOtp(phone, null)
    return { ok: false, reason: 'expired' }
  }
  const hash = crypto.createHash('sha256').update(otp).digest('hex')
  if (hash !== record.hash) return { ok: false, reason: 'mismatch' }
  mockOtps.delete(phone)
  await spillOtp(phone, null)
  return { ok: true }
}

export async function sendBookingConfirmation({ playerPhone, adminPhone, booking }) {
  const config = await getIntegrationConfig()
  const params = {
    sport: booking?.sportSlug ?? '',
    date: booking?.date ?? '',
    time: booking?.slotStart && booking?.slotEnd ? `${booking.slotStart}–${booking.slotEnd}` : '',
    amountPaise: typeof booking?.amountPaise === 'number' ? booking.amountPaise : null,
    paidPaise: typeof booking?.paidPaise === 'number' ? booking.paidPaise : null,
    orderId: booking?.orderId ?? null,
  }
  const template = config.notifications.confirmationTemplate || 'saif_booking_confirmation'
  const entry = {
    to: [playerPhone, adminPhone],
    kind: 'booking-confirmation',
    template,
    params,
    bookingId: booking?.id ?? null,
    at: new Date().toISOString(),
  }
  if (config.notifications.provider !== 'whatsapp') {
    mockInbox.push(entry)
    return { ok: true, provider: 'mock' }
  }
  // Live channel. One template send per recipient; a half-delivery still
  // records what happened. Never throws — the caller retries + logs.
  try {
    const results = []
    for (const to of [playerPhone, adminPhone].filter(Boolean)) {
      results.push(await sendBookingTemplate(to, template, params, config.notifications))
    }
    mockInbox.push({ ...entry, live: results.map((r) => r.ok) })
    return results.every((r) => r.ok)
      ? { ok: true, provider: 'whatsapp' }
      : { ok: false, provider: 'whatsapp', reason: 'partial' }
  } catch {
    return { ok: false, provider: 'whatsapp', reason: 'network' }
  }
}

// Utility-template send for booking confirmations: every param is plain
// booking data (no OTP content — review-safe by construction).
async function sendBookingTemplate(phone, template, params, config) {
  const phoneId = config.phoneId
  const token = config.token
  if (!phoneId || !token) return { ok: false, reason: 'missing-keys' }
  const text = (v) => (v === null || v === undefined ? '' : String(v))
  const res = await fetch(`https://graph.facebook.com/v25.0/${phoneId}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: phone,
      type: 'template',
      template: {
        name: template,
        language: { code: 'en_US' },
        components: [
          {
            type: 'body',
            parameters: [
              { type: 'text', text: text(params.sport) },
              { type: 'text', text: text(params.date) },
              { type: 'text', text: text(params.time) },
              { type: 'text', text: text(params.amountPaise) },
              { type: 'text', text: text(params.paidPaise) },
              { type: 'text', text: text(params.orderId) },
            ],
          },
        ],
      },
    }),
    signal: AbortSignal.timeout(15000),
  })
  if (res.ok) return { ok: true }
  const data = await res.json().catch(() => null)
  return { ok: false, reason: `rejected-${data?.error?.code ?? '?'}` }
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
    const { getOrderReceipt } = await import('@/data/site')
    const receipt = await getOrderReceipt(orderId)
    if (!receipt || receipt.bookings.length === 0) return { ...outcome, reason: 'no-order' }
    const first = receipt.bookings[0]
    const playerPhone = first.userPhone
    const config = await getIntegrationConfig()
    const adminPhone = (config.notifications.adminPhone ?? '').trim() || null
    const booking = {
      id: first.id,
      sportSlug: first.sportSlug,
      date: first.date,
      slotStart: first.slotStart,
      slotEnd: first.slotEnd,
      amountPaise: receipt.bookings.reduce((n, b) => n + b.amountPaise, 0),
      paidPaise: receipt.bookings.reduce((n, b) => n + b.paidPaise, 0),
      orderId,
    }
    if (!adminPhone) {
      await logNotifyFailure({ orderId, reason: 'no-admin-number', bookingId: booking.id })
      return { ...outcome, reason: 'no-admin-number' }
    }
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      outcome.attempts = attempt
      const sent = await sendBookingConfirmation({ playerPhone, adminPhone, booking })
      if (sent.ok) {
        await logNotifyAudit({ orderId, bookingId: booking.id, attempts: attempt })
        return { ok: true, attempts: attempt }
      }
      if (attempt < 3) await new Promise((r) => setTimeout(r, attempt === 1 ? 300 : 1200))
    }
    await logNotifyFailure({ orderId, reason: 'send-failed', bookingId: booking.id })
    return outcome
  } catch {
    return outcome
  }
}

async function logNotifyAudit({ orderId, bookingId, attempts }) {
  try {
    const { logAudit } = await import('./audit.js')
    await logAudit({ actor: 'notify', action: 'notify.sent', target: orderId, meta: { bookingId, attempts } })
  } catch {
    // Auditing is best-effort by contract.
  }
}

async function logNotifyFailure({ orderId, reason, bookingId }) {
  const record = { kind: 'notify-failed', orderId, bookingId: bookingId ?? null, reason, at: new Date() }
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
    await logAudit({ actor: 'notify', action: 'notify.failed', target: orderId, meta: { bookingId: bookingId ?? null, reason } })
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
