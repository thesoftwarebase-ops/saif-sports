import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import crypto from 'node:crypto'

/*
 * POST|PATCH /api/super-admin/refunds — the refund ledger.
 *
 * A Refund-done marking says the money went back; this row proves it:
 * how much, by which hand (cash/GPay), with an optional note, stamped
 * with who recorded it and when. One row per booking — a second record
 * is a 409, edits fix the first. Bounds always re-check against the
 * booking's paid money (amount 1..paidPaise). History is permanent:
 * reverts never delete these rows.
 */

async function staffSession() {
  const jar = await cookies()
  const { sessionUser } = await import('@/lib/auth.js')
  const session = await sessionUser(jar.get('saif_access')?.value)
  if (!session || (session.role !== 'admin' && session.role !== 'super-admin')) return null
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
  const b = body as { bookingId?: unknown; amountPaise?: unknown; method?: unknown; note?: unknown }
  if (typeof b.bookingId !== 'string' || !b.bookingId) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }
  if (!validMethod(b.method)) return invalid('method')
  const note = typeof b.note === 'string' ? b.note.trim().slice(0, 200) : ''
  const by = session.user.email ?? session.user.username ?? session.user.id

  try {
    const id = `rf-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`
    if (process.env.DATA_PROVIDER !== 'atlas') {
      const { bookings } = await import('@/data/mock/booking/bookings.js')
      const { refunds } = await import('@/data/mock/booking/refunds.js')
      const { refundSchema } = await import('@/data/schemas')
      const booking = (bookings as Array<{ id: string; status: string; paidPaise: number }>).find((x) => x.id === b.bookingId)
      if (!booking) return NextResponse.json({ ok: false, code: 'no-booking' }, { status: 404 })
      if (booking.status !== 'refund-done' || !Number.isInteger(booking.paidPaise) || booking.paidPaise <= 0) {
        return invalid('bookingId')
      }
      if (!validAmount(b.amountPaise, booking.paidPaise)) return invalid('amountPaise')
      if ((refunds as Array<{ bookingId: string }>).some((r) => r.bookingId === b.bookingId)) {
        return NextResponse.json({ ok: false, code: 'exists' }, { status: 409 })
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
      if (booking.status !== 'refund-done' || !Number.isInteger(booking.paidPaise) || booking.paidPaise <= 0) {
        return invalid('bookingId')
      }
      if (!validAmount(b.amountPaise, booking.paidPaise)) return invalid('amountPaise')
      if (await db.collection('refunds').findOne({ bookingId: b.bookingId })) {
        return NextResponse.json({ ok: false, code: 'exists' }, { status: 409 })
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
