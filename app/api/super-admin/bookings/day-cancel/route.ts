import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'

/*
 * Whole-scope cancel + revert — venue day, whole sport, or single court.
 *
 * Staff shuts a scope in three places (shut-days list, sport grid,
 * court grid); when that scope holds live bookings, the same action
 * marks them `refund-done` — money goes back by hand outside the app,
 * history and payment records stay. The first canceller owns each row
 * (already-marked rows are never re-stamped), so venue + court cancels
 * on one day never clash: revert only touches its own stamp and only
 * removes its own shutdown, and skips rows still covered by another
 * active stamp. Idempotent both ways.
 *
 * POST /api/super-admin/bookings/day-cancel { date, note, sport?, court? }
 * POST /api/super-admin/bookings/day-revert { date, sport?, court? }
 * GET  /api/super-admin/bookings/day-cancel?date=&sport=&court=
 *   → { live, stamped } so confirms name their consequence with a count.
 */

async function staffSession() {
  const jar = await cookies()
  const { sessionUser } = await import('@/lib/auth.js')
  const session = await sessionUser(jar.get('saif_access')?.value)
  if (!session || session.role !== 'super-admin') return null
  return session
}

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

function todayLocal() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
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

function scopeKey(scope: Scope) {
  return `${scope.sport ?? '-'}|${scope.court ?? '-'}|${scope.start ?? '-'}-${scope.end ?? '-'}`
}

async function scopeExists(scope: Scope) {
  if (scope.sport === null) return true
  const { getSports, getCourts } = await import('@/data/site')
  const sports = await getSports()
  if (!sports.some((s: { slug: string }) => s.slug === scope.sport)) return false
  if (scope.court === null) return true
  const courts = await getCourts(scope.sport)
  return (courts as Array<{ id: string }>).some((c) => c.id === scope.court)
}

// A stamped shutdown covers a booking when every set level matches.
function covers(
  shut: { sport: string | null; court: string | null; start: string | null; end: string | null },
  b: { sportSlug: string; courtId: string; slotStart: string },
) {
  if (shut.sport !== null && shut.sport !== b.sportSlug) return false
  if (shut.court !== null && shut.court !== b.courtId) return false
  if (shut.start !== null && (b.slotStart < shut.start || (shut.end !== null && b.slotStart >= shut.end))) return false
  return true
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
  const date = (body as { date?: unknown }).date
  const note = (body as { note?: unknown }).note
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }
  if (date < todayLocal()) {
    return NextResponse.json({ ok: false, code: 'elapsed' }, { status: 422 })
  }
  const scope = scopeOf(body as { sport?: unknown; court?: unknown; start?: unknown; end?: unknown })
  if (!scope) return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  if (!(await scopeExists(scope))) {
    return NextResponse.json({ ok: false, code: 'no-target' }, { status: 404 })
  }
  const shutNote = typeof note === 'string' && note.trim() ? note.trim().slice(0, 300) : 'Whole-day cancel.'
  const inWindow = (slotStart: string) =>
    scope.start === null || (slotStart >= scope.start && (scope.end === null || slotStart < scope.end))

  try {
    if (process.env.DATA_PROVIDER !== 'atlas') {
      const { bookings } = await import('@/data/mock/booking/bookings.js')
      let marked = 0
      for (const row of bookings as Array<{
        date: string
        sportSlug: string
        courtId: string
        slotStart: string
        status: string
        dayCancel?: string
        dayCancelSport?: string | null
        dayCancelCourt?: string | null
        dayCancelStart?: string | null
        dayCancelEnd?: string | null
      }>) {
        if (
          row.date === date &&
          (scope.sport === null || row.sportSlug === scope.sport) &&
          (scope.court === null || row.courtId === scope.court) &&
          inWindow(row.slotStart) &&
          LIVE.includes(row.status)
        ) {
          row.status = 'refund-done'
          row.dayCancel = date
          row.dayCancelSport = scope.sport
          row.dayCancelCourt = scope.court
          row.dayCancelStart = scope.start
          row.dayCancelEnd = scope.end
          marked += 1
        }
      }
      const { closures } = await import('@/data/mock/booking/closures.js')
      const venue = (closures as Array<{ date: string; sport: string | null; court: string | null; start: string | null; end: string | null }>).find(
        (c) => c.date === date && c.sport === scope.sport && c.court === scope.court && c.start === scope.start && c.end === scope.end,
      )
      if (!venue) {
        let n = closures.length + 1
        while (closures.some((c) => (c as { id?: string }).id === `cl-${n}`)) n += 1
        closures.push({
          id: `cl-${n}`,
          date,
          note: shutNote,
          sport: scope.sport,
          court: scope.court,
          start: scope.start,
          end: scope.end,
          dayCancel: date,
          dayCancelSport: scope.sport,
          dayCancelCourt: scope.court,
          dayCancelStart: scope.start,
          dayCancelEnd: scope.end,
        } as never)
      }
      return NextResponse.json({ ok: true, date, marked }, { status: 200 })
    }
    const { getDb } = await import('@/lib/db')
    const db = await getDb()
    const base: Record<string, unknown> = { date }
    if (scope.sport !== null) base.sportSlug = scope.sport
    if (scope.court !== null) base.courtId = scope.court
    if (scope.start !== null) base.slotStart = { $gte: scope.start, $lt: scope.end }
    const flipped = await db.collection('bookings').updateMany(
      { ...base, status: { $in: LIVE } },
      {
        $set: {
          status: 'refund-done',
          dayCancel: date,
          dayCancelSport: scope.sport,
          dayCancelCourt: scope.court,
          dayCancelStart: scope.start,
          dayCancelEnd: scope.end,
        },
      },
    )
    const shutKey = { date, sport: scope.sport, court: scope.court, start: scope.start, end: scope.end }
    const venue = await db.collection('closures').findOne(shutKey)
    if (!venue) {
      const count = await db.collection('closures').countDocuments()
      let n = count + 1
      while (await db.collection('closures').findOne({ _id: `cl-${n}` })) n += 1
      await db.collection('closures').insertOne({
        _id: `cl-${n}`,
        ...shutKey,
        note: shutNote,
        dayCancel: date,
        dayCancelSport: scope.sport,
        dayCancelCourt: scope.court,
        dayCancelStart: scope.start,
        dayCancelEnd: scope.end,
        createdAt: new Date(),
      })
    }
    const { logAudit } = await import('@/lib/audit.js')
    await logAudit({
      actor: session.user.email ?? session.user.id,
      action: 'booking.day-cancel',
      target: `${date}|${scopeKey(scope)}`,
      meta: { marked: flipped.modifiedCount ?? 0 },
    })
    return NextResponse.json({ ok: true, date, marked: flipped.modifiedCount ?? 0 }, { status: 200 })
  } catch {
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }
}
