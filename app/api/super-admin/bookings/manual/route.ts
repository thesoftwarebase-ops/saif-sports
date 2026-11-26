import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import crypto from 'node:crypto'

/*
 * POST /api/super-admin/bookings/manual — staff counter booking.
 *
 * Walk-in (or phone) sale in one call: slots across one or several
 * courts, validated through the SAME quoteBooking as player bookings
 * (taken / shut / elapsed / off-grid all refuse with the same codes),
 * then written straight to paid with a captured cash/GPay payment row
 * per booking. No gateway, no holds — the `booked_slot_unique` partial
 * index is the one-winner guard: a duplicate key mid-batch voids the
 * whole batch (payments flipped to failed, rows removed) and answers
 * 409 taken, so a staff tap can never double-book a player tap.
 * Full payment only; unpaid walk-ins need the payment-link flow (later
 * Phase 6). Admin + super-admin (same gate as the booking room).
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

function isDup(err: unknown) {
  const e = err as { code?: number; message?: string }
  return e?.code === 11000 || /duplicate key/i.test(e?.message ?? '')
}

const MAX_SLOTS = 10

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
  const b = body as { customerName?: unknown; phone?: unknown; sport?: unknown; date?: unknown; method?: unknown; note?: unknown; slots?: unknown }
  const name = typeof b.customerName === 'string' ? b.customerName.trim() : ''
  const method = b.method === 'cash' || b.method === 'gpay' ? b.method : null
  const note = typeof b.note === 'string' ? b.note.trim().slice(0, 200) : ''
  if (!name || name.length > 100 || !method) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }
  if (!Array.isArray(b.slots) || b.slots.length === 0 || b.slots.length > MAX_SLOTS) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }
  const { normalizePhone } = await import('@/lib/phone.js')
  const phone = normalizePhone(typeof b.phone === 'string' ? b.phone : '')
  if (!phone) return NextResponse.json({ ok: false, code: 'invalid', field: 'phone' }, { status: 422 })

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
  if (!Number.isInteger(quote.totalPaise) || quote.totalPaise <= 0) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }

  const { advanceFor } = await import('@/lib/pricing.js')
  const stamp = Date.now().toString(36)
  const orderId = `manual-${stamp}-${crypto.randomBytes(3).toString('hex')}`
  const nowIso = new Date().toISOString()
  const by = session.user.email ?? session.user.username ?? session.user.id

  try {
    if (process.env.DATA_PROVIDER !== 'atlas') {
      const { bookings } = await import('@/data/mock/booking/bookings.js')
      const { payments } = await import('@/data/mock/booking/payments.js')
      const rows = bookings as Array<{ id: string; sportSlug: string; courtId: string; date: string; slotStart: string; status: string }>
      const payRows = payments as Array<Record<string, unknown>>
      const made: string[] = []
      const madePays: number[] = []
      try {
        quote.lines.forEach((l: { courtId: string; slotStart: string; slotEnd: string; pricePaise: number; advancePercent: number }, i: number) => {
          const clash = rows.some(
            (x) =>
              x.courtId === l.courtId &&
              x.date === (b.date as string) &&
              x.slotStart === l.slotStart &&
              (x.status === 'pending' || x.status === 'paid'),
          )
          if (clash) throw Object.assign(new Error('taken'), { code: 11000 })
          const bid = `bk-manual-${stamp}-${i}`
          payRows.push({
            id: `pay-manual-${stamp}-${i}`,
            bookingId: bid,
            orderId,
            razorpayPaymentId: `pay_MANUAL${crypto.randomBytes(8).toString('hex').toUpperCase()}`,
            amountPaise: l.pricePaise,
            currency: 'INR',
            status: 'captured',
            method,
            createdAt: nowIso,
          })
          madePays.push(payRows.length - 1)
          rows.push({
            id: bid,
            userPhone: phone,
            customerName: name,
            sportSlug: b.sport as string,
            date: b.date as string,
            courtId: l.courtId,
            slotStart: l.slotStart,
            slotEnd: l.slotEnd,
            status: 'paid',
            amountPaise: l.pricePaise,
            advancePaise: advanceFor(l.pricePaise, l.advancePercent),
            paidPaise: l.pricePaise,
            paymentMode: 'full',
            createdAt: nowIso,
          } as never)
          made.push(bid)
        })
      } catch (err) {
        for (const at of madePays) (payRows[at] as { status: string }).status = 'failed'
        for (const id of made) {
          const at = rows.findIndex((x) => x.id === id)
          if (at >= 0) rows.splice(at, 1)
        }
        if (isDup(err)) return NextResponse.json({ ok: false, code: 'taken' }, { status: 409 })
        throw err
      }
      const { logAudit } = await import('@/lib/audit.js')
      await logAudit({ actor: by, action: 'bookings.manual', target: orderId, meta: { bookings: made, total: quote.totalPaise, method, customer: name, phone, note } })
      return NextResponse.json({ ok: true, orderId, bookingIds: made, total: quote.totalPaise }, { status: 201 })
    }
    const { getDb } = await import('@/lib/db')
    const db = await getDb()
    const made: string[] = []
    const madePayIds: unknown[] = []
    try {
      for (const [i, l] of (quote.lines as Array<{ courtId: string; slotStart: string; slotEnd: string; pricePaise: number; advancePercent: number }>).entries()) {
        const bid = `bk-manual-${stamp}-${i}`
        const pid = `pay-manual-${stamp}-${i}`
        await db.collection('payments').insertOne({
          _id: pid,
          bookingId: bid,
          orderId,
          razorpayPaymentId: `pay_MANUAL${crypto.randomBytes(8).toString('hex').toUpperCase()}`,
          amountPaise: l.pricePaise,
          currency: 'INR',
          status: 'captured',
          method,
          createdAt: new Date().toISOString(),
        })
        madePayIds.push(pid)
        await db.collection('bookings').insertOne({
          _id: bid,
          userPhone: phone,
          customerName: name,
          sportSlug: b.sport,
          date: b.date,
          courtId: l.courtId,
          slotStart: l.slotStart,
          slotEnd: l.slotEnd,
          status: 'paid',
          amountPaise: l.pricePaise,
          advancePaise: advanceFor(l.pricePaise, l.advancePercent),
          paidPaise: l.pricePaise,
          paymentMode: 'full',
          createdAt: nowIso,
        })
        made.push(bid)
      }
    } catch (err) {
      if (madePayIds.length > 0) {
        await db.collection('payments').updateMany({ _id: { $in: madePayIds } }, { $set: { status: 'failed' } }).catch(() => null)
      }
      if (made.length > 0) {
        await db.collection('bookings').deleteMany({ _id: { $in: made } }).catch(() => null)
      }
      if (isDup(err)) return NextResponse.json({ ok: false, code: 'taken' }, { status: 409 })
      return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
    }
    const { logAudit } = await import('@/lib/audit.js')
    await logAudit({ actor: by, action: 'bookings.manual', target: orderId, meta: { bookings: made, total: quote.totalPaise, method, customer: name, phone, note } })
    return NextResponse.json({ ok: true, orderId, bookingIds: made, total: quote.totalPaise }, { status: 201 })
  } catch {
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }
}
