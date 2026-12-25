import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { integrationSaveSchema } from '@/data/schemas'

/*
 * PATCH /api/super-admin/integrations — save one provider section.
 *
 * Super-Admin only, CSRF-guarded, rate-limited, audit-logged. The request
 * may carry a new value; the response returns the Super-Admin view so the
 * owner can verify every saved key. Encryption happens in
 * `lib/integrations.js` before the database write.
 */

const WINDOW_MS = 60 * 60 * 1000
const MAX_PER_WINDOW = 30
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

export async function PATCH(request: Request) {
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
  const parsed = integrationSaveSchema.safeParse(body)
  if (!parsed.success) {
    const fields = [
      ...new Set(
        parsed.error.issues
          .map((issue) => (issue.path[0] === 'values' ? String(issue.path[1] ?? '') : ''))
          .filter(Boolean),
      ),
    ]
    return NextResponse.json({ ok: false, code: 'invalid', fields }, { status: 422 })
  }

  try {
    const { saveIntegrationSection } = await import('@/lib/integrations.js')
    const actor = session.user.email ?? session.user.username ?? session.id
    const result = await saveIntegrationSection({
      section: parsed.data.section,
      values: parsed.data.values,
      actor,
    })
    if (!result.ok) {
      return NextResponse.json(result, { status: 422 })
    }
    if (parsed.data.section === 'email') {
      // The public enquiry form receives the Web3Forms key from this page.
      const { revalidatePath } = await import('next/cache')
      revalidatePath('/enquiry')
      revalidatePath('/super-admin/enquiries')
    }
    const view = (result as { view?: unknown }).view
    if (!view) {
      return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
    }
    const { logAudit } = await import('@/lib/audit.js')
    await logAudit({
      actor,
      action: 'integrations.edit',
      target: parsed.data.section,
      meta: { fields: Object.keys(parsed.data.values).filter((key) => key !== 'clearSecrets') },
    })
    return NextResponse.json({ ok: true, view }, { status: 200 })
  } catch {
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }
}
