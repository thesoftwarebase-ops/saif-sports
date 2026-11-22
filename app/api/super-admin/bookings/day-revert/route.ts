import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'

/*
 * POST /api/super-admin/bookings/day-revert — undo a whole-day cancel.
 *
 * Super-admin only. Flips every row the day-cancel stamped
 * (`dayCancel` + still `refund-done`) back to Paid/Pending rebuilt from
 * its money — the same money rule as single restore. Slots taken again
 * since the cancel are skipped (never double-booked) and reported, so
 * a partial revert is honest, not silent. The shutdown row the cancel
 * created (stamped the same way) is removed; a shutdown the staff made
 * by hand stays. Nothing stamped → 422, nothing to revert.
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

type Stamped = {
  id?: string
  _id?: string
  courtId: string
  slotStart: string
  status: string
  amountPaise: number
  paidPaise: number
  dayCancel?: string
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
  const date = (body as { date?: unknown }).date
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }

  try {
    if (process.env.DATA_PROVIDER !== 'atlas') {
      const { bookings } = await import('@/data/mock/booking/bookings.js')
      const rows = bookings as unknown as Stamped[]
      const stamped = rows.filter((b) => b.dayCancel === date && b.status === 'refund-done' && (b as { date?: string }).date === date)
      const live = rows.filter((b) => (b.status === 'pending' || b.status === 'paid'))
      let restored = 0
      const skipped: string[] = []
      for (const b of stamped) {
        const clash = live.some(
          (x) => x !== b && x.courtId === b.courtId && (x as { date?: string }).date === date && x.slotStart === b.slotStart,
        )
        if (clash) {
          skipped.push(String(b.id ?? b._id ?? ''))
          continue
        }
        b.status = b.paidPaise >= b.amountPaise ? 'paid' : 'pending'
        delete b.dayCancel
        restored += 1
      }
      const { closures } = await import('@/data/mock/booking/closures.js')
      const at = (closures as Array<{ dayCancel?: string }>).findIndex((c) => c.dayCancel === date)
      if (at >= 0) closures.splice(at, 1)
      if (stamped.length === 0 && at < 0) {
        return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
      }
      return NextResponse.json({ ok: true, date, restored, skipped }, { status: 200 })
    }
    const { getDb } = await import('@/lib/db')
    const db = await getDb()
    const stamped = (await db
      .collection('bookings')
      .find({ date, dayCancel: date, status: 'refund-done' })
      .toArray()) as unknown as Stamped[]
    const live = (await db
      .collection('bookings')
      .find({ date, status: { $in: ['pending', 'paid'] } })
      .project({ courtId: 1, slotStart: 1 })
      .toArray()) as unknown as Array<{ courtId: string; slotStart: string }>
    const taken = new Set(live.map((b) => `${b.courtId}|${b.slotStart}`))
    let restored = 0
    const skipped: string[] = []
    for (const b of stamped) {
      if (taken.has(`${b.courtId}|${b.slotStart}`)) {
        skipped.push(String(b._id ?? ''))
        continue
      }
      const status = b.paidPaise >= b.amountPaise ? 'paid' : 'pending'
      await db.collection('bookings').updateOne(
        { _id: b._id },
        { $set: { status }, $unset: { dayCancel: '' } },
      )
      restored += 1
    }
    const shut = await db.collection('closures').deleteMany({ dayCancel: date })
    if (stamped.length === 0 && (shut.deletedCount ?? 0) === 0) {
      return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
    }
    const { logAudit } = await import('@/lib/audit.js')
    await logAudit({
      actor: session.user.email ?? session.user.id,
      action: 'booking.day-revert',
      target: date,
      meta: { restored, skipped: skipped.length },
    })
    return NextResponse.json({ ok: true, date, restored, skipped }, { status: 200 })
  } catch {
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }
}
