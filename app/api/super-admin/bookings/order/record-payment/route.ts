import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import crypto from 'node:crypto'

/*
 * POST /api/super-admin/bookings/order/record-payment — one payment for
 * a whole order.
 *
 * A four-slot sale is ONE order, so the counter records ONE payment
 * against it. The amount is paid down across the slots in slot order
 * (oldest first), each slot taking at most its own balance, and every
 * slot that is touched gets its own captured payment row so the ledger
 * stays per booking. Shut blocks refuse like the single-booking route.
 * Admin + super-admin.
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
  const b = body as { orderId?: unknown; amountPaise?: unknown; method?: unknown }
  const orderId = typeof b.orderId === 'string' && b.orderId.length > 0 ? b.orderId : null
  if (!orderId) return invalid('orderId')
  if (b.method !== 'cash' && b.method !== 'gpay') return invalid('method')
  const by = session.user.email ?? session.user.username ?? session.user.id

  let compensateOuter: (() => Promise<void>) | null = null
  try {
    const { closureForBlock } = await import('@/lib/closures.js')
    const {
      getOrderReceipt,
      getSports,
      getCourts,
      getClosures,
      savePaymentRow,
      creditBookingPaid,
      reverseBookingPaid,
      voidPaymentRow,
    } = await import('@/data/site')
    const receipt = await getOrderReceipt(orderId)
    if (!receipt || receipt.bookings.length === 0) {
      return NextResponse.json({ ok: false, code: 'no-order' }, { status: 404 })
    }
    const sports = await getSports()
    const courtsBySport = await Promise.all(sports.map((s: { slug: string }) => getCourts(s.slug)))
    const courtSport = new Map<string, string>()
    sports.forEach((s: { slug: string }, i: number) => {
      for (const c of courtsBySport[i] as Array<{ id: string; sportId?: string }>) {
        courtSport.set(c.id, c.sportId ?? s.slug)
      }
    })
    const closures = (await getClosures()) as Array<{ date: string; sport: string | null; court: string | null; start: string | null; end: string | null }>

    const bookings = (receipt.bookings as Array<{
      id: string
      sportSlug: string
      courtId: string
      date: string
      slotStart: string
      status: string
      amountPaise: number
      paidPaise: number
    }>)
      .slice()
      .sort((x, y) => (x.slotStart < y.slotStart ? -1 : 1))

    // Only live, unshut slots with a balance can take money.
    const eligible = bookings.filter((bk) => {
      if (bk.status !== 'pending' && bk.status !== 'paid') return false
      if (bk.amountPaise - bk.paidPaise <= 0) return false
      const shut = closures.some(
        (c) =>
          c.date === bk.date &&
          closureForBlock([c], { sportId: courtSport.get(bk.courtId) ?? bk.sportSlug, courtId: bk.courtId, start: bk.slotStart }) !== null,
      )
      return !shut
    })
    const orderBalance = eligible.reduce((n, bk) => n + (bk.amountPaise - bk.paidPaise), 0)
    const amount = b.amountPaise as number
    if (!Number.isInteger(amount) || amount < 1) return invalid('amountPaise')
    if (amount > orderBalance) return invalid('amountPaise')

    const createdPayments: string[] = []
    const touched: Array<{ bookingId: string; amountPaise: number }> = []
    let compensated = false
    const compensate = async () => {
      if (compensated) return
      compensated = true
      for (const t of touched.slice().reverse()) {
        await reverseBookingPaid(t.bookingId, t.amountPaise).catch(() => null)
      }
      for (const id of createdPayments.slice().reverse()) {
        await voidPaymentRow(id).catch(() => false)
      }
    }
    compensateOuter = compensate

    let left = amount
    for (const bk of eligible) {
      if (left <= 0) break
      const take = Math.min(left, bk.amountPaise - bk.paidPaise)
      if (take <= 0) continue
      const paymentId = `pay-manual-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`
      await savePaymentRow({
        id: paymentId,
        bookingId: bk.id,
        orderId,
        razorpayPaymentId: `pay_MANUAL${crypto.randomBytes(8).toString('hex').toUpperCase()}`,
        amountPaise: take,
        currency: 'INR',
        status: 'captured',
        method: b.method,
        createdAt: new Date().toISOString(),
      })
      createdPayments.push(paymentId)
      const credited = await creditBookingPaid(bk.id, take)
      if (!credited.ok) {
        await compensate()
        if (credited.code === 'overpay' || credited.code === 'invalid') return invalid('amountPaise')
        if (credited.code === 'not-live') return invalid('bookingId')
        if (credited.code === 'no-booking') {
          return NextResponse.json({ ok: false, code: 'no-order' }, { status: 404 })
        }
        return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
      }
      touched.push({ bookingId: bk.id, amountPaise: take })
      left -= take
    }
    if (touched.length === 0) {
      await compensate()
      return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
    }
    const { logAudit } = await import('@/lib/audit.js')
    for (const t of touched) {
      await logAudit({
        actor: by,
        action: 'bookings.recordPayment',
        target: t.bookingId,
        meta: { orderId, amount: t.amountPaise, method: b.method },
      })
    }
    return NextResponse.json({ ok: true, orderId, paidPaise: orderBalance - left, amountPaise: amount, slots: touched.length }, { status: 200 })
  } catch {
    if (compensateOuter) await compensateOuter()
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }
}
