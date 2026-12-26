import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import crypto from 'node:crypto'

/*
 * POST /api/super-admin/bookings/record-payment — cash/GPay received at
 * the counter for a booking's slot balance.
 *
 * Body { bookingId, amountPaise, method: 'cash' | 'gpay' }. Writes one
 * captured payment row and bumps the booking's paid figure in the same
 * call (payment first, booking guarded second; a failed booking write
 * voids the payment so money can never be recorded without landing).
 * Guards mirror the player pay wall: pending/paid only, 1..balance,
 * and never on shut-covered bookings (those are refunded, not topped
 * up). Admin + super-admin (same gate as the booking room).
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

function creditFailure(code: string) {
  if (code === 'overpay' || code === 'invalid') return invalid('amountPaise')
  if (code === 'no-booking') return NextResponse.json({ ok: false, code: 'no-booking' }, { status: 404 })
  if (code === 'not-live') return invalid('bookingId')
  return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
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
  const b = body as { bookingId?: unknown; amountPaise?: unknown; method?: unknown }
  if (typeof b.bookingId !== 'string' || !b.bookingId) {
    return NextResponse.json({ ok: false, code: 'no-booking' }, { status: 404 })
  }
  if (b.method !== 'cash' && b.method !== 'gpay') return invalid('method')

  const by = session.user.email ?? session.user.username ?? session.user.id
  let insertedPaymentId: string | null = null

  try {
    const { closureForBlock } = await import('@/lib/closures.js')
    const {
      getBooking,
      getPaymentsByBooking,
      getSports,
      getCourts,
      getClosures,
      savePaymentRow,
      creditBookingPaid,
      voidPaymentRow,
    } = await import('@/data/site')

    const booking = await getBooking(b.bookingId)
    if (!booking) return NextResponse.json({ ok: false, code: 'no-booking' }, { status: 404 })
    if (booking.status !== 'pending' && booking.status !== 'paid') return invalid('bookingId')

    const sports = await getSports()
    const courtsBySport = await Promise.all(sports.map((s: { slug: string }) => getCourts(s.slug)))
    const courtSport = new Map<string, string>()
    sports.forEach((s: { slug: string }, i: number) => {
      for (const c of courtsBySport[i] as Array<{ id: string; sportId?: string }>) {
        courtSport.set(c.id, c.sportId ?? s.slug)
      }
    })
    const closures = (await getClosures()) as Array<{
      date: string
      sport: string | null
      court: string | null
      start: string | null
      end: string | null
    }>
    const shut = closures.some(
      (c) =>
        c.date === booking.date &&
        closureForBlock([c], {
          sportId: courtSport.get(booking.courtId) ?? booking.sportSlug,
          courtId: booking.courtId,
          start: booking.slotStart,
        }) !== null,
    )
    if (shut) return NextResponse.json({ ok: false, code: 'shut' }, { status: 422 })

    const balance = booking.amountPaise - booking.paidPaise
    const amountPaise = b.amountPaise
    if (!Number.isInteger(amountPaise) || (amountPaise as number) < 1 || (amountPaise as number) > balance) {
      return invalid('amountPaise')
    }

    const prior = await getPaymentsByBooking(booking.id)
    const orderId =
      (prior.map((p: { orderId?: string }) => p.orderId).filter(Boolean).pop() as string | undefined) ??
      `manual-${Date.now().toString(36)}`
    const pid = `pay-manual-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`
    insertedPaymentId = pid
    await savePaymentRow({
      id: pid,
      bookingId: booking.id,
      orderId,
      razorpayPaymentId: `pay_MANUAL${crypto.randomBytes(8).toString('hex').toUpperCase()}`,
      amountPaise: amountPaise as number,
      currency: 'INR',
      status: 'captured',
      method: b.method,
      createdAt: new Date().toISOString(),
    })

    const credited = await creditBookingPaid(booking.id, amountPaise as number)
    if (!credited.ok) {
      await voidPaymentRow(pid).catch(() => false)
      insertedPaymentId = null
      return creditFailure(credited.code)
    }
    insertedPaymentId = null

    const { logAudit } = await import('@/lib/audit.js')
    await logAudit({
      actor: by,
      action: 'bookings.recordPayment',
      target: booking.id,
      meta: { amount: amountPaise, method: b.method },
    })
    return NextResponse.json(
      { ok: true, paidPaise: credited.paidPaise, status: credited.status },
      { status: 200 },
    )
  } catch {
    if (insertedPaymentId) {
      try {
        const { voidPaymentRow } = await import('@/data/site')
        await voidPaymentRow(insertedPaymentId)
      } catch {
        // Best-effort void; the original failure still answers 503.
      }
    }
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }
}
