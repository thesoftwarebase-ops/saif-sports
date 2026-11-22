import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import crypto from 'node:crypto'

/*
 * POST /api/bookings — hold + create.
 *
 * Body: { sport, date, mode: 'advance' | 'full', slots: [{ courtId, slotStart }] }
 * One call does the whole reservation, in this order:
 *   1. quote (shared lib — catalog/closure/past/grid/taken checks, server-side prices)
 *   2. holds (5 min from settings.holdMinutes, tagged with one batch id)
 *   3. order (mock today, Razorpay tomorrow — see below)
 *   4. bookings (pending, paid 0) + payments (created, one per booking)
 *   5. holds consumed (pending bookings guard the slots from here)
 * Any failure after step 2 releases that batch's holds — no orphans.
 *
 * One-winner without transactions: the `active_hold_unique` and
 * `booked_slot_unique` partial indexes serialize racers (Atlas M0-class
 * clusters cannot run multi-doc transactions, so unique indexes + cleanup
 * are the serialization point, not withTransaction). Sequential insertOne
 * loops keep every write individually atomic and every id tracked for
 * rollback. Duplicate key on our own batch can only mean someone else
 * won the race → 409 taken.
 *
 * Razorpay migration: this route is the ONLY `createOrder` caller (the
 * future webhook route will be the only verify/normalize caller).
 * Flipping PAYMENTS_PROVIDER=mock → razorpay + live keys changes nothing
 * at any call site — same { amountPaise } in, same order shape out.
 * No Razorpay SDK import may ever appear outside lib/payments.js.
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
  const b = body as { sport?: unknown; date?: unknown; mode?: unknown; slots?: unknown }
  const mode = b.mode === 'advance' || b.mode === 'full' ? b.mode : null
  if (typeof b.sport !== 'string' || typeof b.date !== 'string' || !mode || !Array.isArray(b.slots)) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }

  const { quoteBooking } = await import('@/lib/quote.js')
  let quote: Awaited<ReturnType<typeof quoteBooking>>
  try {
    const { releaseUnpaidExpired } = await import('@/lib/unpaid.js')
    await releaseUnpaidExpired()
    quote = await quoteBooking({ sportSlug: b.sport, date: b.date, slots: b.slots })
  } catch (err) {
    const c = coded(err)
    if (c) return NextResponse.json({ ok: false, code: c.code, ...(c.slot ? { slot: c.slot } : {}) }, { status: c.status })
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }

  const { advanceFor } = await import('@/lib/pricing.js')
  const { unpaidWindowMs } = await import('@/lib/unpaid.js')
  const { getSettings } = await import('@/data/site')
  const liveSettings = await getSettings()
  const unpaidExpiresAtIso = new Date(Date.now() + unpaidWindowMs(liveSettings)).toISOString()
  const stamp = Date.now().toString(36)
  const batch = `hb-${stamp}-${crypto.randomBytes(4).toString('hex')}`
  const now = new Date()
  const userPhone: string = session.user.phone
  const customerName: string = session.user.username ?? 'Player'

  if (process.env.DATA_PROVIDER !== 'atlas') {
    // Mock: single process, no races — bookings land straight in memory.
    // Holds stay invisible here (availability's mock branch reads none),
    // so nothing is written for them; Atlas is the real path.
    const { bookings } = await import('@/data/mock/booking/bookings.js')
    const { payments } = await import('@/data/mock/booking/payments.js')
    const { createOrder } = await import('@/lib/payments.js')
    const order = await createOrder({ amountPaise: mode === 'advance' ? quote.advancePaise : quote.totalPaise, receipt: `${b.sport}-${b.date}-${quote.lines.length}` })
    const made: Array<{ id: string; courtId: string; slotStart: string; slotEnd: string }> = []
    quote.lines.forEach((line, i) => {
      const id = `bk-${stamp}-${i}`
      bookings.push({
        id,
        userPhone,
        customerName,
        sportSlug: b.sport as string,
        date: b.date as string,
        courtId: line.courtId,
        slotStart: line.slotStart,
        slotEnd: line.slotEnd,
        status: 'pending',
        amountPaise: line.pricePaise,
        advancePaise: advanceFor(line.pricePaise, line.advancePercent),
        paidPaise: 0,
        paymentMode: mode,
        unpaidExpiresAt: unpaidExpiresAtIso,
        createdAt: now.toISOString(),
      })
      const due = mode === 'advance' ? advanceFor(line.pricePaise, line.advancePercent) : line.pricePaise
      payments.push({
        id: `pay-${stamp}-${i}`,
        bookingId: id,
        orderId: order.id,
        razorpayPaymentId: `pay_MOCK${crypto.randomBytes(8).toString('hex').toUpperCase()}`,
        amountPaise: due,
        currency: 'INR',
        status: 'created',
        method: 'mock',
        createdAt: now.toISOString(),
      })
      made.push({ id, courtId: line.courtId, slotStart: line.slotStart, slotEnd: line.slotEnd })
    })
    return NextResponse.json(
      { ok: true, order, mode, totalPaise: quote.totalPaise, advancePaise: quote.advancePaise, bookings: made },
      { status: 201 },
    )
  }

  const { getDb } = await import('@/lib/db')
  const db = await getDb()
  const holdsCol = db.collection('slotHolds')
  const bookingsCol = db.collection('bookings')
  const paymentsCol = db.collection('payments')

  const releaseHolds = () => holdsCol.deleteMany({ batch }).catch(() => null)
  const isDup = (err: unknown) =>
    (err as { code?: number })?.code === 11000 ||
    String((err as { message?: string })?.message ?? '').includes('E11000')

  try {
    const settings = liveSettings
    const expiresAt = new Date(now.getTime() + settings.holdMinutes * 60000)

    // Holds first — the unique index decides the race.
    const heldIds: unknown[] = []
    try {
      for (const line of quote.lines) {
        const r = await holdsCol.insertOne({
          batch,
          courtId: line.courtId,
          date: b.date,
          slotStart: line.slotStart,
          sportSlug: b.sport,
          userPhone,
          createdAt: now,
          expiresAt,
        })
        heldIds.push(r.insertedId)
      }
    } catch (err) {
      await releaseHolds()
      if (isDup(err)) return NextResponse.json({ ok: false, code: 'taken' }, { status: 409 })
      throw err
    }

    // Then the order. A live-gateway failure releases the holds.
    let order: { id: string; amount: number; currency: string; receipt: string; status: string }
    try {
      const { createOrder } = await import('@/lib/payments.js')
      order = await createOrder({
        amountPaise: mode === 'advance' ? quote.advancePaise : quote.totalPaise,
        receipt: `${b.sport}-${b.date}-${quote.lines.length}`,
      })
    } catch {
      await releaseHolds()
      return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
    }
    for (const id of heldIds) {
      await holdsCol.updateOne({ _id: id as never }, { $set: { orderId: order.id } }).catch(() => null)
    }

    // Then bookings + payments, one tracked write at a time.
    const made: Array<{ id: string; courtId: string; slotStart: string; slotEnd: string }> = []
    const madeBookingIds: unknown[] = []
    try {
      for (let i = 0; i < quote.lines.length; i += 1) {
        const line = quote.lines[i]!
        const id = `bk-${stamp}-${i}`
        const lineAdvance = advanceFor(line.pricePaise, line.advancePercent)
        const due = mode === 'advance' ? lineAdvance : line.pricePaise
        const booking = {
          _id: id,
          userPhone,
          customerName,
          sportSlug: b.sport,
          date: b.date,
          courtId: line.courtId,
          slotStart: line.slotStart,
          slotEnd: line.slotEnd,
          status: 'pending',
          amountPaise: line.pricePaise,
          advancePaise: lineAdvance,
          paidPaise: 0,
          paymentMode: mode,
          unpaidExpiresAt: new Date(unpaidExpiresAtIso),
          orderId: order.id,
          createdAt: now.toISOString(),
        }
        await bookingsCol.insertOne(booking as never)
        madeBookingIds.push(id)
        await paymentsCol.insertOne({
          _id: `pay-${stamp}-${i}`,
          bookingId: id,
          orderId: order.id,
          razorpayPaymentId: `pay_MOCK${crypto.randomBytes(8).toString('hex').toUpperCase()}`,
          amountPaise: due,
          currency: 'INR',
          status: 'created',
          method: 'mock',
          createdAt: now.toISOString(),
        } as never)
        made.push({ id, courtId: line.courtId, slotStart: line.slotStart, slotEnd: line.slotEnd })
      }
    } catch (err) {
      if (madeBookingIds.length > 0) {
        await bookingsCol.deleteMany({ _id: { $in: madeBookingIds } } as never).catch(() => null)
        await paymentsCol.deleteMany({ bookingId: { $in: madeBookingIds } } as never).catch(() => null)
      }
      await releaseHolds()
      if (isDup(err)) return NextResponse.json({ ok: false, code: 'taken' }, { status: 409 })
      throw err
    }

    // Pending bookings guard the slots now — holds are consumed.
    await releaseHolds()

    const { logAudit } = await import('@/lib/audit.js')
    await logAudit({
      actor: userPhone,
      action: 'booking.create',
      target: order.id,
      meta: { sport: b.sport, date: b.date, mode, slots: made.length, totalPaise: quote.totalPaise },
    })

    return NextResponse.json(
      {
        ok: true,
        order,
        mode,
        totalPaise: quote.totalPaise,
        advancePaise: quote.advancePaise,
        amountPaise: mode === 'advance' ? quote.advancePaise : quote.totalPaise,
        bookings: made,
      },
      { status: 201 },
    )
  } catch {
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }
}
