import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'

/*
 * GET /api/super-admin/reconciliation — the day's money, tallied.
 *
 * ?date=YYYY-MM-DD → one day: money in (online/cash/GPay, on open vs
 * settled bookings), money out (refunds handed over), expected (paid sums
 * on the day's bookings), still owed, refunds still to hand over,
 * failed payments, and the gap (recorded minus expected — zero when the
 * day tallies). ?month=YYYY-MM → one status dot per day (matched / owed /
 * gap) for the calendar, computed from a month of rows in a few reads.
 * Super-admin only: money truth is staff eyes only.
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

function modeOf(method: unknown) {
  const m = typeof method === 'string' ? method.toLowerCase() : ''
  if (m === 'cash') return 'cash'
  if (m === 'gpay') return 'gpay'
  return 'online'
}

type Tally = {
  inOnline: number
  inCash: number
  inGpay: number
  inTotal: number
  inOpen: number
  inSettled: number
  outTotal: number
  outCash: number
  outGpay: number
  outCount: number
  expected: number
  owed: number
  refundsOwed: number
  refundsOwedCount: number
  failedCount: number
  failedTotal: number
  gap: number
  bookings: number
}

type BookingLike = {
  id: string
  date: string
  sportSlug: string
  courtId: string
  slotStart: string
  slotEnd: string
  status: string
  amountPaise: number
  paidPaise: number
  userPhone: string
  customerName: string
}

function tallyDay(
  bookings: BookingLike[],
  payments: Array<{ bookingId: string; amountPaise: number; status: string; method: string }>,
  charges: Array<{ bookingId: string; amountPaise: number; status: string; paymentMode: string }>,
  refunds: Array<{ bookingId: string; amountPaise: number; method: string }>,
  closures: Array<{ date: string; sport: string | null; court: string | null; start: string | null; end: string | null }>,
  courtSport: Map<string, string>,
  closureForBlock: (list: Array<{ sport: string | null; court: string | null; start: string | null; end: string | null }>, scope: { sportId: string; courtId: string; start: string }) => unknown,
): Tally {
  const t: Tally = {
    inOnline: 0,
    inCash: 0,
    inGpay: 0,
    inTotal: 0,
    inOpen: 0,
    inSettled: 0,
    outTotal: 0,
    outCash: 0,
    outGpay: 0,
    outCount: 0,
    expected: 0,
    owed: 0,
    refundsOwed: 0,
    refundsOwedCount: 0,
    failedCount: 0,
    failedTotal: 0,
    gap: 0,
    bookings: bookings.length,
  }
  const byId = new Map(bookings.map((b) => [b.id, b]))
  const refunded = new Set(refunds.map((r) => r.bookingId))
  for (const b of bookings) {
    t.expected += b.paidPaise
    if (b.status === 'pending' || b.status === 'paid') {
      t.owed += Math.max(0, b.amountPaise - b.paidPaise)
    }
  }
  for (const c of charges) {
    if (c.status === 'pending' && c.paymentMode === 'pending' && byId.has(c.bookingId)) {
      const b = byId.get(c.bookingId)!
      if (b.status === 'pending' || b.status === 'paid') t.owed += c.amountPaise
    }
  }
  for (const p of payments) {
    const b = byId.get(p.bookingId)
    if (!b) continue
    if (p.status === 'captured') {
      const g = modeOf(p.method)
      if (g === 'cash') t.inCash += p.amountPaise
      else if (g === 'gpay') t.inGpay += p.amountPaise
      else t.inOnline += p.amountPaise
      t.inTotal += p.amountPaise
      if (b.paidPaise >= b.amountPaise) t.inSettled += p.amountPaise
      else t.inOpen += p.amountPaise
    } else if (p.status === 'failed') {
      t.failedCount += 1
      t.failedTotal += p.amountPaise
    }
  }
  for (const r of refunds) {
    if (!byId.has(r.bookingId)) continue
    t.outTotal += r.amountPaise
    t.outCount += 1
    const g = modeOf(r.method)
    if (g === 'cash') t.outCash += r.amountPaise
    else if (g === 'gpay') t.outGpay += r.amountPaise
  }
  const dayShuts = closures.filter((c) => bookings.some((b) => b.date === c.date))
  for (const b of bookings) {
    if ((b.status !== 'pending' && b.status !== 'paid') || b.paidPaise <= 0 || refunded.has(b.id)) continue
    const covered = closureForBlock(
      dayShuts.filter((c) => c.date === b.date),
      { sportId: courtSport.get(b.courtId) ?? b.sportSlug, courtId: b.courtId, start: b.slotStart },
    )
    if (covered !== null) {
      t.refundsOwed += b.paidPaise
      t.refundsOwedCount += 1
    }
  }
  t.gap = t.inTotal - t.expected
  return t
}

async function courtSportMap() {
  const { getSports, getCourts } = await import('@/data/site')
  const sports = await getSports()
  const courtsBySport = await Promise.all(sports.map((s: { slug: string }) => getCourts(s.slug)))
  const map = new Map<string, string>()
  const sportName = new Map<string, string>()
  const courtName = new Map<string, string>()
  sports.forEach((s: { slug: string; name: string }, i: number) => {
    sportName.set(s.slug, s.name)
    for (const c of courtsBySport[i] as Array<{ id: string; name: string; sportId?: string }>) {
      map.set(c.id, c.sportId ?? s.slug)
      courtName.set(c.id, c.name)
    }
  })
  return { map, sportName, courtName }
}

type Line = {
  section: 'in' | 'out' | 'owed' | 'refundsOwed' | 'failed'
  method: 'online' | 'cash' | 'gpay' | null
  player: string
  slot: string
  orderId: string | null
  amount: number
  note: string
  recordedBy: string
  createdAt: string
}

function buildLines(
  bookings: BookingLike[],
  payments: Array<{ bookingId: string; amountPaise: number; status: string; method: string; orderId?: string; createdAt: string }>,
  charges: Array<{ bookingId: string; amountPaise: number; status: string; paymentMode: string }>,
  refunds: Array<{ bookingId: string; amountPaise: number; method: string; note: string; recordedBy: string; createdAt: string }>,
  closures: Array<{ date: string; sport: string | null; court: string | null; start: string | null; end: string | null }>,
  courtSport: Map<string, string>,
  closureForBlock: (list: Array<{ sport: string | null; court: string | null; start: string | null; end: string | null }>, scope: { sportId: string; courtId: string; start: string }) => unknown,
  usersByPhone: Map<string, { username?: string }>,
  sportName: Map<string, string>,
  courtName: Map<string, string>,
): Line[] {
  const byId = new Map(bookings.map((b) => [b.id, b]))
  const orderOf = new Map<string, string>()
  const sorted = [...payments].sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1))
  for (const p of sorted) {
    if (p.orderId) orderOf.set(p.bookingId, p.orderId)
  }
  const slotOf = (b: BookingLike) =>
    `${sportName.get(b.sportSlug) ?? b.sportSlug} · ${courtName.get(b.courtId) ?? ''} · ${b.slotStart}–${b.slotEnd}`
  const whoOf = (b: BookingLike) => usersByPhone.get(b.userPhone)?.username || b.customerName
  const lines: Line[] = []
  for (const p of sorted) {
    const b = byId.get(p.bookingId)
    if (!b) continue
    if (p.status === 'captured') {
      lines.push({
        section: 'in',
        method: modeOf(p.method),
        player: whoOf(b),
        slot: slotOf(b),
        orderId: p.orderId ?? null,
        amount: p.amountPaise,
        note: '',
        recordedBy: '',
        createdAt: p.createdAt,
      })
    } else if (p.status === 'failed') {
      lines.push({
        section: 'failed',
        method: modeOf(p.method),
        player: whoOf(b),
        slot: slotOf(b),
        orderId: p.orderId ?? null,
        amount: p.amountPaise,
        note: '',
        recordedBy: '',
        createdAt: p.createdAt,
      })
    }
  }
  const openCharges = new Map<string, number>()
  for (const c of charges) {
    if (c.status !== 'pending' || c.paymentMode !== 'pending') continue
    const b = byId.get(c.bookingId)
    if (!b || (b.status !== 'pending' && b.status !== 'paid')) continue
    openCharges.set(c.bookingId, (openCharges.get(c.bookingId) ?? 0) + c.amountPaise)
  }
  for (const b of [...bookings].sort((a, c) => (a.slotStart < c.slotStart ? -1 : 1))) {
    if (b.status !== 'pending' && b.status !== 'paid') continue
    const due = Math.max(0, b.amountPaise - b.paidPaise) + (openCharges.get(b.id) ?? 0)
    if (due <= 0) continue
    lines.push({
      section: 'owed',
      method: null,
      player: whoOf(b),
      slot: slotOf(b),
      orderId: orderOf.get(b.id) ?? null,
      amount: due,
      note: '',
      recordedBy: '',
      createdAt: '',
    })
  }
  const refunded = new Set(refunds.map((r) => r.bookingId))
  for (const r of [...refunds].sort((a, c) => (a.createdAt < c.createdAt ? -1 : 1))) {
    const b = byId.get(r.bookingId)
    if (!b) continue
    lines.push({
      section: 'out',
      method: modeOf(r.method),
      player: whoOf(b),
      slot: slotOf(b),
      orderId: orderOf.get(b.id) ?? null,
      amount: r.amountPaise,
      note: r.note ?? '',
      recordedBy: r.recordedBy ?? '',
      createdAt: r.createdAt,
    })
  }
  for (const b of [...bookings].sort((a, c) => (a.slotStart < c.slotStart ? -1 : 1))) {
    if ((b.status !== 'pending' && b.status !== 'paid') || b.paidPaise <= 0 || refunded.has(b.id)) continue
    const covered = closureForBlock(
      closures.filter((cl) => cl.date === b.date),
      { sportId: courtSport.get(b.courtId) ?? b.sportSlug, courtId: b.courtId, start: b.slotStart },
    )
    if (covered === null) continue
    lines.push({
      section: 'refundsOwed',
      method: null,
      player: whoOf(b),
      slot: slotOf(b),
      orderId: orderOf.get(b.id) ?? null,
      amount: b.paidPaise,
      note: '',
      recordedBy: '',
      createdAt: '',
    })
  }
  return lines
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
    const { closureForBlock } = await import('@/lib/closures.js')
    const named = await courtSportMap()
    const { getUsersByPhones } = await import('@/data/site')
    if (process.env.DATA_PROVIDER !== 'atlas') {
      const { bookings } = await import('@/data/mock/booking/bookings.js')
      const { payments } = await import('@/data/mock/booking/payments.js')
      const { extraCharges } = await import('@/data/mock/booking/extra-charges.js')
      const { refunds } = await import('@/data/mock/booking/refunds.js')
      const { closures } = await import('@/data/mock/booking/closures.js')
      const B = bookings as Array<Record<string, unknown> & BookingLike>
      const P = payments as Array<{ bookingId: string; amountPaise: number; status: string; method: string; orderId?: string; createdAt: string }>
      const X = extraCharges as Array<{ bookingId: string; amountPaise: number; status: string; paymentMode: string }>
      const R = refunds as Array<{ bookingId: string; amountPaise: number; method: string; note: string; recordedBy: string; createdAt: string }>
      const C = closures as Array<{ date: string; sport: string | null; court: string | null; start: string | null; end: string | null }>
      if (date) {
        const dayBooks = B.filter((b) => b.date === date)
        const usersByPhone = (await getUsersByPhones(dayBooks.map((b) => b.userPhone as string))) as Map<string, { username?: string }>
        const tally = tallyDay(dayBooks, P, X, R, C, named.map, closureForBlock)
        const lines = buildLines(
          dayBooks,
          P,
          X,
          R,
          C,
          named.map,
          closureForBlock,
          usersByPhone,
          named.sportName,
          named.courtName,
        )
        return NextResponse.json({ ok: true, date, tally, lines }, { status: 200 })
      }
      const days: Record<string, { gap: number; refundsOwed: number; refundsOwedCount: number; status: string | null }> = {}
      const [y, m] = month.split('-').map(Number)
      const last = new Date(y!, m!, 0).getDate()
      for (let d = 1; d <= last; d++) {
        const iso = `${month}-${String(d).padStart(2, '0')}`
        const tally = tallyDay(
          B.filter((b) => b.date === iso),
          P,
          X,
          R,
          C,
          named.map,
          closureForBlock,
        )
        days[iso] = {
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
      return NextResponse.json({ ok: true, month, days }, { status: 200 })
    }
    const { getDb } = await import('@/lib/db')
    const db = await getDb()
    if (date) {
      const bookDocs = (await db.collection('bookings').find({ date }).toArray()) as Array<Record<string, unknown>>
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
      const payDocs = (await db.collection('payments').find({ bookingId: { $in: ids } }).toArray()) as Array<Record<string, unknown>>
      const chargeDocs = (await db.collection('extraCharges').find({ bookingId: { $in: ids } }).toArray()) as Array<Record<string, unknown>>
      const refundDocs = (await db.collection('refunds').find({ bookingId: { $in: ids } }).toArray()) as Array<Record<string, unknown>>
      const shutDocs = (await db.collection('closures').find({ date }).toArray()) as Array<Record<string, unknown>>
      const [pays, charges, rfs, shuts] = [payDocs, chargeDocs, refundDocs, shutDocs]
      const usersByPhone = (await getUsersByPhones(books.map((b) => b.userPhone as string))) as Map<string, { username?: string }>
      const tally = tallyDay(
        books,
        pays.map((p) => ({ bookingId: p.bookingId as string, amountPaise: p.amountPaise as number, status: p.status as string, method: p.method as string })),
        charges.map((c) => ({ bookingId: c.bookingId as string, amountPaise: c.amountPaise as number, status: c.status as string, paymentMode: c.paymentMode as string })),
        rfs.map((r) => ({ bookingId: r.bookingId as string, amountPaise: r.amountPaise as number, method: r.method as string })),
        shuts.map((c) => ({ date: c.date as string, sport: (c.sport ?? null) as string | null, court: (c.court ?? null) as string | null, start: (c.start ?? null) as string | null, end: (c.end ?? null) as string | null })),
        named.map,
        closureForBlock,
      )
      const lines = buildLines(
        books,
        pays.map((p) => ({ bookingId: p.bookingId as string, amountPaise: p.amountPaise as number, status: p.status as string, method: p.method as string, orderId: p.orderId as string | undefined, createdAt: p.createdAt as string })),
        charges.map((c) => ({ bookingId: c.bookingId as string, amountPaise: c.amountPaise as number, status: c.status as string, paymentMode: c.paymentMode as string })),
        rfs.map((r) => ({ bookingId: r.bookingId as string, amountPaise: r.amountPaise as number, method: r.method as string, note: (r.note ?? '') as string, recordedBy: (r.recordedBy ?? '') as string, createdAt: r.createdAt as string })),
        shuts.map((c) => ({ date: c.date as string, sport: (c.sport ?? null) as string | null, court: (c.court ?? null) as string | null, start: (c.start ?? null) as string | null, end: (c.end ?? null) as string | null })),
        named.map,
        closureForBlock,
        usersByPhone,
        named.sportName,
        named.courtName,
      )
      return NextResponse.json({ ok: true, date, tally, lines }, { status: 200 })
    }
    const [y, m] = month.split('-').map(Number)
    const last = new Date(y!, m!, 0).getDate()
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
    const [pays, charges, rfs, shuts] = [payDocs, chargeDocs, refundDocs, shutDocs]
    const P = pays.map((p) => ({ bookingId: p.bookingId as string, amountPaise: p.amountPaise as number, status: p.status as string, method: p.method as string }))
    const X = charges.map((c) => ({ bookingId: c.bookingId as string, amountPaise: c.amountPaise as number, status: c.status as string, paymentMode: c.paymentMode as string }))
    const R = rfs.map((r) => ({ bookingId: r.bookingId as string, amountPaise: r.amountPaise as number, method: r.method as string }))
    const C = shuts.map((c) => ({ date: c.date as string, sport: (c.sport ?? null) as string | null, court: (c.court ?? null) as string | null, start: (c.start ?? null) as string | null, end: (c.end ?? null) as string | null }))
    const days: Record<string, { gap: number; refundsOwed: number; refundsOwedCount: number; status: string | null }> = {}
    for (let d = 1; d <= last; d++) {
      const iso = `${month}-${String(d).padStart(2, '0')}`
      const tally = tallyDay(
        books.filter((b) => b.date === iso),
        P,
        X,
        R,
        C,
        named.map,
        closureForBlock,
      )
      days[iso] = {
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
    return NextResponse.json({ ok: true, month, days }, { status: 200 })
  } catch {
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }
}
