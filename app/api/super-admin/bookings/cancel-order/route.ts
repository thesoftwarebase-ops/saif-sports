import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'

/*
 * POST /api/super-admin/bookings/cancel-order — cancel a whole order.
 *
 * One tap retires a no-show sale: every live booking of the order with
 * money on it is cancelled under the EXACT rules of the single cancel
 * route (paid stays, pending balance dies, unpaid rows are never touched
 * by hand). Bookings already cancelled or refund-done are skipped, not
 * failed, so re-tapping finishes a partial sweep instead of erroring.
 * Answers { ok, orderId, cancelled: [ids], skipped: [{ id, code }] }.
 * One audit row per cancelled booking — same shape as single cancel —
 * so the trail reads identically. Admin + super-admin.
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
  const b = body as { orderId?: unknown; reason?: unknown }
  const orderId = typeof b.orderId === 'string' && b.orderId.length > 0 && b.orderId.length <= 200 ? b.orderId : null
  if (!orderId) return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  const rawReason = b.reason
  const reason = typeof rawReason === 'string' ? rawReason.trim().slice(0, 500) : ''
  const by = session.user.email ?? session.user.id

  try {
    const { getBookingsByOrderId, setBookingsCancelled } = await import('@/data/site')
    // The order's slots: the booking rows carry the order id, and the
    // payments carry it too (an unpaid slot has no payment row, so the
    // bookings are the real source).
    const orderBookings = await getBookingsByOrderId(orderId)
    if (orderBookings.length === 0) return NextResponse.json({ ok: false, code: 'no-order' }, { status: 404 })
    const cancelled: string[] = []
    const freed: string[] = []
    const skipped: Array<{ id: string; code: string }> = []
    for (const row of orderBookings) {
      const id = row.id
      if (row.status === 'cancelled' || row.status === 'refund-done') {
        skipped.push({ id, code: 'already-closed' })
        continue
      }
      if (row.status !== 'pending' && row.status !== 'paid') {
        skipped.push({ id, code: 'not-live' })
        continue
      }
      // Paid slots keep their money (no refunds, ever). Unpaid slots
      // hold nothing, so they are freed with the order — otherwise a
      // cancelled sale would keep blocking its court.
      if (!Number.isInteger(row.paidPaise) || row.paidPaise <= 0) {
        freed.push(id)
      }
      cancelled.push(id)
    }
    if (cancelled.length === 0) {
      return NextResponse.json({ ok: false, code: 'nothing-to-cancel', skipped }, { status: 422 })
    }
    await setBookingsCancelled(cancelled, reason)
    const { logAudit } = await import('@/lib/audit.js')
    for (const id of cancelled) {
      const row = orderBookings.find((b: { id: string }) => b.id === id)!
      await logAudit({
        actor: by,
        action: 'booking.cancel',
        target: id,
        meta: { orderId, paidPaise: row.paidPaise, amountPaise: row.amountPaise, reason: reason || null },
      })
    }
    return NextResponse.json({ ok: true, orderId, cancelled, freed, skipped }, { status: 200 })
  } catch {
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }
}
