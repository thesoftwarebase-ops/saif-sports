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

  try {
    const { closureForBlock } = await import('@/lib/closures.js')
    const { getSports, getCourts } = await import('@/data/site')
    const sports = await getSports()
    const courtsBySport = await Promise.all(sports.map((s: { slug: string }) => getCourts(s.slug)))
    const courtSport = new Map<string, string>()
    sports.forEach((s: { slug: string }, i: number) => {
      for (const c of courtsBySport[i] as Array<{ id: string; sportId?: string }>) {
        courtSport.set(c.id, c.sportId ?? s.slug)
      }
    })

    if (process.env.DATA_PROVIDER !== 'atlas') {
      const { bookings } = await import('@/data/mock/booking/bookings.js')
      const { payments } = await import('@/data/mock/booking/payments.js')
      const { closures } = await import('@/data/mock/booking/closures.js')
      const rows = bookings as Array<Record<string, unknown>>
      const payRows = payments as Array<Record<string, unknown>>
      const shutRows = closures as Array<{ date: string; sport: string | null; court: string | null; start: string | null; end: string | null }>
      const booking = rows.find((x) => x.id === b.bookingId) as
        | { id: string; sportSlug: string; courtId: string; date: string; slotStart: string; status: string; amountPaise: number; paidPaise: number }
        | undefined
      if (!booking) return NextResponse.json({ ok: false, code: 'no-booking' }, { status: 404 })
      if (booking.status !== 'pending' && booking.status !== 'paid') return invalid('bookingId')
      const shut = shutRows.some(
        (c) =>
          c.date === booking.date &&
          (closureForBlock([c], { sportId: courtSport.get(booking.courtId) ?? booking.sportSlug, courtId: booking.courtId, start: booking.slotStart }) as unknown) !== null,
      )
      if (shut) return NextResponse.json({ ok: false, code: 'shut' }, { status: 422 })
      const balance = booking.amountPaise - booking.paidPaise
      if (!Number.isInteger(b.amountPaise as number) || (b.amountPaise as number) < 1 || (b.amountPaise as number) > balance) {
        return invalid('amountPaise')
      }
      const orderId =
        (payRows.filter((p) => p.bookingId === booking.id).map((p) => p.orderId as string | undefined).filter(Boolean).pop() as string | undefined) ??
        `manual-${Date.now().toString(36)}`
      payRows.push({
        id: `pay-manual-${Date.now().toString(36)}`,
        bookingId: booking.id,
        orderId,
        razorpayPaymentId: `pay_MANUAL${crypto.randomBytes(8).toString('hex').toUpperCase()}`,
        amountPaise: b.amountPaise,
        currency: 'INR',
        status: 'captured',
        method: b.method,
        createdAt: new Date().toISOString(),
      } as never)
      booking.paidPaise += b.amountPaise as number
      if (booking.paidPaise >= booking.amountPaise) booking.status = 'paid'
      const { logAudit } = await import('@/lib/audit.js')
      await logAudit({ actor: by, action: 'bookings.recordPayment', target: booking.id, meta: { amount: b.amountPaise, method: b.method } })
      return NextResponse.json({ ok: true, paidPaise: booking.paidPaise, status: booking.status }, { status: 200 })
    }

    const { getDb } = await import('@/lib/db')
    const db = await getDb()
    const doc = await db.collection('bookings').findOne({ _id: b.bookingId })
    if (!doc) return NextResponse.json({ ok: false, code: 'no-booking' }, { status: 404 })
    const booking = doc as unknown as { id: string; sportSlug: string; courtId: string; date: string; slotStart: string; status: string; amountPaise: number; paidPaise: number }
    if (booking.status !== 'pending' && booking.status !== 'paid') return invalid('bookingId')
    const dayShuts = (await db.collection('closures').find({ date: booking.date }).toArray()) as Array<{ date: string; sport: string | null; court: string | null; start: string | null; end: string | null }>
    const isShut = dayShuts.some(
      (c) =>
        closureForBlock([c], { sportId: courtSport.get(booking.courtId) ?? booking.sportSlug, courtId: booking.courtId, start: booking.slotStart }) !== null,
    )
    if (isShut) return NextResponse.json({ ok: false, code: 'shut' }, { status: 422 })
    const balance = booking.amountPaise - booking.paidPaise
    if (!Number.isInteger(b.amountPaise) || (b.amountPaise as number) < 1 || (b.amountPaise as number) > balance) {
      return invalid('amountPaise')
    }
    const prior = (await db.collection('payments').find({ bookingId: b.bookingId }).sort({ createdAt: 1 }).toArray()) as Array<{ orderId?: string }>
    const orderId = (prior.map((p) => p.orderId).filter(Boolean).pop() as string | undefined) ?? `manual-${Date.now().toString(36)}`
    const pid = `pay-manual-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`
    try {
      await db.collection('payments').insertOne({
        _id: pid,
        bookingId: b.bookingId,
        orderId,
        razorpayPaymentId: `pay_MANUAL${crypto.randomBytes(8).toString('hex').toUpperCase()}`,
        amountPaise: b.amountPaise,
        currency: 'INR',
        status: 'captured',
        method: b.method,
        createdAt: new Date().toISOString(),
      })
      const paid = booking.paidPaise + (b.amountPaise as number)
      const upd = await db.collection('bookings').updateOne(
        { _id: b.bookingId, status: { $in: ['pending', 'paid'] } },
        { $set: { paidPaise: paid, status: paid >= booking.amountPaise ? 'paid' : 'pending' } },
      )
      if (upd.modifiedCount !== 1) {
        await db.collection('payments').updateOne({ _id: pid }, { $set: { status: 'failed' } })
        return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
      }
      const { logAudit } = await import('@/lib/audit.js')
      await logAudit({ actor: by, action: 'bookings.recordPayment', target: b.bookingId as string, meta: { amount: b.amountPaise, method: b.method } })
      const after = await db.collection('bookings').findOne({ _id: b.bookingId })
      return NextResponse.json({ ok: true, paidPaise: (after as { paidPaise: number } | null)?.paidPaise ?? paid, status: (after as { status: string } | null)?.status ?? 'pending' }, { status: 200 })
    } catch {
      await db.collection('payments').updateMany({ _id: pid }, { $set: { status: 'failed' } }).catch(() => null)
      return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
    }
  } catch {
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }
}
