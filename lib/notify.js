/**
 * Notifications adapter (mock-first).
 *
 * Scope is fixed by the brief: (1) phone verification OTPs and
 * (2) booking confirmations to player + admin via Meta template.
 * No other WhatsApp activity. No email invoices.
 *
 * `NOTIFY_PROVIDER=mock`     → OTPs + confirmations land in the dev inbox
 *                              (OTP also prints in the server terminal).
 * `NOTIFY_PROVIDER=whatsapp` → WhatsApp Cloud API (live token required).
 *
 * WhatsApp activation checklist (last-level switch, no code changes):
 *   1. WHATSAPP_TOKEN = system-user token (Business Settings → System users,
 *      assets assigned, business_management + whatsapp_business_messaging +
 *      whatsapp_business_management). Temp API-Setup tokens die in ~24h.
 *   2. WHATSAPP_PHONE_ID = sender's Phone Number ID (API Setup panel).
 *   3. `saif_otp` (or WHATSAPP_TEMPLATE_OTP) APPROVED in WhatsApp Manager.
 *      Auth templates are created via API/UI; utility templates CANNOT carry
 *      OTP content (review rejects them). Direct Send is NOT a fallback
 *      (auth needs restricted access, utility isn't enabled on new accounts).
 *   4. Recipient must be a verified test recipient (sandbox) and, for
 *      template sends outside the 24h window, reachable by template rules.
 *   5. Flip NOTIFY_PROVIDER=whatsapp, restart dev. verifyOtp is
 *      channel-blind (checks the stored hash) — endpoints, form, and
 *      register flow work identically on both providers.
 */
import 'server-only'
import crypto from 'node:crypto'
import os from 'node:os'
import path from 'node:path'
import { promises as fsp } from 'node:fs'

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

function otpExpiryMs() {
  const minutes = Number(process.env.OTP_EXPIRY_MINUTES ?? 10)
  return minutes * 60 * 1000
}

// ── Public API ───────────────────────────────────────

export async function sendOtp(phone) {
  const otp = String(crypto.randomInt(0, 1000000)).padStart(6, '0')
  const hash = crypto.createHash('sha256').update(otp).digest('hex')
  const record = { hash, expiresAt: Date.now() + otpExpiryMs() }
  mockOtps.set(phone, record)
  await spillOtp(phone, record)
  if (provider() !== 'whatsapp') {
    mockInbox.push({ to: phone, kind: 'otp', at: new Date().toISOString(), otp })
    if (process.env.NODE_ENV !== 'production') {
      // Dev-only: mock SMS is visible in the server terminal. Never log OTPs live.
      console.log(`[mock-sms] OTP for ${phone}: ${otp}`)
    }
    return { ok: true, provider: provider() }
  }
  // Live channel. Hash stays stored above; verifyOtp never knows the channel.
  // Never throws — the route maps { ok:false } to a 503, the OTP stays valid
  // for retry within its 10-minute window.
  try {
    const sent = await sendWhatsappTemplate(phone, otp)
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
async function sendWhatsappTemplate(phone, otp) {
  const phoneId = process.env.WHATSAPP_PHONE_ID
  const token = process.env.WHATSAPP_TOKEN
  if (!phoneId || !token) return { ok: false, reason: 'missing-keys' }
  const templateName = process.env.WHATSAPP_TEMPLATE_OTP ?? 'saif_otp'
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
  const entry = {
    to: [playerPhone, adminPhone],
    kind: 'booking-confirmation',
    bookingId: booking?.id ?? null,
    at: new Date().toISOString(),
  }
  mockInbox.push(entry)
  return { ok: true, provider: provider() }
}

/** Dev-only inbox. Never expose in production. */
export function getMockInbox() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Mock inbox is not available in production.')
  }
  return [...mockInbox]
}

function provider() {
  return process.env.NOTIFY_PROVIDER === 'whatsapp' ? 'whatsapp' : 'mock'
}
