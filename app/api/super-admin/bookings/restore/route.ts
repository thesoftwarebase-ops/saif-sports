import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'

/*
 * POST /api/super-admin/bookings/restore — cancel the cancellation.
 *
 * Only cancelled bookings (never refund-done — that money went back),
 * and only while the slot itself is still free: no live booking, no
 * active hold, not shut, not elapsed. Validation reuses quoteBooking —
 * cancelled rows never count as taken, so the shared quoter checks
 * everything else exactly like a fresh booking. Status rebuilds from
 * money (paid in full → paid, else pending); the cancel reason drops.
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

function coded(err: unknown) {
  const e = err as { code?: string; status?: number; slot?: string }
  if (typeof e?.code === 'string' && typeof e?.status === 'number') return e
  return null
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
  const bookingId = (body as { bookingId?: unknown }).bookingId
  if (typeof bookingId !== 'string' || !bookingId) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }

  try {
    if (process.env.DATA_PROVIDER !== 'atlas') {
      const { bookings } = await import('@/data/mock/booking/bookings.js')
      const row = bookings.find((x) => x.id === bookingId)
      if (!row) return NextResponse.json({ ok: false, code: 'no-booking' }, { status: 404 })
      if (row.status !== 'cancelled') {
        return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
      }
      const clash = bookings.some(
        (x) =>
          x.id !== bookingId &&
          x.courtId === row.courtId &&
          x.date === row.date &&
          x.slotStart === row.slotStart &&
          (x.status === 'pending' || x.status === 'paid'),
      )
      if (clash) return NextResponse.json({ ok: false, code: 'taken' }, { status: 409 })
      row.status = row.paidPaise >= row.amountPaise ? 'paid' : 'pending'
      delete (row as unknown as Record<string, unknown>).cancelReason
      return NextResponse.json({ ok: true, id: bookingId, status: row.status }, { status: 200 })
    }
    const { getDb } = await import('@/lib/db')
    const db = await getDb()
    const booking = await db.collection('bookings').findOne({ _id: bookingId })
    if (!booking) return NextResponse.json({ ok: false, code: 'no-booking' }, { status: 404 })
    if (booking.status !== 'cancelled') {
      return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
    }
    // The slot must still be free: same checks as a fresh booking
    // (cancelled rows never count as taken, so the quoter fits as-is).
    const { quoteBooking } = await import('@/lib/quote.js')
    try {
      await quoteBooking({
        sportSlug: booking.sportSlug,
        date: booking.date,
        slots: [{ courtId: booking.courtId, slotStart: booking.slotStart }],
      })
    } catch (err) {
      const c = coded(err)
      if (c) return NextResponse.json({ ok: false, code: c.code, ...(c.slot ? { slot: c.slot } : {}) }, { status: c.status })
      throw err
    }
    const status = booking.paidPaise >= booking.amountPaise ? 'paid' : 'pending'
    await db.collection('bookings').updateOne(
      { _id: bookingId },
      { $set: { status }, $unset: { cancelReason: '' } },
    )
    const { logAudit } = await import('@/lib/audit.js')
    await logAudit({
      actor: session.user.email ?? session.user.id,
      action: 'booking.restore',
      target: bookingId,
      meta: { status },
    })
    return NextResponse.json({ ok: true, id: bookingId, status }, { status: 200 })
  } catch {
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }
}
