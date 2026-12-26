import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import crypto from 'node:crypto'

/*
 * POST|PATCH|DELETE /api/super-admin/extra-charges — free-entered extras.
 *
 * Brief §6: added manually by Admin/Super-Admin to an existing
 * booking (what, how much, who recorded it, how paid); editable in
 * pending AND completed orders. No equipment price list — every value
 * is typed in. Two settlement modes: `pending` (the player pays in
 * the app — player pay path lands next) or `cash`/`online` (settled,
 * recorded only). Status follows the mode, never set directly.
 * DELETE removes pending charges only (plus voids their uncaptured
 * payments) — money that moved is history and can only be edited.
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

// A settled manual charge exists twice, on purpose: the charge row
// (what it was for) and a captured payment row (that money moved).
// Both carry the charge id so either side tells the full story.
async function recordManualPayment(
  db: { collection: (name: string) => { insertOne: (doc: unknown) => Promise<unknown> } },
  entry: { bookingId: string; chargeId: string; amountPaise: number; method: string },
) {
  const tag = entry.method === 'cash' ? 'cash' : 'manual'
  await db.collection('payments').insertOne({
    _id: `pay-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
    bookingId: entry.bookingId,
    chargeId: entry.chargeId,
    razorpayPaymentId: `${tag}_MOCK${crypto.randomBytes(8).toString('hex').toUpperCase()}`,
    amountPaise: entry.amountPaise,
    currency: 'INR',
    status: 'captured',
    method: entry.method,
    createdAt: new Date().toISOString(),
  })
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
  const b = body as { bookingId?: unknown; orderId?: unknown; label?: unknown; amountPaise?: unknown; paymentMode?: unknown }
  const label = typeof b.label === 'string' ? b.label.trim() : ''
  if (label.length === 0 || label.length > 200) {
    return invalid('label')
  }
  if (!Number.isInteger(b.amountPaise) || (b.amountPaise as number) <= 0 || (b.amountPaise as number) > 1000000000) {
    return invalid('amountPaise')
  }
  if (b.paymentMode !== 'pending' && b.paymentMode !== 'online' && b.paymentMode !== 'cash') {
    return invalid('paymentMode')
  }

  // An extra charge can be raised for ONE slot (bookingId) or for the
  // WHOLE order (orderId). An order charge hangs on the order's first
  // booking so the ledger stays single-source, and carries the order id
  // so the order form owns it (no per-slot duplicates).
  let bookingId = typeof b.bookingId === 'string' ? b.bookingId : ''
  let orderId = typeof b.orderId === 'string' ? b.orderId : ''
  if (!bookingId && orderId) {
    const { getOrderReceipt } = await import('@/data/site')
    const receipt = await getOrderReceipt(orderId)
    if (!receipt || receipt.bookings.length === 0) {
      return NextResponse.json({ ok: false, code: 'no-order' }, { status: 404 })
    }
    bookingId = (receipt.bookings[0] as { id: string }).id
  }
  if (!bookingId) {
    return invalid('bookingId')
  }

  try {
    const { getDb } = await import('@/lib/db')
    const db = await getDb()
    const booking = await db.collection('bookings').findOne({ _id: bookingId })
    if (!booking) return NextResponse.json({ ok: false, code: 'no-booking' }, { status: 404 })
    const stamp = Date.now().toString(36)
    const id = `xc-${stamp}-${crypto.randomBytes(3).toString('hex')}`
    const record = {
      _id: id,
      bookingId,
      ...(orderId ? { orderId } : {}),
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
        await db.collection('bookings').updateOne({ _id: bookingId }, { $set: { hasPendingCharges: true } }).catch(() => null)
      } else {
        // Settled on arrival (cash/GPay): the brief demands it in the
        // payment record too, noting it is an extra charge — so both
        // the charge row AND a captured payment row are written.
        await recordManualPayment(db, {
          bookingId,
          chargeId: id,
          amountPaise: b.amountPaise as number,
          method: b.paymentMode as string,
        })
      }
    } else {
      const { extraCharges } = await import('@/data/mock/booking/extra-charges.js')
      const { extraChargeSchema } = await import('@/data/schemas')
      extraCharges.push(extraChargeSchema.parse({ ...record, id }))
      if (record.status === 'pending') {
        const { bookings } = await import('@/data/mock/booking/bookings.js')
        const bk = bookings.find((x) => x.id === bookingId) as unknown as Record<string, unknown> | undefined
        if (bk) bk.hasPendingCharges = true
      } else {
        const { payments } = await import('@/data/mock/booking/payments.js')
        const mockPays = payments as Array<Record<string, unknown>>
        const tag = record.paymentMode === 'cash' ? 'cash' : 'manual'
        mockPays.push({
          id: `pay-${Date.now().toString(36)}`,
          bookingId,
          chargeId: id,
          razorpayPaymentId: `${tag}_MOCK${crypto.randomBytes(8).toString('hex').toUpperCase()}`,
          amountPaise: b.amountPaise,
          currency: 'INR',
          status: 'captured',
          method: record.paymentMode,
          createdAt: new Date().toISOString(),
        })
      }
    }
    const { logAudit } = await import('@/lib/audit.js')
    await logAudit({
      actor: session.user.email ?? session.user.id,
      action: 'charge.create',
      target: id,
      meta: { bookingId, orderId: orderId || null, label, amountPaise: b.amountPaise, paymentMode: b.paymentMode },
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
  }
  if (Object.keys(patch).length === 0) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }

  try {
    if (process.env.DATA_PROVIDER === 'atlas') {
      const { getDb } = await import('@/lib/db')
      const db = await getDb()
      const existing = await db.collection('extraCharges').findOne({ _id: b.id })
      if (!existing) return NextResponse.json({ ok: false, code: 'no-charge' }, { status: 404 })
      const modeChanged = patch.paymentMode !== undefined && patch.paymentMode !== existing.paymentMode
      const amountChanged = patch.amountPaise !== undefined && patch.amountPaise !== existing.amountPaise
      // Status follows a real mode change only: a label-only form PATCH on a
      // gateway-paid charge still sends the saved paymentMode (`pending`)
      // and must never reopen the charge by resetting its status.
      if (modeChanged) patch.status = statusFor(b.paymentMode as string)
      const gateway = await db.collection('payments').findOne({
        chargeId: b.id,
        status: 'captured',
        method: { $nin: ['cash', 'online'] },
      })
      if (gateway) {
        // Gateway-captured money is fixed: staff may edit only the label.
        if (amountChanged) return invalid('amountPaise')
        if (modeChanged) return invalid('paymentMode')
      }
      const r = await db.collection('extraCharges').updateOne({ _id: b.id }, { $set: patch })
      if (r.matchedCount === 0) return NextResponse.json({ ok: false, code: 'no-charge' }, { status: 404 })
      const after = await db.collection('extraCharges').findOne({ _id: b.id })
      if (!gateway) {
        // Settled manual charge (cash/GPay): keep its captured payment row in
        // sync (amount/method edits) or create it when missing.
        if (after.status === 'paid' && (after.paymentMode === 'cash' || after.paymentMode === 'online')) {
          const exists = await db.collection('payments').findOne({ chargeId: b.id, status: 'captured' })
          if (exists) {
            await db
              .collection('payments')
              .updateMany(
                { chargeId: b.id, status: 'captured', method: { $in: ['cash', 'online'] } },
                { $set: { amountPaise: after.amountPaise, method: after.paymentMode } },
              )
          } else {
            await recordManualPayment(db, {
              bookingId: after.bookingId,
              chargeId: b.id as string,
              amountPaise: after.amountPaise,
              method: after.paymentMode,
            })
          }
        } else if (after.status === 'pending') {
          // Reopening to pending voids the manual settlement row; captured
          // gateway rows are never reached here (guarded above).
          await db
            .collection('payments')
            .updateMany(
              { chargeId: b.id, status: 'captured', method: { $in: ['cash', 'online'] } },
              { $set: { status: 'failed' } },
            )
        }
      }
      const afterSettle = await db.collection('extraCharges').findOne({ _id: b.id })
      const stillOpen = await db.collection('extraCharges').findOne({
        bookingId: afterSettle.bookingId,
        status: 'pending',
        paymentMode: 'pending',
      })
      await db
        .collection('bookings')
        .updateOne({ _id: afterSettle.bookingId }, { $set: { hasPendingCharges: !!stillOpen } })
        .catch(() => null)
    } else {
      const { extraCharges } = await import('@/data/mock/booking/extra-charges.js')
      const row = extraCharges.find((x) => x.id === b.id)
      if (!row) return NextResponse.json({ ok: false, code: 'no-charge' }, { status: 404 })
      const rec = row as unknown as Record<string, unknown>
      const modeChanged = patch.paymentMode !== undefined && patch.paymentMode !== rec.paymentMode
      const amountChanged = patch.amountPaise !== undefined && patch.amountPaise !== rec.amountPaise
      if (modeChanged) patch.status = statusFor(b.paymentMode as string)
      const { payments } = await import('@/data/mock/booking/payments.js')
      const mockPays = payments as Array<Record<string, unknown>>
      const gateway = mockPays.some(
        (p) => p.chargeId === b.id && p.status === 'captured' && p.method !== 'cash' && p.method !== 'online',
      )
      if (gateway) {
        if (amountChanged) return invalid('amountPaise')
        if (modeChanged) return invalid('paymentMode')
      }
      Object.assign(rec, patch)
      if (!gateway) {
        if (rec.status === 'paid' && (rec.paymentMode === 'cash' || rec.paymentMode === 'online')) {
          const capturedManual = mockPays.filter(
            (p) => p.chargeId === b.id && p.status === 'captured' && (p.method === 'cash' || p.method === 'online'),
          )
          if (capturedManual.length > 0) {
            for (const p of capturedManual) {
              p.amountPaise = rec.amountPaise
              p.method = rec.paymentMode
            }
          } else {
            const tag = rec.paymentMode === 'cash' ? 'cash' : 'manual'
            mockPays.push({
              id: `pay-${Date.now().toString(36)}`,
              bookingId: rec.bookingId,
              chargeId: b.id as string,
              razorpayPaymentId: `${tag}_MOCK${crypto.randomBytes(8).toString('hex').toUpperCase()}`,
              amountPaise: rec.amountPaise,
              currency: 'INR',
              status: 'captured',
              method: rec.paymentMode,
              createdAt: new Date().toISOString(),
            })
          }
        } else if (rec.status === 'pending') {
          for (const p of mockPays) {
            if (p.chargeId === b.id && p.status === 'captured' && (p.method === 'cash' || p.method === 'online')) {
              p.status = 'failed'
            }
          }
        }
      }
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

export async function DELETE(request: Request) {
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
  const id = (body as { id?: unknown }).id
  if (typeof id !== 'string' || !id) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }

  try {
    if (process.env.DATA_PROVIDER === 'atlas') {
      const { getDb } = await import('@/lib/db')
      const db = await getDb()
      const row = await db.collection('extraCharges').findOne({ _id: id })
      if (!row) return NextResponse.json({ ok: false, code: 'no-charge' }, { status: 404 })
      if (row.status !== 'pending') {
        // Money that moved is history — edit it, never delete it.
        return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
      }
      await db.collection('extraCharges').deleteOne({ _id: id })
      await db.collection('payments').updateMany({ chargeId: id, status: 'created' }, { $set: { status: 'failed' } })
      const stillOpen = await db.collection('extraCharges').findOne({
        bookingId: row.bookingId,
        status: 'pending',
        paymentMode: 'pending',
      })
      await db
        .collection('bookings')
        .updateOne({ _id: row.bookingId }, { $set: { hasPendingCharges: !!stillOpen } })
        .catch(() => null)
    } else {
      const { extraCharges } = await import('@/data/mock/booking/extra-charges.js')
      const ix = extraCharges.findIndex((x) => x.id === id)
      if (ix < 0) return NextResponse.json({ ok: false, code: 'no-charge' }, { status: 404 })
      const row = extraCharges[ix]!
      if (row.status !== 'pending') {
        return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
      }
      extraCharges.splice(ix, 1)
      const { payments } = await import('@/data/mock/booking/payments.js')
      for (const p of payments as Array<Record<string, unknown>>) {
        if (p.chargeId === id && p.status === 'created') p.status = 'failed'
      }
      const { bookings } = await import('@/data/mock/booking/bookings.js')
      const bk = bookings.find((x) => x.id === row.bookingId) as unknown as Record<string, unknown> | undefined
      if (bk) {
        bk.hasPendingCharges = extraCharges.some(
          (x) => x.bookingId === row.bookingId && x.status === 'pending' && x.paymentMode === 'pending',
        )
      }
    }
    const { logAudit } = await import('@/lib/audit.js')
    await logAudit({ actor: session.user.email ?? session.user.id, action: 'charge.cancel', target: id, meta: null })
    return NextResponse.json({ ok: true, id }, { status: 200 })
  } catch {
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }
}
