import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import crypto from 'node:crypto'

/*
 * POST /api/payments/balance — pay the remainder of one booking.
 *
 * Body: { bookingId }. Validates ownership, pending status, and a real
 * balance, refuses when a payment is already in flight (409), then mints
 * a fresh order for exactly the balance + one created payment via the
 * adapter. Settles through the SAME applyCapture()/webhook path as
 * every other payment — this route never moves money itself.
 */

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

  const jar = await cookies()
  const { sessionUser } = await import('@/lib/auth.js')
  const session = await sessionUser(jar.get('saif_access')?.value)
  if (!session) return NextResponse.json({ ok: false, code: 'unauthorized' }, { status: 401 })
  if (session.role !== 'player') return NextResponse.json({ ok: false, code: 'forbidden' }, { status: 403 })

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
      return NextResponse.json({ ok: false, code: 'no-booking' }, { status: 404 })
    }
    const { getDb } = await import('@/lib/db')
    const db = await getDb()
    const booking = await db.collection('bookings').findOne({ _id: bookingId })
    if (!booking || booking.userPhone !== session.user.phone) {
      return NextResponse.json({ ok: false, code: 'no-booking' }, { status: 404 })
    }
    if (booking.status !== 'pending') {
      return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
    }
    const balance = booking.amountPaise - (booking.paidPaise ?? 0)
    const dueCharges = await db
      .collection('extraCharges')
      .find({ bookingId, status: 'pending', paymentMode: 'pending' })
      .toArray()
    const chargesTotal = dueCharges.reduce((n: number, c: { amountPaise: number }) => n + c.amountPaise, 0)
    const due = balance + chargesTotal
    if (!Number.isInteger(balance) || !Number.isInteger(due) || due <= 0) {
      return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
    }
    const inflight = await db.collection('payments').findOne({ bookingId, status: 'created' })
    if (inflight) {
      // A checkout opened minutes ago is probably still on screen —
      // don't mint a second order behind it. Older than the hold window,
      // the attempt is abandoned: void it and let a fresh order through.
      // (Voided rows never moved money; the audit entry says why.)
      const { getSettings } = await import('@/data/site')
      const settings = await getSettings()
      const ageMs = Date.now() - new Date(inflight.createdAt).getTime()
      if (ageMs < settings.holdMinutes * 60000) {
        return NextResponse.json({ ok: false, code: 'exists' }, { status: 409 })
      }
    }
    const voided = await db.collection('payments').updateMany({ bookingId, status: 'created' }, { $set: { status: 'failed' } })

    const { createOrder } = await import('@/lib/payments.js')
    const stamp = Date.now().toString(36)
    const order = await createOrder({ amountPaise: due, receipt: `bal-${bookingId}` })
    const fresh: Array<Record<string, unknown>> = []
    if (balance > 0) {
      fresh.push({
        _id: `pay-${stamp}`,
        bookingId,
        orderId: order.id,
        razorpayPaymentId: `pay_MOCK${crypto.randomBytes(8).toString('hex').toUpperCase()}`,
        amountPaise: balance,
        currency: 'INR',
        status: 'created',
        method: 'mock',
        createdAt: new Date().toISOString(),
      })
    }
    dueCharges.forEach((c: { _id: unknown; amountPaise: number }, i: number) => {
      fresh.push({
        _id: `pay-${stamp}-x${i}`,
        bookingId,
        chargeId: String(c._id),
        orderId: order.id,
        razorpayPaymentId: `pay_MOCK${crypto.randomBytes(8).toString('hex').toUpperCase()}`,
        amountPaise: c.amountPaise,
        currency: 'INR',
        status: 'created',
        method: 'mock',
        createdAt: new Date().toISOString(),
      })
    })
    for (const doc of fresh) {
      await db.collection('payments').insertOne(doc as never)
    }

    const { logAudit } = await import('@/lib/audit.js')
    await logAudit({
      actor: session.user.phone,
      action: 'payment.balance',
      target: order.id,
      meta: { bookingId, balance, charges: chargesTotal, voidedStale: voided.modifiedCount },
    })
    return NextResponse.json(
      {
        ok: true,
        order,
        bookingId,
        balance,
        charges: dueCharges.map((c: { _id: unknown; amountPaise: number }) => ({
          id: String(c._id),
          amountPaise: c.amountPaise,
        })),
        due,
      },
      { status: 201 },
    )
  } catch {
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }
}
