import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'

/*
 * POST /api/super-admin/integrations/test — test the SAVED credentials.
 *
 * No secret crosses back to the browser. The response carries a code plus
 * a short provider message (`http-401`, `missing-keys`, `network`). Payments,
 * WhatsApp and Email are read-only checks; the settings screen sends one real
 * Email test message through Web3Forms so the saved access key can be
 * verified end-to-end.
 */

const WINDOW_MS = 60 * 60 * 1000
const MAX_PER_WINDOW = 20
const hits = new Map<string, { count: number; reset: number }>()

function limited(ip: string) {
  const now = Date.now()
  const record = hits.get(ip)
  if (!record || now > record.reset) {
    hits.set(ip, { count: 1, reset: now + WINDOW_MS })
    return 0
  }
  record.count += 1
  if (record.count <= MAX_PER_WINDOW) return 0
  return Math.ceil((record.reset - now) / 1000)
}

async function staffSession() {
  const jar = await cookies()
  const { sessionUser } = await import('@/lib/auth.js')
  const session = await sessionUser(jar.get('saif_access')?.value)
  if (!session || session.role !== 'super-admin') return null
  return session
}

export async function POST(request: Request) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown'
  const retryAfter = limited(ip)
  if (retryAfter > 0) {
    const res = NextResponse.json({ ok: false, code: 'slow-down', retryAfterSecs: retryAfter }, { status: 429 })
    res.headers.set('Retry-After', String(retryAfter))
    return res
  }
  const { verifyCsrf } = await import('@/lib/csrf.js')
  if (!verifyCsrf(request)) {
    return NextResponse.json({ ok: false, code: 'csrf' }, { status: 403 })
  }
  const session = await staffSession()
  if (!session) return NextResponse.json({ ok: false, code: 'unauthorized' }, { status: 401 })

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ ok: false, code: 'bad-body' }, { status: 400 })
  }
  const payload = body as { section?: unknown; values?: unknown }
  const section = payload.section
  if (section !== 'payments' && section !== 'notifications' && section !== 'email') {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }
  // The screen can test the values currently typed, before saving. Only
  // the test helper reads known keys; nothing is persisted and nothing
  // secret is echoed back.
  const values =
    payload.values && typeof payload.values === 'object' && !Array.isArray(payload.values)
      ? (payload.values as Record<string, unknown>)
      : {}

  try {
    const { testIntegration } = await import('@/lib/integrations.js')
    const result = await testIntegration(section, { values })
    const actor = session.user.email ?? session.user.username ?? session.id
    const { logAudit } = await import('@/lib/audit.js')
    await logAudit({
      actor,
      action: 'integrations.test',
      target: section,
      meta: { ok: result.ok, code: result.ok ? null : result.code, formValues: Object.keys(values).length > 0 },
    })
    // The test itself completed; provider rejection is part of the report.
    // Keep HTTP 200 so a failed credential does not look like a broken API.
    return NextResponse.json(result, { status: 200 })
  } catch {
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }
}
