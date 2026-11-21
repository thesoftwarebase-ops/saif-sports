import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'

/*
 * POST /api/super-admin/bookings/cancel — paid no-show cancel.
 *
 * Brief §6: Admin/Super-Admin cancels a booking the player paid for
 * (advance or full) but did not show up. The amount paid is NOT
 * refunded; any pending balance dies with the booking (cancelled rows
 * leave every owed query automatically). Unpaid bookings need no
 * cancel — they fail into cancellation on their own. Whole-day
 * cancel + "Refund done" is the next slice, not this route.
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
  const bookingId = (body as { bookingId?: unknown; reason?: unknown }).bookingId
  if (typeof bookingId !== 'string' || !bookingId) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }
  const rawReason = (body as { reason?: unknown }).reason
  // Optional by design: blank means no reason is stored or shown.
  const reason = typeof rawReason === 'string' ? rawReason.trim().slice(0, 500) : ''

  try {
    if (process.env.DATA_PROVIDER !== 'atlas') {
      const { bookings } = await import('@/data/mock/booking/bookings.js')
      const row = bookings.find((x) => x.id === bookingId)
      if (!row) return NextResponse.json({ ok: false, code: 'no-booking' }, { status: 404 })
      if (row.status === 'cancelled' || row.status === 'refund-done') {
        return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
      }
      if (!Number.isInteger(row.paidPaise) || row.paidPaise <= 0) {
        return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
      }
      row.status = 'cancelled'
      if (reason) (row as unknown as Record<string, unknown>).cancelReason = reason
      return NextResponse.json({ ok: true, id: bookingId }, { status: 200 })
    }
    const { getDb } = await import('@/lib/db')
    const db = await getDb()
    const booking = await db.collection('bookings').findOne({ _id: bookingId })
    if (!booking) return NextResponse.json({ ok: false, code: 'no-booking' }, { status: 404 })
    if (booking.status === 'cancelled' || booking.status === 'refund-done') {
      return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
    }
    if (!Number.isInteger(booking.paidPaise) || booking.paidPaise <= 0) {
      // Unpaid bookings are never cancelled by hand — they fail into
      // cancellation when their payments fail.
      return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
    }
    await db.collection('bookings').updateOne(
      { _id: bookingId },
      reason ? { $set: { status: 'cancelled', cancelReason: reason } } : { $set: { status: 'cancelled' } },
    )
    const { logAudit } = await import('@/lib/audit.js')
    await logAudit({
      actor: session.user.email ?? session.user.id,
      action: 'booking.cancel',
      target: bookingId,
      meta: { paidPaise: booking.paidPaise, amountPaise: booking.amountPaise, reason: reason || null },
    })
    return NextResponse.json({ ok: true, id: bookingId }, { status: 200 })
  } catch {
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }
}
