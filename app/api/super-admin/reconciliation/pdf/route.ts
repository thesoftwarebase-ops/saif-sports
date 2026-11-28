import { cookies } from 'next/headers'

/*
 * GET /api/super-admin/reconciliation/pdf — the styled auditor report.
 *
 * ?date=YYYY-MM-DD → one day, ?month=YYYY-MM → the whole month,
 * ?year=YYYY → the whole year. Exactly one must be set. Super-admin
 * only, no-store, attachment download named
 * saif-money-day|month|year-<period>.pdf. The math lives in
 * lib/reconcile.js (getMoneyRange) and the layout in lib/money-pdf.js
 * (moneyPdfBuffer, zero dependencies) so the unit test covers the file
 * without HTTP.
 */

async function staffSession() {
  const jar = await cookies()
  const { sessionUser } = await import('@/lib/auth.js')
  const session = await sessionUser(jar.get('saif_access')?.value)
  if (!session || session.role !== 'super-admin') return null
  return session
}

const WINDOW_MS = 60 * 60 * 1000
const MAX_PER_WINDOW = 60
const hits = new Map<string, { count: number; reset: number }>()

function limited(key: string) {
  const now = Date.now()
  const record = hits.get(key)
  if (!record || now > record.reset) {
    hits.set(key, { count: 1, reset: now + WINDOW_MS })
    return 0
  }
  record.count += 1
  if (record.count <= MAX_PER_WINDOW) return 0
  return Math.ceil((record.reset - now) / 1000)
}

export async function GET(request: Request) {
  const session = await staffSession()
  if (!session) return Response.json({ ok: false, code: 'unauthorized' }, { status: 401 })
  const key =
    session.user.email ?? session.user.username ?? session.user.id ?? request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown'
  const retryAfter = limited(key)
  if (retryAfter > 0) {
    const res = Response.json({ ok: false, code: 'slow-down', retryAfterSecs: retryAfter }, { status: 429 })
    res.headers.set('Retry-After', String(retryAfter))
    return res
  }
  const params = new URL(request.url).searchParams
  const date = params.get('date') ?? ''
  const month = params.get('month') ?? ''
  const year = params.get('year') ?? ''
  const picked = [date, month, year].filter((v) => v.length > 0)
  if (picked.length !== 1) {
    return Response.json({ ok: false, code: 'invalid' }, { status: 422 })
  }
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return Response.json({ ok: false, code: 'invalid' }, { status: 422 })
  if (month && !/^\d{4}-\d{2}$/.test(month)) return Response.json({ ok: false, code: 'invalid' }, { status: 422 })
  if (year && !/^\d{4}$/.test(year)) return Response.json({ ok: false, code: 'invalid' }, { status: 422 })

  try {
    const { getMoneyRange } = await import('@/lib/reconcile.js')
    const { moneyPdfBuffer } = await import('@/lib/money-pdf.js')
    const range = await getMoneyRange({
      date: date || undefined,
      month: month || undefined,
      year: year || undefined,
    })
    const generatedAt = new Date().toISOString()
    const generatedBy = session.user.email ?? session.user.username ?? session.user.id ?? 'super-admin'
    const pdf = await moneyPdfBuffer({
      scope: range.scope,
      period: range.period,
      generatedAt,
      generatedBy,
      days: range.days,
    })
    const filename = `saif-money-${range.scope}-${range.period}.pdf`
    return new Response(pdf as unknown as BodyInit, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'no-store',
      },
    })
  } catch {
    return Response.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }
}
