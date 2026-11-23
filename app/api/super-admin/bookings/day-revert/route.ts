import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'

/*
 * POST /api/super-admin/bookings/day-revert { date, sport?, court? } —
 * undo a scoped cancel (venue day, whole sport, single court).
 *
 * Super-admin only. Restores rows carrying this scope's stamp to
 * Paid/Pending rebuilt from money. Skips rows that are taken again by
 * live bookings AND rows still covered by another scope's active stamp
 * (a narrower cancel still in force keeps its rows dead — scopes never
 * fight). Removes only this scope's shutdown rows. Nothing stamped and
 * nothing of ours shut → 422, nothing to revert.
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
    if (court === null) return null
    if (typeof start !== 'string' || typeof end !== 'string') return null
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(start) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(end)) return null
    if (start >= end) return null
  }
  return { sport, court, start, end }
}

function covers(
  shut: { sport: string | null; court: string | null; start: string | null; end: string | null },
  b: { sportSlug: string; courtId: string; slotStart: string },
) {
  if (shut.sport !== null && shut.sport !== b.sportSlug) return false
  if (shut.court !== null && shut.court !== b.courtId) return false
  if (shut.start !== null && (b.slotStart < shut.start || (shut.end !== null && b.slotStart >= shut.end))) return false
  return true
}

type Stamped = {
  _id?: unknown
  id?: string
  sportSlug: string
  courtId: string
  slotStart: string
  status: string
  amountPaise: number
  paidPaise: number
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
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }
  const scope = scopeOf(body as { sport?: unknown; court?: unknown; start?: unknown; end?: unknown })
  if (!scope) return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })

  const mine = (s: Scope) =>
    s.sport === scope.sport && s.court === scope.court && s.start === scope.start && s.end === scope.end

  const stampMatches = (b: {
    dayCancel?: string
    dayCancelSport?: string | null
    dayCancelCourt?: string | null
    dayCancelStart?: string | null
    dayCancelEnd?: string | null
  }) =>
    b.dayCancel === date &&
    (b.dayCancelSport ?? null) === scope.sport &&
    (b.dayCancelCourt ?? null) === scope.court &&
    (b.dayCancelStart ?? null) === scope.start &&
    (b.dayCancelEnd ?? null) === scope.end

  try {
    if (process.env.DATA_PROVIDER !== 'atlas') {
      const { bookings } = await import('@/data/mock/booking/bookings.js')
      const rows = bookings as unknown as Array<
        Stamped & {
          date?: string
          dayCancel?: string
          dayCancelSport?: string | null
          dayCancelCourt?: string | null
          dayCancelStart?: string | null
          dayCancelEnd?: string | null
        }
      >
      const stamped = rows.filter(
        (b) => b.date === date && b.status === 'refund-done' && stampMatches(b),
      )
      const { closures } = await import('@/data/mock/booking/closures.js')
      const shuts = closures as Array<{
        id?: string
        date: string
        sport: string | null
        court: string | null
        start: string | null
        end: string | null
        dayCancel?: string
        dayCancelSport?: string | null
        dayCancelCourt?: string | null
        dayCancelStart?: string | null
        dayCancelEnd?: string | null
      }>
      const otherStamps = shuts.filter(
        (c) =>
          c.date === date &&
          typeof c.dayCancel === 'string' &&
          !mine({
            sport: c.dayCancelSport ?? null,
            court: c.dayCancelCourt ?? null,
            start: c.dayCancelStart ?? null,
            end: c.dayCancelEnd ?? null,
          }),
      )
      const live = rows.filter((b) => b.status === 'pending' || b.status === 'paid')
      let restored = 0
      const skipped: string[] = []
      for (const b of stamped) {
        const taken = live.some(
          (x) => x !== b && x.courtId === b.courtId && (x.date ?? '') === date && x.slotStart === b.slotStart,
        )
        const held = otherStamps.some((c) => covers(c, { sportSlug: b.sportSlug, courtId: b.courtId, slotStart: b.slotStart }))
        if (taken || held) {
          skipped.push(String(b.id ?? b._id ?? ''))
          continue
        }
        b.status = b.paidPaise >= b.amountPaise ? 'paid' : 'pending'
        delete b.dayCancel
        delete b.dayCancelSport
        delete b.dayCancelCourt
        delete b.dayCancelStart
        delete b.dayCancelEnd
        restored += 1
      }
      let shutGone = false
      if (skipped.length === 0) {
        for (let i = shuts.length - 1; i >= 0; i--) {
          const c = shuts[i]!
          if (
            c.date === date &&
            mine({
              sport: c.dayCancelSport ?? null,
              court: c.dayCancelCourt ?? null,
              start: c.dayCancelStart ?? null,
              end: c.dayCancelEnd ?? null,
            }) &&
            typeof c.dayCancel === 'string'
          ) {
            shuts.splice(i, 1)
            shutGone = true
          }
        }
      }
      if (stamped.length === 0 && !shutGone) {
        return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
      }
      return NextResponse.json({ ok: true, date, restored, skipped }, { status: 200 })
    }
    const { getDb } = await import('@/lib/db')
    const db = await getDb()
    const base: Record<string, unknown> = { date }
    if (scope.sport !== null) base.sportSlug = scope.sport
    if (scope.court !== null) base.courtId = scope.court
    if (scope.start !== null) base.slotStart = { $gte: scope.start, $lt: scope.end }
    const stamped = (await db
      .collection('bookings')
      .find({
        ...base,
        status: 'refund-done',
        dayCancel: date,
        dayCancelSport: scope.sport,
        dayCancelCourt: scope.court,
        dayCancelStart: scope.start,
        dayCancelEnd: scope.end,
      })
      .toArray()) as unknown as Stamped[]
    const live = (await db
      .collection('bookings')
      .find({ date, status: { $in: ['pending', 'paid'] } })
      .project({ courtId: 1, slotStart: 1 })
      .toArray()) as unknown as Array<{ courtId: string; slotStart: string }>
    const taken = new Set(live.map((b) => `${b.courtId}|${b.slotStart}`))
    const otherStamps = (await db
      .collection('closures')
      .find({ date, dayCancel: { $exists: true, $ne: null } })
      .toArray()) as unknown as Array<{
      sport: string | null
      court: string | null
      start: string | null
      end: string | null
      dayCancelSport?: string | null
      dayCancelCourt?: string | null
      dayCancelStart?: string | null
      dayCancelEnd?: string | null
    }>
    const held = (b: Stamped) =>
      otherStamps.some(
        (c) =>
          !mine({
            sport: c.dayCancelSport ?? null,
            court: c.dayCancelCourt ?? null,
            start: c.dayCancelStart ?? null,
            end: c.dayCancelEnd ?? null,
          }) &&
          covers(c, { sportSlug: b.sportSlug, courtId: b.courtId, slotStart: b.slotStart }),
      )
    let restored = 0
    const skipped: string[] = []
    for (const b of stamped) {
      if (taken.has(`${b.courtId}|${b.slotStart}`) || held(b)) {
        skipped.push(String(b._id ?? ''))
        continue
      }
      const status = b.paidPaise >= b.amountPaise ? 'paid' : 'pending'
      await db.collection('bookings').updateOne(
        { _id: b._id },
        { $set: { status }, $unset: { dayCancel: '', dayCancelSport: '', dayCancelCourt: '', dayCancelStart: '', dayCancelEnd: '' } },
      )
      // A restored row guards its slot for the rest of this run, so a
      // second stamped row on the same slot skips instead of throwing.
      taken.add(`${b.courtId}|${b.slotStart}`)
      restored += 1
    }
    // The shutdown stays while any of our rows are still held — the
    // scope is still effectively cancelled. It goes only when nothing
    // of ours remains, or when it was already stale.
    let shutGone = false
    if (skipped.length === 0) {
      const shut = await db.collection('closures').deleteMany({
        date,
        dayCancelSport: scope.sport,
        dayCancelCourt: scope.court,
        dayCancelStart: scope.start,
        dayCancelEnd: scope.end,
      })
      shutGone = (shut.deletedCount ?? 0) > 0
    }
    if (stamped.length === 0 && !shutGone) {
      return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
    }
    const { logAudit } = await import('@/lib/audit.js')
    await logAudit({
      actor: session.user.email ?? session.user.id,
      action: 'booking.day-revert',
      target: `${date}|${scope.sport ?? '-'}/${scope.court ?? '-'}`,
      meta: { restored, skipped: skipped.length },
    })
    return NextResponse.json({ ok: true, date, restored, skipped }, { status: 200 })
  } catch {
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }
}
