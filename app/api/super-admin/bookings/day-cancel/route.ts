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
    const { getUsersByPhones, getSports, getCourts } = await import('@/data/site')
    const allSports = await getSports()
    type LiveRow = { userPhone: string; customerName: string; sportSlug: string; courtId: string; slotStart: string; paidPaise: number }
    let liveRows: LiveRow[] = []
    if (process.env.DATA_PROVIDER !== 'atlas') {
      const { bookings } = await import('@/data/mock/booking/bookings.js')
      const rows = bookings as Array<Record<string, unknown>>
      liveRows = rows
        .filter((b) => match(b as { date: string; sportSlug: string; courtId: string; slotStart: string }) && LIVE.includes(b.status as string))
        .sort((a, b) => (String(a.slotStart) < String(b.slotStart) ? -1 : 1))
        .slice(0, 50)
        .map((b) => ({
          userPhone: b.userPhone as string,
          customerName: (b.customerName as string) || '',
          sportSlug: b.sportSlug as string,
          courtId: b.courtId as string,
          slotStart: b.slotStart as string,
          paidPaise: Number(b.paidPaise ?? 0),
        }))
    } else {
      const { getDb } = await import('@/lib/db')
      const db = await getDb()
      const base: Record<string, unknown> = { date, status: { $in: LIVE } }
      if (scope.sport !== null) base.sportSlug = scope.sport
      if (scope.court !== null) base.courtId = scope.court
      if (scope.start !== null) base.slotStart = { $gte: scope.start, $lt: scope.end }
      liveRows = (
        (await db.collection('bookings').find(base).sort({ slotStart: 1, courtId: 1 }).limit(50).toArray()) as Array<Record<string, unknown>>
      ).map((b) => ({
        userPhone: b.userPhone as string,
        customerName: (b.customerName as string) || '',
        sportSlug: b.sportSlug as string,
        courtId: b.courtId as string,
        slotStart: b.slotStart as string,
        paidPaise: Number(b.paidPaise ?? 0),
      }))
    }
    const usersByPhone = (await getUsersByPhones(liveRows.map((b) => b.userPhone))) as Map<string, { username?: string }>
    const courtName = new Map<string, string>()
    const neededSports = [...new Set(liveRows.map((b) => b.sportSlug))]
    await Promise.all(
      neededSports.map(async (slug) => {
        const courts = (await getCourts(slug)) as Array<{ id: string; name: string }>
        for (const c of courts) courtName.set(`${slug}|${c.id}`, c.name)
      }),
    )
    const inr = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN')}`
    const sample = liveRows.slice(0, 5).map((b) => ({
      playerName: usersByPhone.get(b.userPhone)?.username || b.customerName || b.userPhone,
      slotStart: b.slotStart,
      courtName: courtName.get(`${b.sportSlug}|${b.courtId}`) ?? b.courtId,
      paidLabel: inr(b.paidPaise),
    }))
    return NextResponse.json({ ok: true, date, live: liveRows.length, sample, truncated: liveRows.length > sample.length }, { status: 200 })
  } catch {
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }
}

export async function POST(request: Request) {
  return NextResponse.json({ ok: false, code: 'gone' }, { status: 410 })
}

