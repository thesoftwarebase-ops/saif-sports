/**
 * Email adapter (mock-first).
 *
 * Scope: transactional notifications the site owes the owner — today only
 * the enquiry ping. Storage always happens first (the route saves before
 * calling here), so a mail failure can never lose a submission.
 *
 * Mock mode → notifications land in the dev outbox.
 * Live mode → Web3Forms API using the access key + owner inbox saved in
 *             /super-admin/settings.
 */
import 'server-only'
import { getIntegrationConfig } from './integrations.js'

// ── Mock store (dev/test only) ───────────────────────

const mockOutbox = []

// ── Public API ───────────────────────────────────────

export async function notifyEnquiry({ name, email, phone, question }) {
  const config = await getIntegrationConfig()
  const entry = {
    to: config.email.toEmail || 'owner',
    kind: 'enquiry',
    from: { name, email, phone },
    question,
    at: new Date().toISOString(),
  }
  if (config.email.provider !== 'web3forms') {
    mockOutbox.push({ ...entry, provider: 'mock' })
    return { ok: true, provider: 'mock' }
  }
  try {
    const key = config.email.accessKey
    if (!key) return { ok: false, reason: 'missing-key' }
    const res = await fetch('https://api.web3forms.com/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        access_key: key,
        subject: `New enquiry from ${name}`,
        from_name: name,
        name,
        email,
        replyto: email,
        phone,
        message: question,
      }),
      signal: AbortSignal.timeout(8000),
    })
    const data = await res.json().catch(() => null)
    if (!res.ok || data?.success !== true) return { ok: false, reason: 'rejected' }
    mockOutbox.push({ ...entry, provider: 'web3forms' })
    return { ok: true, provider: 'web3forms' }
  } catch {
    return { ok: false, reason: 'network' }
  }
}

/** Dev-only outbox. Never expose in production. */
export function getMockOutbox() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Mock outbox is not available in production.')
  }
  return [...mockOutbox]
}
