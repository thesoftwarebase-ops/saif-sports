import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import crypto from 'node:crypto'

/*
 * POST /api/payments/balance — pay a whole order, or a legacy booking
 * that has no order.
 *
 * Body: { orderId } for an app order, or { bookingId } only for a legacy
 * booking with no order id. The order is the payment unit: a booking that
 * belongs to an order can never be topped up on its own. Validates
 * ownership, pending status, and a real balance, then mints a fresh order
 * for exactly the balance + open charges via the adapter. Shut-covered
 * bookings are never charged: a single legacy tap gets a 422, whole orders
 * simply leave them out. Settles through the SAME applyCapture()/webhook
 * path as every other payment — this route never moves money itself.
 */

type BalanceBooking = {
  _id: unknown
  userPhone?: string
  orderId?: string | null
  status?: string
  amountPaise?: number
  paidPaise?: number
}

type BalancePayment = {
  bookingId?: string
  orderId?: string | null
  chargeId?: string | null
  status?: string
  createdAt?: string
}

function parentOrderId(booking: BalanceBooking, payments: BalancePayment[]) {
  const direct = typeof booking.orderId === 'string' && booking.orderId ? booking.orderId : null
  if (direct) return direct
  // Old sales predate the booking.orderId backfill. Their sale order is
  // the first non-charge payment, never a later balance order.
  const first = payments
    .filter((p) => p.status === 'captured' && !p.chargeId && typeof p.orderId === 'string' && p.orderId)
    .sort((a, b) => String(a.createdAt ?? '').localeCompare(String(b.createdAt ?? '')))[0]
  return first?.orderId ?? null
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

  const jar = await cookies()
  const { sessionUser } = await import('@/lib/auth.js')
  const session = await sessionUser(jar.get('saif_access')?.value)
  if (!session) return NextResponse.json({ ok: false, code: 'unauthorized' }, { status: 401 })
  if (session.role !== 'player') return NextResponse.json({ ok: false, code: 'forbidden' }, { status: 403 })

  const body = (await request.json().catch(() => null)) as { bookingId?: unknown; orderId?: unknown } | null
  if (!body) {
    return NextResponse.json({ ok: false, code: 'bad-body' }, { status: 400 })
  }
  const bookingId = typeof body.bookingId === 'string' && body.bookingId ? body.bookingId : null
  const orderRef = typeof body.orderId === 'string' && body.orderId ? body.orderId : null
  if (!bookingId && !orderRef) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }

  try {
    const { releaseUnpaidExpired } = await import('@/lib/unpaid.js')
    await releaseUnpaidExpired()
    if (process.env.DATA_PROVIDER !== 'atlas') {
      return NextResponse.json({ ok: false, code: 'no-booking' }, { status: 404 })
    }
    const { getDb } = await import('@/lib/db')
    const db = await getDb()
    // Shut slots take no more money: a booking a shutdown covers can only
    // be refunded, never topped up. Single taps are refused outright; whole
    // orders pay on with the covered bookings left out.
    //
    // The order is the payment unit. A booking that has a parent order can
    // never use the bookingId path: that is exactly how one slot of a
    // multi-slot app order used to be paid alone. Only a genuine legacy
    // booking with no order id may use it.
    let targets: BalanceBooking[] = []
    if (orderRef) {
      const [direct, refPays] = await Promise.all([
        db.collection('bookings').find({ orderId: orderRef }).toArray(),
        db.collection('payments').find({ orderId: orderRef }).toArray(),
      ])
      const directBookings = direct as BalanceBooking[]
      const directIds = new Set(directBookings.map((b) => String(b._id)))
      const paymentBookingIds = [
        ...new Set(
          (refPays as BalancePayment[])
            .map((p) => p.bookingId)
            .filter((id): id is string => typeof id === 'string' && !directIds.has(id)),
        ),
      ]
      const viaPayments = paymentBookingIds.length
        ? ((await db
            .collection('bookings')
            .find({ _id: { $in: paymentBookingIds } })
            .toArray()) as BalanceBooking[])
        : []
      targets = [...directBookings, ...viaPayments]
      if (targets.length === 0) {
        return NextResponse.json({ ok: false, code: 'no-booking' }, { status: 404 })
      }
      for (const t of targets) {
        if (t.userPhone !== session.user.phone) {
          return NextResponse.json({ ok: false, code: 'no-booking' }, { status: 404 })
        }
      }
      // A balance-order id or charge-order id can also appear in payments.
      // Only the booking's actual parent order may be paid as a whole.
      const allPays = (await db
        .collection('payments')
        .find({ bookingId: { $in: targets.map((t) => String(t._id)) } })
        .toArray()) as BalancePayment[]
      for (const t of targets) {
        const pays = allPays.filter((p) => p.bookingId === String(t._id))
        if (parentOrderId(t, pays) !== orderRef) {
          return NextResponse.json({ ok: false, code: 'order-mismatch' }, { status: 422 })
        }
      }
    } else if (bookingId) {
      const one = (await db.collection('bookings').findOne({ _id: bookingId })) as BalanceBooking | null
      if (one) {
        if (one.userPhone !== session.user.phone) {
          return NextResponse.json({ ok: false, code: 'no-booking' }, { status: 404 })
        }
        const pays = (await db.collection('payments').find({ bookingId }).toArray()) as BalancePayment[]
        if (parentOrderId(one, pays)) {
          return NextResponse.json({ ok: false, code: 'order-payment-required' }, { status: 422 })
        }
        targets = [one]
      }
    }
    if (targets.length === 0) {
      return NextResponse.json({ ok: false, code: 'no-booking' }, { status: 404 })
    }
    // Whole-order pay: closed slots are history and must not block the
    // live ones. A legacy single-booking tap on a closed slot is still refused.
    const { payableTargets } = await import('@/lib/booking-orders.js')
    const payable = payableTargets(targets as Array<{ status?: string }>, { wholeOrder: !!orderRef })
    if (payable.error) {
      return NextResponse.json({ ok: false, code: payable.error }, { status: 422 })
    }
    targets = payable.targets as typeof targets
    const { getClosures, getSports, getCourts } = await import('@/data/site')
    const { closureForBlock } = await import('@/lib/closures.js')
    const [allClosures, allSports] = await Promise.all([getClosures(), getSports()])
    const courtsBySport = await Promise.all(allSports.map((s: { slug: string }) => getCourts(s.slug)))
    const courtSport = new Map<string, string>()
    allSports.forEach((s: { slug: string }, i: number) => {
      for (const c of courtsBySport[i] as Array<{ id: string; sportId?: string }>) {
        courtSport.set(c.id, c.sportId ?? s.slug)
      }
    })
    const shutSet = new Set(
      (targets as Array<{ _id: unknown; date: string; sportSlug: string; courtId: string; slotStart: string; status: string }>).filter(
        (t) =>
          t.status !== 'refund-done' &&
          closureForBlock(
            (allClosures as Array<{ date: string; sport: string | null; court: string | null; start: string | null; end: string | null; note: string }>).filter(
              (c) => c.date === t.date,
            ),
            { sportId: courtSport.get(t.courtId) ?? t.sportSlug, courtId: t.courtId, start: t.slotStart },
          ) !== null,
      ).map((t) => String(t._id)),
    )
    if (bookingId && shutSet.size > 0) {
      return NextResponse.json({ ok: false, code: 'shut' }, { status: 422 })
    }
    const open = (targets as Array<{ _id: unknown }>).filter((t) => !shutSet.has(String(t._id)))
    if (open.length === 0) {
      return NextResponse.json({ ok: false, code: 'shut' }, { status: 422 })
    }
    targets = open as Array<{ _id: unknown }>
    const lines: Array<{ bookingId: string; balance: number; charges: Array<{ id: string; amountPaise: number }> }> = []
    for (const t of targets as Array<{ _id: unknown; amountPaise: number; paidPaise?: number }>) {
      const bid = String(t._id)
      const balance = t.amountPaise - (t.paidPaise ?? 0)
      const dueCharges = await db
        .collection('extraCharges')
        .find({ bookingId: bid, status: 'pending', paymentMode: 'pending' })
        .toArray()
      lines.push({
        bookingId: bid,
        balance,
        charges: dueCharges.map((c: { _id: unknown; amountPaise: number }) => ({
          id: String(c._id),
          amountPaise: c.amountPaise,
        })),
      })
    }
    const due = lines.reduce(
      (n, l) => n + l.balance + l.charges.reduce((m, c) => m + c.amountPaise, 0),
      0,
    )
    if (!Number.isInteger(due) || due <= 0) {
      return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
    }
    const bookingIds = lines.map((l) => l.bookingId)
    // Explicit Pay taps supersede anything open: void every created
    // payment in scope (fresh or stale — none moved money) and mint one
    // order for the full amount now due. No 409 dead ends on retry.
    const voided = await db
      .collection('payments')
      .updateMany({ bookingId: { $in: bookingIds }, status: 'created' }, { $set: { status: 'failed' } })

    const { createOrder } = await import('@/lib/payments.js')
    const stamp = Date.now().toString(36)
    const order = await createOrder({ amountPaise: due, receipt: `bal-${bookingIds[0]}` })
    const fresh: Array<Record<string, unknown>> = []
    lines.forEach((l, li) => {
      if (l.balance > 0) {
        fresh.push({
          _id: `pay-${stamp}-b${li}`,
          bookingId: l.bookingId,
          orderId: order.id,
          razorpayPaymentId: `pay_MOCK${crypto.randomBytes(8).toString('hex').toUpperCase()}`,
          amountPaise: l.balance,
          currency: 'INR',
          status: 'created',
          method: 'mock',
          createdAt: new Date().toISOString(),
        })
      }
      l.charges.forEach((c, i) => {
        fresh.push({
          _id: `pay-${stamp}-b${li}x${i}`,
          bookingId: l.bookingId,
          chargeId: c.id,
          orderId: order.id,
          razorpayPaymentId: `pay_MOCK${crypto.randomBytes(8).toString('hex').toUpperCase()}`,
          amountPaise: c.amountPaise,
          currency: 'INR',
          status: 'created',
          method: 'mock',
          createdAt: new Date().toISOString(),
        })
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
      meta: { bookings: bookingIds, due, voidedOpen: voided.modifiedCount, shutSkipped: [...shutSet] },
    })
    return NextResponse.json(
      {
        ok: true,
        order,
        bookingIds,
        due,
      },
      { status: 201 },
    )
  } catch {
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }
}
