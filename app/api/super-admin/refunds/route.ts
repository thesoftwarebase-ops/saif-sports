import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import crypto from 'node:crypto'

/*
 * POST|PATCH /api/super-admin/refunds — the refund ledger.
 *
 * Each handover is ticked one by one, by hand, by a super-admin: the
 * booking must be live (pending/paid) with paid money, and a shutdown
 * must actually cover its slot (refunds only exist because the venue
 * shut something — player-fault cases go through single-cancel, which
 * refunds nothing). One save flips the booking to refund-done, stamps
 * the scope, and writes the money row (how much, by which hand, note,
 * who, when) in a single write — status and money can never disagree.
 * One row per booking (a second tick is a 409); edits fix the first.
 * Bounds always re-check the booking's paid money (1..paidPaise).
 * History is permanent: nothing here ever un-marks a refund.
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

function invalid(field: string) {
  return NextResponse.json({ ok: false, code: 'invalid', field }, { status: 422 })
}

function validAmount(amount: unknown, paidPaise: number) {
  return Number.isInteger(amount) && (amount as number) >= 1 && (amount as number) <= paidPaise
}

function validMethod(method: unknown) {
  return method === 'cash' || method === 'gpay'
}

const PAGE_SIZE = 5

/*
 * GET /api/super-admin/refunds?date=&sport=&court=&start=&end=&page= —
 * one page of the bookings a scoped cancel stamped (venue day, whole
 * sport, whole court, single block), each with its refund record if the
 * super-admin has written the handover down. Super-admin only: this is
 * the checklist behind the shut screens, 5 rows at a time.
 */
function covers(
  shut: { sport: string | null; court: string | null; start: string | null; end: string | null },
  booking: { sportSlug: string; courtId: string; slotStart: string },
) {
  if (shut.sport !== null && shut.sport !== booking.sportSlug) return false
  if (shut.court !== null && shut.court !== booking.courtId) return false
  if (shut.start !== null && (booking.slotStart < shut.start || (shut.end !== null && booking.slotStart >= shut.end))) {
    return false
  }
  return true
}

function scopeOf(body: { sport?: unknown; court?: unknown; start?: unknown; end?: unknown }) {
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

export async function GET(request: Request) {
  const session = await staffSession()
  if (!session) return NextResponse.json({ ok: false, code: 'unauthorized' }, { status: 401 })
  const params = new URL(request.url).searchParams
  const date = params.get('date') ?? ''
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }
  const sport = params.get('sport') || null
  const court = params.get('court') || null
  const start = params.get('start') || null
  const end = params.get('end') || null
  if ((start === null) !== (end === null)) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }
  if (court !== null && sport === null) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }
  if (start !== null && court === null) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }
  const page = Math.max(1, parseInt(params.get('page') ?? '1', 10) || 1)

  try {
    const { getRefundsByBooking, getUsersByPhones } = await import('@/data/site')
    if (process.env.DATA_PROVIDER !== 'atlas') {
      const { bookings } = await import('@/data/mock/booking/bookings.js')
      const rows = (bookings as Array<Record<string, unknown>>)
        .filter(
          (b) =>
            b.date === date &&
            (sport === null || b.sportSlug === sport) &&
            (court === null || b.courtId === court) &&
            (start === null || (typeof b.slotStart === 'string' && b.slotStart >= start && (end === null || b.slotStart < end))) &&
            (b.status === 'pending' || b.status === 'paid' || b.status === 'refund-done'),
        )
        .sort((a, b) => {
          const la = a.status === 'pending' || a.status === 'paid' ? 0 : 1
          const lb = b.status === 'pending' || b.status === 'paid' ? 0 : 1
          if (la !== lb) return la - lb
          if (String(a.slotStart) === String(b.slotStart)) return String(a.courtId) < String(b.courtId) ? -1 : 1
          return String(a.slotStart) < String(b.slotStart) ? -1 : 1
        })
      const total = rows.length
      const slice = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
      const usersByPhone = (await getUsersByPhones(slice.map((b) => b.userPhone as string))) as Map<string, { username?: string }>
      let recorded = 0
      const items = []
      for (const b of slice) {
        const refunds = (await getRefundsByBooking(b.id as string)) as Array<Record<string, unknown>>
        const r = refunds[0] ?? null
        if (r) recorded += 1
        items.push({
          id: b.id,
          playerName: usersByPhone.get(b.userPhone as string)?.username || b.customerName,
          userPhone: b.userPhone,
          slotStart: b.slotStart,
          slotEnd: b.slotEnd,
          amountPaise: b.amountPaise,
          paidPaise: b.paidPaise,
          refund: r
            ? { id: r.id, amountPaise: r.amountPaise, method: r.method, note: r.note ?? '', recordedBy: r.recordedBy, createdAt: r.createdAt }
            : null,
        })
      }
      let recordedAll = recorded
      for (const b of rows.slice((page - 1) * PAGE_SIZE + items.length)) {
        const rs = await getRefundsByBooking(b.id as string)
        if (rs.length > 0) recordedAll += 1
      }
      return NextResponse.json(
        { ok: true, items, total, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)), page, recorded: recordedAll },
        { status: 200 },
      )
    }
    const { getDb } = await import('@/lib/db')
    const db = await getDb()
    const base: Record<string, unknown> = { date, status: { $in: ['pending', 'paid', 'refund-done'] } }
    if (sport !== null) base.sportSlug = sport
    if (court !== null) base.courtId = court
    if (start !== null) base.slotStart = { $gte: start, $lt: end }
    const total = await db.collection('bookings').countDocuments(base)
    const scopedIds = (await db.collection('bookings').find(base).project({ _id: 1 }).toArray()).map((b: { _id: unknown }) => String(b._id))
    const recorded = scopedIds.length > 0 ? await db.collection('refunds').countDocuments({ bookingId: { $in: scopedIds } }) : 0
    const docs = (await db
      .collection('bookings')
      .find(base)
      .sort({ status: 1, slotStart: 1, courtId: 1 })
      .skip((page - 1) * PAGE_SIZE)
      .limit(PAGE_SIZE)
      .toArray()) as Array<Record<string, unknown>>
    const usersByPhone = (await getUsersByPhones(docs.map((d) => d.userPhone as string))) as Map<string, { username?: string }>
    const items = await Promise.all(
      docs.map(async (d: Record<string, unknown>) => {
        const refunds = (await getRefundsByBooking(String(d._id))) as Array<Record<string, unknown>>
        const r = refunds[0] ?? null
        return {
          id: String(d._id),
          playerName: usersByPhone.get(d.userPhone as string)?.username || (d.customerName as string),
          userPhone: d.userPhone as string,
          slotStart: d.slotStart as string,
          slotEnd: d.slotEnd as string,
          amountPaise: d.amountPaise as number,
          paidPaise: d.paidPaise as number,
          refund: r
            ? { id: r.id, amountPaise: r.amountPaise, method: r.method, note: (r.note as string) ?? '', recordedBy: r.recordedBy, createdAt: r.createdAt }
            : null,
        }
      }),
    )
    return NextResponse.json(
      { ok: true, items, total, pages: Math.max(1, Math.ceil(total / PAGE_SIZE)), page, recorded },
      { status: 200 },
    )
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
  const b = body as { bookingId?: unknown; amountPaise?: unknown; method?: unknown; note?: unknown; sport?: unknown; court?: unknown; start?: unknown; end?: unknown }
  if (typeof b.bookingId !== 'string' || !b.bookingId) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }
  if (!validMethod(b.method)) return invalid('method')
  const note = typeof b.note === 'string' ? b.note.trim().slice(0, 200) : ''
  const by = session.user.email ?? session.user.username ?? session.user.id
  const scope = scopeOf(b)
  if (!scope) return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })

  try {
    const id = `rf-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`
    if (process.env.DATA_PROVIDER !== 'atlas') {
      const { bookings } = await import('@/data/mock/booking/bookings.js')
      const { refunds } = await import('@/data/mock/booking/refunds.js')
      const { closures } = await import('@/data/mock/booking/closures.js')
      const { refundSchema } = await import('@/data/schemas')
      const booking = (bookings as Array<{ id: string; sportSlug: string; courtId: string; date: string; slotStart: string; status: string; paidPaise: number }>).find(
        (x) => x.id === b.bookingId,
      )
      if (!booking) return NextResponse.json({ ok: false, code: 'no-booking' }, { status: 404 })
      if (booking.status !== 'pending' && booking.status !== 'paid' && booking.status !== 'refund-done') {
        return invalid('bookingId')
      }
      if (!Number.isInteger(booking.paidPaise) || booking.paidPaise <= 0) return invalid('bookingId')
      if (booking.sportSlug !== (scope.sport ?? booking.sportSlug) || booking.courtId !== (scope.court ?? booking.courtId)) {
        return invalid('bookingId')
      }
      if (scope.start !== null && (booking.slotStart < scope.start || (scope.end !== null && booking.slotStart >= scope.end))) {
        return invalid('bookingId')
      }
      const shut = (closures as Array<{ date: string; sport: string | null; court: string | null; start: string | null; end: string | null }>).some(
        (c) => c.date === booking.date && covers(c, booking),
      )
      if (!shut) return invalid('scope')
      if (!validAmount(b.amountPaise, booking.paidPaise)) return invalid('amountPaise')
      if ((refunds as Array<{ bookingId: string }>).some((r) => r.bookingId === b.bookingId)) {
        return NextResponse.json({ ok: false, code: 'exists' }, { status: 409 })
      }
      if (booking.status === 'pending' || booking.status === 'paid') {
        booking.status = 'refund-done'
        ;(booking as Record<string, unknown>).dayCancel = booking.date
        ;(booking as Record<string, unknown>).dayCancelSport = scope.sport
        ;(booking as Record<string, unknown>).dayCancelCourt = scope.court
        ;(booking as Record<string, unknown>).dayCancelStart = scope.start
        ;(booking as Record<string, unknown>).dayCancelEnd = scope.end
      }
      refunds.push(
        refundSchema.parse({
          id,
          bookingId: b.bookingId,
          amountPaise: b.amountPaise,
          method: b.method,
          note,
          recordedBy: by,
          createdAt: new Date().toISOString(),
        }),
      )
    } else {
      const { getDb } = await import('@/lib/db')
      const db = await getDb()
      const booking = await db.collection('bookings').findOne({ _id: b.bookingId })
      if (!booking) return NextResponse.json({ ok: false, code: 'no-booking' }, { status: 404 })
      if (booking.status !== 'pending' && booking.status !== 'paid' && booking.status !== 'refund-done') {
        return invalid('bookingId')
      }
      if (!Number.isInteger(booking.paidPaise) || booking.paidPaise <= 0) return invalid('bookingId')
      if (booking.sportSlug !== (scope.sport ?? booking.sportSlug) || booking.courtId !== (scope.court ?? booking.courtId)) {
        return invalid('bookingId')
      }
      if (scope.start !== null && (booking.slotStart < scope.start || (scope.end !== null && booking.slotStart >= scope.end))) {
        return invalid('bookingId')
      }
      const shuts = (await db.collection('closures').find({ date: booking.date }).toArray()) as Array<{
        sport: string | null
        court: string | null
        start: string | null
        end: string | null
      }>
      if (
        !shuts.some((c) =>
          covers(c, {
            sportSlug: booking.sportSlug as string,
            courtId: booking.courtId as string,
            slotStart: booking.slotStart as string,
          }),
        )
      ) {
        return invalid('scope')
      }
      if (!validAmount(b.amountPaise, booking.paidPaise)) return invalid('amountPaise')
      if (await db.collection('refunds').findOne({ bookingId: b.bookingId })) {
        return NextResponse.json({ ok: false, code: 'exists' }, { status: 409 })
      }
      if (booking.status === 'pending' || booking.status === 'paid') {
        const flipped = await db.collection('bookings').updateOne(
          { _id: b.bookingId, status: { $in: ['pending', 'paid'] } },
          {
            $set: {
              status: 'refund-done',
              dayCancel: booking.date,
              dayCancelSport: scope.sport,
              dayCancelCourt: scope.court,
              dayCancelStart: scope.start,
              dayCancelEnd: scope.end,
            },
          },
        )
        if ((flipped.matchedCount ?? 0) === 0) return NextResponse.json({ ok: false, code: 'taken' }, { status: 409 })
      }
      await db.collection('refunds').insertOne({
        _id: id,
        bookingId: b.bookingId,
        amountPaise: b.amountPaise,
        method: b.method,
        note,
        recordedBy: by,
        createdAt: new Date().toISOString(),
      })
    }
    const { logAudit } = await import('@/lib/audit.js')
    await logAudit({
      actor: by,
      action: 'refund.record',
      target: id,
      meta: { bookingId: b.bookingId, amountPaise: b.amountPaise, method: b.method },
    })
    return NextResponse.json({ ok: true, id }, { status: 201 })
  } catch {
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }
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
  const b = body as { id?: unknown; amountPaise?: unknown; method?: unknown; note?: unknown }
  if (typeof b.id !== 'string' || !b.id) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }
  const patch: Record<string, unknown> = {}
  if (b.amountPaise !== undefined) {
    if (!Number.isInteger(b.amountPaise) || (b.amountPaise as number) <= 0) return invalid('amountPaise')
    patch.amountPaise = b.amountPaise
  }
  if (b.method !== undefined) {
    if (!validMethod(b.method)) return invalid('method')
    patch.method = b.method
  }
  if (b.note !== undefined) {
    if (typeof b.note !== 'string') return invalid('note')
    patch.note = b.note.trim().slice(0, 200)
  }
  if (Object.keys(patch).length === 0) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }
  const by = session.user.email ?? session.user.username ?? session.user.id

  try {
    if (process.env.DATA_PROVIDER !== 'atlas') {
      const { bookings } = await import('@/data/mock/booking/bookings.js')
      const { refunds } = await import('@/data/mock/booking/refunds.js')
      const row = (refunds as Array<{ id: string; bookingId: string; amountPaise: number }>).find((x) => x.id === b.id)
      if (!row) return NextResponse.json({ ok: false, code: 'no-refund' }, { status: 404 })
      const booking = (bookings as Array<{ id: string; paidPaise: number }>).find((x) => x.id === row.bookingId)
      const paid = booking && Number.isInteger(booking.paidPaise) ? booking.paidPaise : Number.MAX_SAFE_INTEGER
      if (patch.amountPaise !== undefined && !validAmount(patch.amountPaise, paid)) return invalid('amountPaise')
      Object.assign(row, patch)
      return NextResponse.json({ ok: true, id: b.id }, { status: 200 })
    }
    const { getDb } = await import('@/lib/db')
    const db = await getDb()
    const row = await db.collection('refunds').findOne({ _id: b.id })
    if (!row) return NextResponse.json({ ok: false, code: 'no-refund' }, { status: 404 })
    if (patch.amountPaise !== undefined) {
      const booking = await db.collection('bookings').findOne({ _id: row.bookingId })
      const paid = booking && Number.isInteger(booking.paidPaise) ? booking.paidPaise : 0
      if (!validAmount(patch.amountPaise, paid)) return invalid('amountPaise')
    }
    await db.collection('refunds').updateOne({ _id: b.id }, { $set: patch })
    const { logAudit } = await import('@/lib/audit.js')
    await logAudit({ actor: by, action: 'refund.edit', target: b.id, meta: patch as Record<string, unknown> })
    return NextResponse.json({ ok: true, id: b.id }, { status: 200 })
  } catch {
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }
}
