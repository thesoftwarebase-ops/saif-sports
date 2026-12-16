import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { daySummary } from '@/lib/reconcile.js'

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
const MAX_PER_WINDOW = 600
const hits = new Map<string, { count: number; reset: number }>()

function limited(key: string) {
  const now = Date.now()
  const record = hits.get(key)
  if (!record || now > record.reset) {
    hits.set(key, { count: 1, reset: now + WINDOW_MS })
    return 0
  }
  record.count += 1
  if (record.count <= MAX_PER_WINDOW) return 0
  return Math.ceil((record.reset - now) / 1000)
}

function dotOf(tally: {
  bookings: number
  inTotal: number
  outTotal: number
  gap: number
  refundsOwedCount: number
  refundsOwed: number
  inOnline: number
  inCash: number
  inGpay: number
  expected: number
  owed: number
  owedShut: number
  failedTotal: number
  failedCount: number
}) {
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
    summary: daySummary(tally),
  }
}

export async function GET(request: Request) {
  const session = await staffSession()
  if (!session) return NextResponse.json({ ok: false, code: 'unauthorized' }, { status: 401 })
  // Key the budget by the signed-in super-admin, not the IP: on shared
  // networks and direct-VPS deploys every browser can present the same
  // address, and one shared bucket locks everyone out together.
  const key =
    session.user.email ?? session.user.username ?? session.user.id ?? request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown'
  const retryAfter = limited(key)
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
      const { tally, lines, tableLines, summary, gaps } = await getDayMoney(date)
      // Money itself is never cached: every open of the day re-tallies.
      const dayRes = NextResponse.json({ ok: true, date, tally, lines, tableLines, summary, gaps }, { status: 200 })
      dayRes.headers.set('Cache-Control', 'no-store')
      return dayRes
    }
    const [y, m] = month.split('-').map(Number)
    const last = new Date(y!, m!, 0).getDate()
    const days: Record<
      string,
      { gap: number; refundsOwed: number; refundsOwedCount: number; status: string | null; summary: ReturnType<typeof daySummary> }
    > = {}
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
        days[iso] = dotOf(tally as {
          bookings: number
          inTotal: number
          outTotal: number
          gap: number
          refundsOwed: number
          refundsOwedCount: number
          inOnline: number
          inCash: number
          inGpay: number
          expected: number
          owed: number
          owedShut: number
          failedTotal: number
          failedCount: number
        })
      }
      const monthRes = NextResponse.json({ ok: true, month, days }, { status: 200 })
      monthRes.headers.set('Cache-Control', 'private, max-age=60')
      return monthRes
    }
    const { getDb } = await import('@/lib/db')
    const db = await getDb()
    const from = `${month}-01`
    const to = `${month}-${String(last).padStart(2, '0')}`
    // Independent reads run together: the month's bookings, its shutdowns,
    // and the catalog map do not need each other.
    const [bookDocs, shutDocs, named] = await Promise.all([
      db.collection('bookings').find({ date: { $gte: from, $lte: to } }).toArray(),
      db.collection('closures').find({ date: { $gte: from, $lte: to } }).toArray(),
      catalogMaps(),
    ])
    const books = (bookDocs as Array<Record<string, unknown>>).map((d) => ({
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
      orderId: typeof d.orderId === 'string' ? d.orderId : null,
    }))
    const ids = books.map((b) => b.id)
    const [payDocs, chargeDocs, refundDocs] = await Promise.all([
      ids.length > 0 ? db.collection('payments').find({ bookingId: { $in: ids } }).toArray() : [],
      ids.length > 0 ? db.collection('extraCharges').find({ bookingId: { $in: ids } }).toArray() : [],
      ids.length > 0 ? db.collection('refunds').find({ bookingId: { $in: ids } }).toArray() : [],
    ])
    const P = (payDocs as Array<Record<string, unknown>>).map((p) => ({
      bookingId: p.bookingId as string,
      amountPaise: p.amountPaise as number,
      status: p.status as string,
      method: p.method as string,
      orderId: typeof p.orderId === 'string' ? p.orderId : null,
    }))
    const X = (chargeDocs as Array<Record<string, unknown>>).map((c) => ({
      bookingId: c.bookingId as string,
      amountPaise: c.amountPaise as number,
      status: c.status as string,
      paymentMode: c.paymentMode as string,
      orderId: typeof c.orderId === 'string' ? c.orderId : null,
    }))
    const R = (refundDocs as Array<Record<string, unknown>>).map((r) => ({
      bookingId: r.bookingId as string,
      amountPaise: r.amountPaise as number,
      method: r.method as string,
    }))
    const C = (shutDocs as Array<Record<string, unknown>>).map((c) => ({
      date: c.date as string,
      sport: (c.sport ?? null) as string | null,
      court: (c.court ?? null) as string | null,
      start: (c.start ?? null) as string | null,
      end: (c.end ?? null) as string | null,
    }))
    // Bucket once, then tally each day from its own rows. The old loop
    // filtered the whole month's arrays 28-31 times (and tallyDay rescanned
    // payments/charges/refunds per day) — same math, far less CPU.
    type DayBucket = {
      bookings: typeof books
      payments: typeof P
      charges: typeof X
      refunds: typeof R
    }
    const buckets = new Map<string, DayBucket>()
    const bucket = (dateKey: string) => {
      let row = buckets.get(dateKey)
      if (!row) {
        row = { bookings: [], payments: [], charges: [], refunds: [] }
        buckets.set(dateKey, row)
      }
      return row
    }
    const dateOfBooking = new Map(books.map((b) => [b.id, b.date]))
    for (const b of books) bucket(b.date).bookings.push(b)
    for (const p of P) {
      const dateKey = dateOfBooking.get(p.bookingId)
      if (dateKey) bucket(dateKey).payments.push(p)
    }
    for (const c of X) {
      const dateKey = dateOfBooking.get(c.bookingId)
      if (dateKey) bucket(dateKey).charges.push(c)
    }
    for (const r of R) {
      const dateKey = dateOfBooking.get(r.bookingId)
      if (dateKey) bucket(dateKey).refunds.push(r)
    }
    for (let d = 1; d <= last; d++) {
      const iso = `${month}-${String(d).padStart(2, '0')}`
      const rows = buckets.get(iso)
      const tally = tallyDay(
        rows?.bookings ?? [],
        rows?.payments ?? [],
        rows?.charges ?? [],
        rows?.refunds ?? [],
        C,
        named.map,
      )
      days[iso] = dotOf(tally as {
        bookings: number
        inTotal: number
        outTotal: number
        gap: number
        refundsOwed: number
        refundsOwedCount: number
        inOnline: number
        inCash: number
        inGpay: number
        expected: number
        owed: number
        owedShut: number
        failedTotal: number
        failedCount: number
      })
    }
    // Dots are decoration — the day tally below is the truth — so a
    // short private cache is safe: revisits inside a minute reuse the
    // browser copy instead of re-tallying the whole month.
    const monthRes = NextResponse.json({ ok: true, month, days }, { status: 200 })
    monthRes.headers.set('Cache-Control', 'private, max-age=60')
    return monthRes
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
