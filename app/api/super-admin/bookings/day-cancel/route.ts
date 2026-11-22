import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'

/*
 * POST /api/super-admin/bookings/day-cancel — cancel the whole day.
 *
 * Super-admin only (shutting the venue is venue-level, same gate as
 * closures). One action: every booking that day still alive (pending,
 * paid, or already single-cancelled) flips to `refund-done` — the day
 * wins, so single cancels never clash with it. Money goes back by hand
 * outside the app; history and payment records stay. Each flipped row
 * is stamped with the date so revert touches only its own rows. The day
 * itself shuts via a venue closure row (stamped the same way) unless
 * one already shuts it. Idempotent: re-taps mark nothing new.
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

function todayLocal() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

const LIVE = ['pending', 'paid', 'cancelled']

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
  const date = (body as { date?: unknown }).date
  const note = (body as { note?: unknown }).note
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }
  if (date < todayLocal()) {
    return NextResponse.json({ ok: false, code: 'elapsed' }, { status: 422 })
  }
  const shutNote = typeof note === 'string' && note.trim() ? note.trim().slice(0, 300) : 'Whole-day cancel.'

  try {
    if (process.env.DATA_PROVIDER !== 'atlas') {
      const { bookings } = await import('@/data/mock/booking/bookings.js')
      let marked = 0
      for (const row of bookings as Array<{ date: string; status: string; dayCancel?: string }>) {
        if (row.date === date && LIVE.includes(row.status)) {
          row.status = 'refund-done'
          row.dayCancel = date
          marked += 1
        }
      }
      const { closures } = await import('@/data/mock/booking/closures.js')
      const venue = (closures as Array<{ date: string; sport: string | null; court: string | null; start: string | null; end: string | null }>).find(
        (c) => c.date === date && c.sport === null && c.court === null && c.start === null && c.end === null,
      )
      if (!venue) {
        let n = closures.length + 1
        while (closures.some((c) => (c as { id?: string }).id === `cl-${n}`)) n += 1
        closures.push({ id: `cl-${n}`, date, note: shutNote, sport: null, court: null, start: null, end: null, dayCancel: date } as never)
      }
      return NextResponse.json({ ok: true, date, marked }, { status: 200 })
    }
    const { getDb } = await import('@/lib/db')
    const db = await getDb()
    const flipped = await db.collection('bookings').updateMany(
      { date, status: { $in: LIVE } },
      { $set: { status: 'refund-done', dayCancel: date } },
    )
    const venue = await db.collection('closures').findOne({ date, sport: null, court: null, start: null, end: null })
    if (!venue) {
      const count = await db.collection('closures').countDocuments()
      let n = count + 1
      while (await db.collection('closures').findOne({ _id: `cl-${n}` })) n += 1
      await db.collection('closures').insertOne({
        _id: `cl-${n}`,
        date,
        note: shutNote,
        sport: null,
        court: null,
        start: null,
        end: null,
        dayCancel: date,
        createdAt: new Date(),
      })
    }
    const { logAudit } = await import('@/lib/audit.js')
    await logAudit({
      actor: session.user.email ?? session.user.id,
      action: 'booking.day-cancel',
      target: date,
      meta: { marked: flipped.modifiedCount ?? 0 },
    })
    return NextResponse.json({ ok: true, date, marked: flipped.modifiedCount ?? 0 }, { status: 200 })
  } catch {
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }
}
