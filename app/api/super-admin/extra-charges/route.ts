import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import crypto from 'node:crypto'

/*
 * POST|PATCH /api/super-admin/extra-charges — free-entered extras.
 *
 * Brief §6: added manually by Admin/Super-Admin to an existing
 * booking (what, how much, who recorded it, how paid); editable in
 * pending AND completed orders. No equipment price list — every value
 * is typed in. Two settlement modes: `pending` (the player pays in
 * the app — player pay path lands next) or `cash`/`online` (settled,
 * recorded only). Status follows the mode, never set directly.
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

function invalid(message: string) {
  return NextResponse.json({ ok: false, code: 'invalid', field: message }, { status: 422 })
}

function statusFor(mode: string) {
  return mode === 'pending' ? 'pending' : 'paid'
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
  const b = body as { bookingId?: unknown; label?: unknown; amountPaise?: unknown; paymentMode?: unknown }
  const label = typeof b.label === 'string' ? b.label.trim() : ''
  if (typeof b.bookingId !== 'string' || !b.bookingId || label.length === 0 || label.length > 200) {
    return invalid('label')
  }
  if (!Number.isInteger(b.amountPaise) || (b.amountPaise as number) <= 0 || (b.amountPaise as number) > 1000000000) {
    return invalid('amountPaise')
  }
  if (b.paymentMode !== 'pending' && b.paymentMode !== 'online' && b.paymentMode !== 'cash') {
    return invalid('paymentMode')
  }

  try {
    const { getDb } = await import('@/lib/db')
    const db = await getDb()
    const booking = await db.collection('bookings').findOne({ _id: b.bookingId })
    if (!booking) return NextResponse.json({ ok: false, code: 'no-booking' }, { status: 404 })
    const stamp = Date.now().toString(36)
    const id = `xc-${stamp}-${crypto.randomBytes(3).toString('hex')}`
    const record = {
      _id: id,
      bookingId: b.bookingId,
      label,
      amountPaise: b.amountPaise,
      recordedBy: session.user.email ?? session.user.username ?? session.user.id,
      paymentMode: b.paymentMode,
      status: statusFor(b.paymentMode as string),
      createdAt: new Date().toISOString(),
    }
    if (process.env.DATA_PROVIDER === 'atlas') {
      await db.collection('extraCharges').insertOne(record as never)
      if (record.status === 'pending') {
        // Active-tab membership for paid bookings with open charges.
        await db.collection('bookings').updateOne({ _id: b.bookingId }, { $set: { hasPendingCharges: true } }).catch(() => null)
      }
    } else {
      const { extraCharges } = await import('@/data/mock/booking/extra-charges.js')
      const { extraChargeSchema } = await import('@/data/schemas')
      extraCharges.push(extraChargeSchema.parse({ ...record, id }))
      if (record.status === 'pending') {
        const { bookings } = await import('@/data/mock/booking/bookings.js')
        const bk = bookings.find((x) => x.id === b.bookingId) as unknown as Record<string, unknown> | undefined
        if (bk) bk.hasPendingCharges = true
      }
    }
    const { logAudit } = await import('@/lib/audit.js')
    await logAudit({
      actor: session.user.email ?? session.user.id,
      action: 'charge.create',
      target: id,
      meta: { bookingId: b.bookingId, label, amountPaise: b.amountPaise, paymentMode: b.paymentMode },
    })
    return NextResponse.json({ ok: true, id }, { status: 201 })
  } catch {
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }
}

export async function PATCH(request: Request) {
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
  const b = body as { id?: unknown; label?: unknown; amountPaise?: unknown; paymentMode?: unknown }
  if (typeof b.id !== 'string' || !b.id) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }
  const patch: Record<string, unknown> = {}
  if (b.label !== undefined) {
    const label = typeof b.label === 'string' ? b.label.trim() : ''
    if (label.length === 0 || label.length > 200) return invalid('label')
    patch.label = label
  }
  if (b.amountPaise !== undefined) {
    if (!Number.isInteger(b.amountPaise) || (b.amountPaise as number) <= 0 || (b.amountPaise as number) > 1000000000) {
      return invalid('amountPaise')
    }
    patch.amountPaise = b.amountPaise
  }
  if (b.paymentMode !== undefined) {
    if (b.paymentMode !== 'pending' && b.paymentMode !== 'online' && b.paymentMode !== 'cash') {
      return invalid('paymentMode')
    }
    patch.paymentMode = b.paymentMode
    patch.status = statusFor(b.paymentMode as string)
  }
  if (Object.keys(patch).length === 0) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }

  try {
    if (process.env.DATA_PROVIDER === 'atlas') {
      const { getDb } = await import('@/lib/db')
      const db = await getDb()
      const r = await db.collection('extraCharges').updateOne({ _id: b.id }, { $set: patch })
      if (r.matchedCount === 0) return NextResponse.json({ ok: false, code: 'no-charge' }, { status: 404 })
      const after = await db.collection('extraCharges').findOne({ _id: b.id })
      const stillOpen = await db.collection('extraCharges').findOne({
        bookingId: after.bookingId,
        status: 'pending',
        paymentMode: 'pending',
      })
      await db
        .collection('bookings')
        .updateOne({ _id: after.bookingId }, { $set: { hasPendingCharges: !!stillOpen } })
        .catch(() => null)
    } else {
      const { extraCharges } = await import('@/data/mock/booking/extra-charges.js')
      const row = extraCharges.find((x) => x.id === b.id)
      if (!row) return NextResponse.json({ ok: false, code: 'no-charge' }, { status: 404 })
      Object.assign(row, patch)
      const { bookings } = await import('@/data/mock/booking/bookings.js')
      const stillOpen = extraCharges.some(
        (x) => x.bookingId === row.bookingId && x.status === 'pending' && x.paymentMode === 'pending',
      )
      const bk = bookings.find((x) => x.id === row.bookingId) as unknown as Record<string, unknown> | undefined
      if (bk) bk.hasPendingCharges = stillOpen
    }
    const { logAudit } = await import('@/lib/audit.js')
    await logAudit({
      actor: session.user.email ?? session.user.id,
      action: 'charge.edit',
      target: b.id as string,
      meta: patch as Record<string, string | number>,
    })
    return NextResponse.json({ ok: true, id: b.id }, { status: 200 })
  } catch {
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }
}
