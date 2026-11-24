import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'

/*
 * GET /api/super-admin/reconciliation — the day's money, tallied.
 *
 * ?date=YYYY-MM-DD → one day: headline tally + per-line table rows
 * (every payment, refund, open balance, extra charge, failed payment —
 * each with its order id). ?month=YYYY-MM → one status dot per day
 * (matched / owed / gap) for the calendar. Thin auth + rate-limit shell;
 * the math lives in lib/reconcile.js so the Money page can server-render
 * the same first paint. Super-admin only.
 */

async function staffSession() {
  const jar = await cookies()
  const { sessionUser } = await import('@/lib/auth.js')
  const session = await sessionUser(jar.get('saif_access')?.value)
  if (!session || session.role !== 'super-admin') return null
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

function dotOf(tally: { bookings: number; inTotal: number; outTotal: number; gap: number; refundsOwedCount: number; refundsOwed: number }) {
  return {
    gap: tally.gap,
    refundsOwed: tally.refundsOwed,
    refundsOwedCount: tally.refundsOwedCount,
    status:
      tally.bookings === 0 && tally.inTotal === 0 && tally.outTotal === 0
        ? null
        : tally.gap !== 0
          ? 'gap'
          : tally.refundsOwedCount > 0
            ? 'owed'
            : 'matched',
  }
}

export async function GET(request: Request) {
  const session = await staffSession()
  if (!session) return NextResponse.json({ ok: false, code: 'unauthorized' }, { status: 401 })
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown'
  const retryAfter = limited(ip)
  if (retryAfter > 0) {
    const res = NextResponse.json({ ok: false, code: 'slow-down', retryAfterSecs: retryAfter }, { status: 429 })
    res.headers.set('Retry-After', String(retryAfter))
    return res
  }
  const params = new URL(request.url).searchParams
  const date = params.get('date') ?? ''
  const month = params.get('month') ?? ''
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) && !/^\d{4}-\d{2}$/.test(month)) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }

  try {
    const { getDayMoney, tallyDay } = await import('@/lib/reconcile.js')
    if (date) {
      const { tally, lines } = await getDayMoney(date)
      return NextResponse.json({ ok: true, date, tally, lines }, { status: 200 })
    }
    const [y, m] = month.split('-').map(Number)
    const last = new Date(y!, m!, 0).getDate()
    const days: Record<string, { gap: number; refundsOwed: number; refundsOwedCount: number; status: string | null }> = {}
    if (process.env.DATA_PROVIDER !== 'atlas') {
      const { bookings } = await import('@/data/mock/booking/bookings.js')
      const { payments } = await import('@/data/mock/booking/payments.js')
      const { extraCharges } = await import('@/data/mock/booking/extra-charges.js')
      const { refunds } = await import('@/data/mock/booking/refunds.js')
      const { closures } = await import('@/data/mock/booking/closures.js')
      const named = await catalogMaps()
      for (let d = 1; d <= last; d++) {
        const iso = `${month}-${String(d).padStart(2, '0')}`
        const tally = tallyDay(
          (bookings as Array<Record<string, unknown>>).filter((b) => b.date === iso),
          payments as Array<{ bookingId: string; amountPaise: number; status: string; method: string }>,
          extraCharges as Array<{ bookingId: string; amountPaise: number; status: string; paymentMode: string }>,
          refunds as Array<{ bookingId: string; amountPaise: number; method: string }>,
          closures as Array<{ date: string; sport: string | null; court: string | null; start: string | null; end: string | null }>,
          named.map,
        )
        days[iso] = dotOf(tally as { bookings: number; inTotal: number; outTotal: number; gap: number; refundsOwed: number; refundsOwedCount: number })
      }
      return NextResponse.json({ ok: true, month, days }, { status: 200 })
    }
    const { getDb } = await import('@/lib/db')
    const db = await getDb()
    const from = `${month}-01`
    const to = `${month}-${String(last).padStart(2, '0')}`
    const bookDocs = (await db.collection('bookings').find({ date: { $gte: from, $lte: to } }).toArray()) as Array<Record<string, unknown>>
    const books = bookDocs.map((d) => ({
      id: String(d._id),
      date: d.date as string,
      sportSlug: d.sportSlug as string,
      courtId: d.courtId as string,
      slotStart: d.slotStart as string,
      slotEnd: d.slotEnd as string,
      status: d.status as string,
      amountPaise: d.amountPaise as number,
      paidPaise: d.paidPaise as number,
      userPhone: d.userPhone as string,
      customerName: d.customerName as string,
    }))
    const ids = books.map((b) => b.id)
    const payDocs = (ids.length > 0 ? await db.collection('payments').find({ bookingId: { $in: ids } }).toArray() : []) as Array<Record<string, unknown>>
    const chargeDocs = (ids.length > 0 ? await db.collection('extraCharges').find({ bookingId: { $in: ids } }).toArray() : []) as Array<Record<string, unknown>>
    const refundDocs = (ids.length > 0 ? await db.collection('refunds').find({ bookingId: { $in: ids } }).toArray() : []) as Array<Record<string, unknown>>
    const shutDocs = (await db.collection('closures').find({ date: { $gte: from, $lte: to } }).toArray()) as Array<Record<string, unknown>>
    const named = await catalogMaps()
    const P = payDocs.map((p) => ({ bookingId: p.bookingId as string, amountPaise: p.amountPaise as number, status: p.status as string, method: p.method as string }))
    const X = chargeDocs.map((c) => ({ bookingId: c.bookingId as string, amountPaise: c.amountPaise as number, status: c.status as string, paymentMode: c.paymentMode as string }))
    const R = refundDocs.map((r) => ({ bookingId: r.bookingId as string, amountPaise: r.amountPaise as number, method: r.method as string }))
    const C = shutDocs.map((c) => ({ date: c.date as string, sport: (c.sport ?? null) as string | null, court: (c.court ?? null) as string | null, start: (c.start ?? null) as string | null, end: (c.end ?? null) as string | null }))
    for (let d = 1; d <= last; d++) {
      const iso = `${month}-${String(d).padStart(2, '0')}`
      const tally = tallyDay(
        books.filter((b) => b.date === iso),
        P,
        X,
        R,
        C,
        named.map,
      )
      days[iso] = dotOf(tally as { bookings: number; inTotal: number; outTotal: number; gap: number; refundsOwed: number; refundsOwedCount: number })
    }
    return NextResponse.json({ ok: true, month, days }, { status: 200 })
  } catch {
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }
}

async function catalogMaps() {
  const { getSports, getCourts } = await import('@/data/site')
  const sports = await getSports()
  const courtsBySport = await Promise.all(sports.map((s: { slug: string }) => getCourts(s.slug)))
  const map = new Map<string, string>()
  sports.forEach((s: { slug: string }, i: number) => {
    for (const c of courtsBySport[i] as Array<{ id: string; sportId?: string }>) {
      map.set(c.id, c.sportId ?? s.slug)
    }
  })
  return { map }
}
