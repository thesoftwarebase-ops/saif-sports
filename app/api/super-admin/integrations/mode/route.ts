import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { saveIntegrationMode, saveIntegrationSectionMode } from '@/lib/integration-mode.js'

/*
 * POST /api/super-admin/integrations/mode — one global switch.
 *
 * With `section`, switches just that service (payments / notifications /
 * media / email). Without it, switches every service together. Live is
 * refused per service until that service's required keys exist.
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
  const payload = body as { mode?: unknown; section?: unknown }
  const mode = payload.mode
  if (mode !== 'mock' && mode !== 'live') {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }
  const section =
    payload.section === 'payments' ||
    payload.section === 'notifications' ||
    payload.section === 'media' ||
    payload.section === 'email'
      ? payload.section
      : null

  try {
    const actor = session.user.email ?? session.user.username ?? session.id
    const result = section
      ? await saveIntegrationSectionMode({ section, mode, actor })
      : await saveIntegrationMode({ mode, actor })
    if (!result.ok) return NextResponse.json(result, { status: 422 })
    const { logAudit } = await import('@/lib/audit.js')
    await logAudit({
      actor,
      action: section ? 'integrations.section-mode' : 'integrations.mode',
      target: section ? `${section}:${mode}` : mode,
    })
    return NextResponse.json({ ok: true, view: result.view }, { status: 200 })
  } catch {
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }
}
