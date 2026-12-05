import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import crypto from 'node:crypto'

/*
 * POST /api/bookings — hold + order (reserve, no booking rows yet).
 *
 * Body: { sport, date, mode: 'advance' | 'full', slots: [{ courtId, slotStart }] }
 * One call reserves the slots, in this order:
 *   1. release unpaid-expired rows (abandoned reserves never block)
 *   2. quote (shared lib — catalog/closure/past/grid/taken checks, server-side prices)
 *   3. refuse a zero-amount order (a ₹0 order can never be paid)
 *   4. holds (5 min from settings.holdMinutes, tagged with one batch id)
 *   5. order (Mock adapter or Razorpay, chosen by the global mode)
 *   6. intent (what the player picked — the capture step turns it into
 *      real bookings only after money is verified, so a ₹0-paid booking
 *      can never be created by abandoning the sheet)
 * Any failure after step 4 releases that batch's holds — no orphans.
 * Booking rows are born ONLY in the capture step, paid from the first paise.
 * Abandoning the sheet leaves expiring holds and an order with no bookings.
 *
 * One-winner without transactions: the `active_hold_unique` and
 * `booked_slot_unique` partial indexes serialize racers (Atlas M0-class
 * clusters cannot run multi-doc transactions, so unique indexes + cleanup
 * are the serialization point, not withTransaction). Sequential insertOne
 * loops keep every write individually atomic and every id tracked for
 * rollback. Duplicate key on our own batch can only mean someone else
 * won the race → 409 taken.
 *
 * Payment seam: this route and the balance route are the only `createOrder`
 * callers; the Razorpay webhook is the only verify/normalize caller. The
 * global Mock/Live mode chooses the adapter — same { amountPaise } in, same
 * order shape out. No Razorpay SDK import may ever appear outside
 * lib/payments.js.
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

  // A ₹0 order can never be paid (misconfigured zero advance) — refuse
  // it before anything is held, so it can never become a booking.
  const orderPaise = mode === 'advance' ? quote.advancePaise : quote.totalPaise
  if (!Number.isInteger(orderPaise) || orderPaise <= 0) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }

  if (process.env.DATA_PROVIDER !== 'atlas') {
    // Mock: single process, no races — the intent banks the pick and the
    // capture step turns it into rows. Nothing bookable is written here.
    const { intents } = await import('@/data/mock/booking/intents.js')
    const { createOrder } = await import('@/lib/payments.js')
    const order = await createOrder({ amountPaise: orderPaise, receipt: `${b.sport}-${b.date}-${quote.lines.length}` })
    // The order is a real row (same shape as a counter sale): one sale,
    // every slot inside it.
    const { createOrderRecord } = await import('@/lib/orders.js')
    await createOrderRecord({
      id: order.id,
      source: 'app',
      userPhone,
      customerName,
      sportSlug: b.sport as string,
      date: b.date as string,
      mode,
      method: null,
      lines: quote.lines,
      amountPaise: quote.totalPaise,
      paidPaise: orderPaise,
    })
    const holdExpiresAt = new Date(Date.now() + liveSettings.holdMinutes * 60000).toISOString()
    intents.push({
      orderId: order.id,
      userPhone,
      customerName,
      sportSlug: b.sport as string,
      date: b.date as string,
      mode,
      lines: quote.lines.map((line) => ({
        courtId: line.courtId,
        slotStart: line.slotStart,
        slotEnd: line.slotEnd,
        pricePaise: line.pricePaise,
        advancePaise: advanceFor(line.pricePaise, line.advancePercent),
      })),
      unpaidExpiresAt: unpaidExpiresAtIso,
      createdAt: now.toISOString(),
    })
    return NextResponse.json(
      { ok: true, order, mode, totalPaise: quote.totalPaise, advancePaise: quote.advancePaise, holdExpiresAt },
      { status: 201 },
    )
  }

  const { getDb } = await import('@/lib/db')
  const db = await getDb()
  const holdsCol = db.collection('slotHolds')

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
          mode,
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
        amountPaise: orderPaise,
        receipt: `${b.sport}-${b.date}-${quote.lines.length}`,
      })
    } catch {
      await releaseHolds()
      return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
    }
    for (const id of heldIds) {
      await holdsCol.updateOne({ _id: id as never }, { $set: { orderId: order.id } }).catch(() => null)
    }
    // The order is a real row (same shape as a counter sale): one sale,
    // every slot inside it.
    {
      const { createOrderRecord } = await import('@/lib/orders.js')
      await createOrderRecord({
        id: order.id,
        source: 'app',
        userPhone,
        customerName,
        sportSlug: b.sport as string,
        date: b.date as string,
        mode,
        method: null,
        lines: quote.lines,
        amountPaise: quote.totalPaise,
        paidPaise: orderPaise,
      })
    }

    // Intent banked — bookings are born at capture, paid from the start.
    try {
      await db.collection('bookingIntents').insertOne({
        _id: order.id,
        userPhone,
        customerName,
        sportSlug: b.sport,
        date: b.date,
        mode,
        lines: quote.lines.map((line) => ({
          courtId: line.courtId,
          slotStart: line.slotStart,
          slotEnd: line.slotEnd,
          pricePaise: line.pricePaise,
          advancePaise: advanceFor(line.pricePaise, line.advancePercent),
        })),
        unpaidExpiresAt: new Date(unpaidExpiresAtIso),
        createdAt: now,
      })
    } catch {
      await db.collection('bookingIntents').deleteMany({ _id: order.id }).catch(() => null)
      await releaseHolds()
      return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
    }

    const { logAudit } = await import('@/lib/audit.js')
    await logAudit({
      actor: userPhone,
      action: 'booking.reserve',
      target: order.id,
      meta: { sport: b.sport, date: b.date, mode, slots: quote.lines.length, totalPaise: quote.totalPaise },
    })

    return NextResponse.json(
      {
        ok: true,
        order,
        mode,
        totalPaise: quote.totalPaise,
        advancePaise: quote.advancePaise,
        amountPaise: orderPaise,
        holdExpiresAt: expiresAt.toISOString(),
      },
      { status: 201 },
    )
  } catch {
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }
}
