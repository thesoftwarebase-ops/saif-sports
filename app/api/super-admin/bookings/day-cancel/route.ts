import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'

/*
 * Booking counts for a shutdown scope — venue day, whole sport, single
 * court, single block.
 *
 * GET /api/super-admin/bookings/day-cancel?date=&sport=&court=&start=&end=
 *   → { live, stamped } so the shut confirm names its workload with a
 *   count. Marking itself is always per-booking (the refund tick), never
 *   bulk — POST here is gone on purpose (410).
 */

async function staffSession() {
  const jar = await cookies()
  const { sessionUser } = await import('@/lib/auth.js')
  const session = await sessionUser(jar.get('saif_access')?.value)
  if (!session || session.role !== 'super-admin') return null
  return session
}

const LIVE = ['pending', 'paid', 'cancelled']

type Scope = { sport: string | null; court: string | null; start: string | null; end: string | null }

function scopeOf(body: { sport?: unknown; court?: unknown; start?: unknown; end?: unknown }): Scope | null {
  const sport = body.sport ?? null
  const court = body.court ?? null
  const start = body.start ?? null
  const end = body.end ?? null
  if (sport !== null && (typeof sport !== 'string' || !sport)) return null
  if (court !== null && (typeof court !== 'string' || !court)) return null
  if (court !== null && sport === null) return null
  if (start !== null || end !== null) {
    // Windows live at block level only: a single court's time slice.
    if (court === null) return null
    if (typeof start !== 'string' || typeof end !== 'string') return null
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(start) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(end)) return null
    if (start >= end) return null
  }
  return { sport, court, start, end }
}

export async function GET(request: Request) {
  const session = await staffSession()
  if (!session) return NextResponse.json({ ok: false, code: 'unauthorized' }, { status: 401 })
  const params = new URL(request.url).searchParams
  const date = params.get('date') ?? ''
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }
  const scope = scopeOf({ sport: params.get('sport'), court: params.get('court'), start: params.get('start'), end: params.get('end') })
  if (!scope) return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  try {
    const inWindow = (slotStart: string) =>
      scope.start === null || (slotStart >= scope.start && (scope.end === null || slotStart < scope.end))
    const match = (b: { date: string; sportSlug: string; courtId: string; slotStart: string }) =>
      b.date === date &&
      (scope.sport === null || b.sportSlug === scope.sport) &&
      (scope.court === null || b.courtId === scope.court) &&
      inWindow(b.slotStart)
    if (process.env.DATA_PROVIDER !== 'atlas') {
      const { bookings } = await import('@/data/mock/booking/bookings.js')
      const rows = bookings as Array<{ date: string; sportSlug: string; courtId: string; slotStart: string; status: string; dayCancel?: string; dayCancelSport?: string | null; dayCancelCourt?: string | null; dayCancelStart?: string | null; dayCancelEnd?: string | null }>
      return NextResponse.json(
        {
          ok: true,
          date,
          live: rows.filter((b) => match(b) && LIVE.includes(b.status)).length,
          stamped: rows.filter(
            (b) =>
              match(b) &&
              b.status === 'refund-done' &&
              b.dayCancel === date &&
              (b.dayCancelSport ?? null) === scope.sport &&
              (b.dayCancelCourt ?? null) === scope.court &&
              (b.dayCancelStart ?? null) === scope.start &&
              (b.dayCancelEnd ?? null) === scope.end,
          ).length,
        },
        { status: 200 },
      )
    }
    const { getDb } = await import('@/lib/db')
    const db = await getDb()
    const base: Record<string, unknown> = { date }
    if (scope.sport !== null) base.sportSlug = scope.sport
    if (scope.court !== null) base.courtId = scope.court
    const windowed: Record<string, unknown> =
      scope.start === null ? {} : { slotStart: { $gte: scope.start, $lt: scope.end } }
    const [live, stamped] = await Promise.all([
      db.collection('bookings').countDocuments({ ...base, ...windowed, status: { $in: LIVE } }),
      db.collection('bookings').countDocuments({
        ...base,
        ...windowed,
        status: 'refund-done',
        dayCancel: date,
        dayCancelSport: scope.sport,
        dayCancelCourt: scope.court,
        dayCancelStart: scope.start,
        dayCancelEnd: scope.end,
      }),
    ])
    return NextResponse.json({ ok: true, date, live, stamped }, { status: 200 })
  } catch {
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }
}

export async function POST(request: Request) {
  return NextResponse.json({ ok: false, code: 'gone' }, { status: 410 })
}

