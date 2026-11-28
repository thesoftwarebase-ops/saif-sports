import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import crypto from 'node:crypto'
import { buildManualDocs, createSlotLocks, findClash, isDup, slotKey } from '@/lib/manual-batch.js'
import { buildExtraChargeRows } from '@/lib/extra-charges.js'

/*
 * POST /api/super-admin/bookings/manual — staff counter booking.
 *
 * Walk-in (or phone) sale in one call: slots across one or several
 * courts, validated through the SAME quoteBooking as player bookings
 * (taken / shut / elapsed / off-grid all refuse with the same codes),
 * then written straight to paid with a captured cash/GPay payment row
 * per booking. No gateway, no holds. One cart confirm mints exactly one
 * order: the client sends an idempotency `key` per cart (replayed
 * submits answer the stored order instead of minting a new one), and an
 * in-flight slot lock serializes overlapping confirms so a double-tap
 * can never write two orders — the loser answers 409 taken. The
 * `booked_slot_unique` partial index stays the cross-process one-winner
 * guard on Atlas: a duplicate key mid-batch voids the whole batch
 * (payments flipped to failed, rows removed) and answers 409 taken, so a
 * staff tap can never double-book a player tap.
 * Full payment for the SLOTS only; extras are separate order-level charge
 * lines — collected now (cash/GPay) or, for a registered player, left
 * pending in the app. Unpaid walk-ins still need the payment-link flow
 * (later Phase 6). Admin + super-admin (same gate as the booking room).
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
const MAX_EXTRAS = 20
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

function validKey(v: unknown) {
  return typeof v === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(v) ? v : null
}

// Staff-only phone check for the counter form: does this number belong to
// a player who can pay a pending extra in the app? Never an admin, never
// an account creation. A failure is a failure — the form then collects now.
export async function GET(request: Request) {
  const session = await staffSession()
  if (!session) return NextResponse.json({ ok: false, code: 'unauthorized' }, { status: 401 })
  const { searchParams } = new URL(request.url)
  const raw = (searchParams.get('phone') ?? '').replace(/\D/g, '')
  if (!/^[6-9]\d{9}$/.test(raw)) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }
  const { normalizePhone } = await import('@/lib/phone.js')
  const phone = normalizePhone(raw)
  if (!phone) return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  try {
    const { getPlayerByPhone } = await import('@/data/site')
    const player = await getPlayerByPhone(phone)
    const res = NextResponse.json({
      ok: true,
      registered: !!player,
      name: player?.username ?? null,
    })
    res.headers.set('Cache-Control', 'no-store')
    return res
  } catch {
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }
}

// Mock store has no unique index and quote→write is never atomic, so
// overlapping confirms serialize on this in-process claim set (Atlas
// leans on it too, ahead of the unique index). Keyed by cart key for
// idempotent replays: one key, at most one order.
const locks = createSlotLocks()
const mockIdem = new Map<
  string,
  {
    orderId: string
    bookingIds: string[]
    total: number
    extrasTotal?: number
    pendingTotal?: number
    paidNow?: number
    grandTotal?: number
    fingerprint?: string
  }
>()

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
  const b = body as {
    customerName?: unknown
    phone?: unknown
    sport?: unknown
    date?: unknown
    method?: unknown
    note?: unknown
    slots?: unknown
    key?: unknown
    extras?: unknown
  }
  const rawName = typeof b.customerName === 'string' ? b.customerName.trim() : ''
  const method = b.method === 'cash' || b.method === 'gpay' ? b.method : null
  const note = typeof b.note === 'string' ? b.note.trim().slice(0, 200) : ''
  const key = validKey(b.key)
  if (!method) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }
  if (!Array.isArray(b.slots) || b.slots.length === 0) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }
  const { normalizePhone } = await import('@/lib/phone.js')
  // Counter sales take a bare 10-digit Indian mobile — nothing else.
  // The UI already restricts typing; this is the server's own guard, so
  // a crafted request cannot slip a 9- or 13-digit number through.
  const rawDigits = (typeof b.phone === 'string' ? b.phone : '').replace(/\D/g, '')
  if (!/^[6-9]\d{9}$/.test(rawDigits)) {
    return NextResponse.json({ ok: false, code: 'invalid', field: 'phone' }, { status: 422 })
  }
  const phone = normalizePhone(rawDigits)
  if (!phone) return NextResponse.json({ ok: false, code: 'invalid', field: 'phone' }, { status: 422 })

  // The phone decides the name, exactly as the owner asked: a registered
  // player's account name wins and the typed name is ignored; a walk-in
  // must carry a name. One lookup also decides whether extras may be
  // left pending in the app.
  let player: { username?: string } | null = null
  try {
    const { getPlayerByPhone } = await import('@/data/site')
    player = await getPlayerByPhone(phone)
  } catch {
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }
  const registered = !!player
  const accountName = typeof player?.username === 'string' ? player.username.trim() : ''
  const name = registered ? accountName || rawName || 'Player' : rawName
  if (name.length > 100) {
    return NextResponse.json({ ok: false, code: 'invalid', field: 'customerName' }, { status: 422 })
  }
  if (!registered && !name) {
    return NextResponse.json({ ok: false, code: 'invalid', field: 'customerName' }, { status: 422 })
  }

  // Extras are optional, but when present they already use the SAME
  // vocabulary as the staff extra-charge writer: pending | cash | online.
  // A walk-in (no player account) can never leave one pending, and the
  // whole handover must be one method — the slot method.
  const rawExtras = b.extras === undefined ? [] : b.extras
  if (!Array.isArray(rawExtras) || rawExtras.length > MAX_EXTRAS) {
    return NextResponse.json({ ok: false, code: 'invalid', field: 'extras' }, { status: 422 })
  }
  const extras: Array<{ label: string; amountPaise: number; paymentMode: 'pending' | 'cash' | 'online' }> = []
  for (const raw of rawExtras) {
    const x = raw as { label?: unknown; amountPaise?: unknown; paymentMode?: unknown }
    const label = typeof x.label === 'string' ? x.label.trim() : ''
    if (!label || label.length > 200) {
      return NextResponse.json({ ok: false, code: 'invalid', field: 'extras' }, { status: 422 })
    }
    if (!Number.isInteger(x.amountPaise) || (x.amountPaise as number) <= 0 || (x.amountPaise as number) > 1000000000) {
      return NextResponse.json({ ok: false, code: 'invalid', field: 'extras' }, { status: 422 })
    }
    if (x.paymentMode !== 'pending' && x.paymentMode !== 'cash' && x.paymentMode !== 'online') {
      return NextResponse.json({ ok: false, code: 'invalid', field: 'extras' }, { status: 422 })
    }
    extras.push({ label, amountPaise: x.amountPaise as number, paymentMode: x.paymentMode })
  }
  if (!registered) {
    if (extras.some((x) => x.paymentMode === 'pending')) {
      return NextResponse.json({ ok: false, code: 'no-account', field: 'extras' }, { status: 422 })
    }
    const saleExtraMode = method === 'cash' ? 'cash' : 'online'
    if (extras.some((x) => x.paymentMode !== saleExtraMode)) {
      return NextResponse.json({ ok: false, code: 'extras-method', field: 'extras' }, { status: 422 })
    }
  }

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
  const extrasTotal = extras.reduce((n, x) => n + x.amountPaise, 0)
  const pendingTotal = extras.filter((x) => x.paymentMode === 'pending').reduce((n, x) => n + x.amountPaise, 0)
  const paidNow = quote.totalPaise + extrasTotal - pendingTotal
  const grandTotal = quote.totalPaise + extrasTotal

  const { advanceFor } = await import('@/lib/pricing.js')
  const { newOrderId, saveOrderRecord } = await import('@/lib/orders.js')
  const { cartFingerprint } = await import('@/lib/manual-batch.js')
  const stamp = Date.now().toString(36)
  const nowIso = new Date().toISOString()
  const by = session.user.email ?? session.user.username ?? session.user.id
  const date = b.date as string

  // A counter sale is an ORDER, exactly like an app checkout: one row
  // with every slot inside it. The id is minted here so the bookings
  // can carry it, but the row is only saved once the sale succeeds — a
  // refused sale must never leave an order behind. Extras are NOT folded
  // into these slot figures; they stay separate order-level charge lines,
  // exactly like an extra added to an app order after checkout.
  const orderId = newOrderId('counter')
  const orderRow = {
    id: orderId,
    source: 'counter',
    userPhone: phone,
    customerName: name,
    sportSlug: b.sport as string,
    date,
    mode: 'full',
    method,
    amountPaise: quote.totalPaise,
    paidPaise: quote.totalPaise,
    status: 'created',
    lines: quote.lines.map((l: { courtId: string; slotStart: string; slotEnd: string; pricePaise: number; advancePercent: number }) => ({
      courtId: l.courtId,
      slotStart: l.slotStart,
      slotEnd: l.slotEnd,
      pricePaise: l.pricePaise,
      advancePaise: advanceFor(l.pricePaise, l.advancePercent),
    })),
    createdAt: nowIso,
  }
  const slotKeys = quote.lines.map((l: { courtId: string; slotStart: string }) => slotKey(date, l.courtId, l.slotStart))
  // The cart this request actually describes. A replay must match it.
  const fingerprint = cartFingerprint({
    sport: b.sport as string,
    date,
    phone,
    name,
    method,
    slots: quote.lines.map((l: { courtId: string; slotStart: string }) => ({ courtId: l.courtId, slotStart: l.slotStart })),
    extras,
  })

  // Idempotent replay: the same cart key AND the same cart answer the
  // stored order. The same key with a different cart is refused — never
  // answered with a sale that does not match what is on screen.
  const replayMock = () => {
    if (!key) return null
    const r = mockIdem.get(key)
    if (!r) return null
    if (r.fingerprint && r.fingerprint !== fingerprint) {
      return NextResponse.json({ ok: false, code: 'key-mismatch' }, { status: 409 })
    }
    return NextResponse.json(
      {
        ok: true,
        orderId: r.orderId,
        bookingIds: r.bookingIds,
        total: r.total,
        extrasTotal: r.extrasTotal ?? 0,
        pendingTotal: r.pendingTotal ?? 0,
        paidNow: r.paidNow ?? r.total,
        grandTotal: r.grandTotal ?? r.total,
        deduped: true,
      },
      { status: 200 },
    )
  }
  if (process.env.DATA_PROVIDER !== 'atlas') {
    const done = replayMock()
    if (done) return done
    if (!locks.claim(slotKeys)) {
      return replayMock() ?? NextResponse.json({ ok: false, code: 'taken' }, { status: 409 })
    }
    try {
      const { getBookingsByDate, saveCounterRows, saveCounterExtras, removeCounterRows } = await import('@/data/site')
      // Re-check under the lock: a confirm that slipped past quote's
      // read must not write over a booking that landed meanwhile.
      const existing = await getBookingsByDate(date)
      if (findClash(existing, date, quote.lines)) {
        return NextResponse.json({ ok: false, code: 'taken' }, { status: 409 })
      }
      const { bookings: docs, payments: pays } = buildManualDocs({
        orderId,
        stamp,
        nowIso,
        phone,
        name,
        sport: b.sport as string,
        date,
        method,
        lines: quote.lines,
        advanceFor,
      })
      const firstBookingId = docs[0]!.id
      const extraRows = extras.map((x, i) =>
        buildExtraChargeRows({
          id: `xc-${stamp}-${i}-${crypto.randomBytes(3).toString('hex')}`,
          paymentId: `pay-${stamp}-xc-${i}`,
          bookingId: firstBookingId,
          orderId,
          label: x.label,
          amountPaise: x.amountPaise,
          paymentMode: x.paymentMode,
          recordedBy: by,
          createdAt: nowIso,
        }),
      )
      const chargeDocs = extraRows.map((r) => r.charge)
      const chargePays = extraRows.filter((r) => r.payment).map((r) => r.payment!)
      pays.forEach((p: Record<string, unknown>) => {
        p.razorpayPaymentId = `pay_MANUAL${crypto.randomBytes(8).toString('hex').toUpperCase()}`
      })
      const made = docs.map((d: { id: string }) => d.id)
      const madePayIds = pays.map((p: { id: string }) => p.id)
      try {
        await saveCounterRows(docs, pays)
        if (extraRows.length > 0) {
          await saveCounterExtras(chargeDocs, chargePays, {
            pendingBookingId: pendingTotal > 0 ? firstBookingId : null,
          })
        }
        await saveOrderRecord(orderRow)
      } catch {
        await removeCounterRows({
          bookingIds: made,
          paymentIds: madePayIds,
          chargeIds: chargeDocs.map((c) => c.id),
          chargePaymentIds: chargePays.map((p) => p.id),
          orderId,
        }).catch(() => null)
        return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
      }
      if (key) {
        mockIdem.set(key, {
          orderId,
          bookingIds: made,
          total: quote.totalPaise,
          extrasTotal,
          pendingTotal,
          paidNow,
          grandTotal,
          fingerprint,
        })
      }
      const { logAudit } = await import('@/lib/audit.js')
      await logAudit({
        actor: by,
        action: 'bookings.manual',
        target: orderId,
        meta: {
          bookings: made,
          total: quote.totalPaise,
          extras: extras.map((x) => ({ label: x.label, amountPaise: x.amountPaise, paymentMode: x.paymentMode })),
          extrasTotal,
          pendingTotal,
          paidNow,
          method,
          customer: name,
          phone,
          note,
        },
      })
      for (const row of extraRows) {
        await logAudit({
          actor: by,
          action: 'charge.create',
          target: row.charge.id,
          meta: {
            bookingId: row.charge.bookingId,
            orderId,
            label: row.charge.label,
            amountPaise: row.charge.amountPaise,
            paymentMode: row.charge.paymentMode,
          },
        }).catch(() => null)
      }
      return NextResponse.json(
        {
          ok: true,
          orderId,
          bookingIds: made,
          total: quote.totalPaise,
          extrasTotal,
          pendingTotal,
          paidNow,
          grandTotal,
        },
        { status: 201 },
      )
    } finally {
      locks.release(slotKeys)
    }
  }
  try {
    const { getDb } = await import('@/lib/db')
    const db = await getDb()
    type IdemRow = {
      orderId: string
      bookingIds: string[]
      total: number
      extrasTotal?: number
      pendingTotal?: number
      paidNow?: number
      grandTotal?: number
      fingerprint?: string
    }
    // A stored key answers only the SAME cart; a different cart under
    // the same key is refused, never answered with the old sale.
    const replayAtlas = (prior: IdemRow | null) => {
      if (!prior) return null
      if (prior.fingerprint && prior.fingerprint !== fingerprint) {
        return NextResponse.json({ ok: false, code: 'key-mismatch' }, { status: 409 })
      }
      return NextResponse.json(
        {
          ok: true,
          orderId: prior.orderId,
          bookingIds: prior.bookingIds,
          total: prior.total,
          extrasTotal: prior.extrasTotal ?? 0,
          pendingTotal: prior.pendingTotal ?? 0,
          paidNow: prior.paidNow ?? prior.total,
          grandTotal: prior.grandTotal ?? prior.total,
          deduped: true,
        },
        { status: 200 },
      )
    }
    if (key) {
      const prior = (await db.collection('manualIdem').findOne({ _id: key }).catch(() => null)) as IdemRow | null
      const answered = replayAtlas(prior)
      if (answered) return answered
    }
    if (!locks.claim(slotKeys)) {
      if (key) {
        const prior = (await db.collection('manualIdem').findOne({ _id: key }).catch(() => null)) as IdemRow | null
        const answered = replayAtlas(prior)
        if (answered) return answered
      }
      return NextResponse.json({ ok: false, code: 'taken' }, { status: 409 })
    }
    const made: string[] = []
    const madePayIds: unknown[] = []
    const madeChargeIds: string[] = []
    const madeChargePayIds: string[] = []
    let extraRows: Array<ReturnType<typeof buildExtraChargeRows>> = []
    try {
      const { bookings: docs, payments: pays } = buildManualDocs({
        orderId,
        stamp,
        nowIso,
        phone,
        name,
        sport: b.sport as string,
        date,
        method,
        lines: quote.lines,
        advanceFor,
      })
      const firstBookingId = docs[0]!.id
      extraRows = extras.map((x, i) =>
        buildExtraChargeRows({
          id: `xc-${stamp}-${i}-${crypto.randomBytes(3).toString('hex')}`,
          paymentId: `pay-${stamp}-xc-${i}`,
          bookingId: firstBookingId,
          orderId,
          label: x.label,
          amountPaise: x.amountPaise,
          paymentMode: x.paymentMode,
          recordedBy: by,
          createdAt: nowIso,
        }),
      )
      const chargeDocs = extraRows.map((r) => r.charge)
      const chargePays = extraRows.filter((r) => r.payment).map((r) => r.payment!)
      madeChargeIds.push(...chargeDocs.map((c) => c.id))
      madeChargePayIds.push(...chargePays.map((p) => p.id))
      for (const [i, d] of docs.entries()) {
        const p = pays[i]!
        const pid = p.id
        await db.collection('payments').insertOne({
          _id: pid,
          bookingId: d.id,
          orderId,
          razorpayPaymentId: `pay_MANUAL${crypto.randomBytes(8).toString('hex').toUpperCase()}`,
          amountPaise: p.amountPaise,
          currency: 'INR',
          status: 'captured',
          method,
          createdAt: new Date().toISOString(),
        })
        madePayIds.push(pid)
        await db.collection('bookings').insertOne({
          _id: d.id,
          userPhone: d.userPhone,
          customerName: d.customerName,
          sportSlug: d.sportSlug,
          date: d.date,
          courtId: d.courtId,
          slotStart: d.slotStart,
          slotEnd: d.slotEnd,
          status: 'paid',
          amountPaise: d.amountPaise,
          advancePaise: d.advancePaise,
          paidPaise: d.paidPaise,
          paymentMode: 'full',
          orderId,
          createdAt: nowIso,
        })
        made.push(d.id)
      }
      if (extraRows.length > 0) {
        const { saveCounterExtras } = await import('@/data/site')
        await saveCounterExtras(chargeDocs, chargePays, {
          pendingBookingId: pendingTotal > 0 ? firstBookingId : null,
        })
      }
      await saveOrderRecord(orderRow)
      if (key) {
        await db
          .collection('manualIdem')
          .insertOne({
            _id: key,
            orderId,
            bookingIds: made,
            total: quote.totalPaise,
            extrasTotal,
            pendingTotal,
            paidNow,
            grandTotal,
            fingerprint,
            createdAt: new Date(),
          })
          .catch(() => null)
      }
    } catch (err) {
      if (madePayIds.length > 0) {
        await db.collection('payments').updateMany({ _id: { $in: madePayIds } }, { $set: { status: 'failed' } }).catch(() => null)
      }
      if (madeChargePayIds.length > 0) {
        await db.collection('payments').deleteMany({ _id: { $in: madeChargePayIds } }).catch(() => null)
      }
      if (madeChargeIds.length > 0) {
        await db.collection('extraCharges').deleteMany({ _id: { $in: madeChargeIds } }).catch(() => null)
      }
      if (made.length > 0) {
        await db.collection('bookings').deleteMany({ _id: { $in: made } }).catch(() => null)
      }
      await db.collection('orders').deleteOne({ _id: orderId }).catch(() => null)
      if (isDup(err)) return NextResponse.json({ ok: false, code: 'taken' }, { status: 409 })
      return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
    } finally {
      locks.release(slotKeys)
    }
    const { logAudit } = await import('@/lib/audit.js')
    await logAudit({
      actor: by,
      action: 'bookings.manual',
      target: orderId,
      meta: {
        bookings: made,
        total: quote.totalPaise,
        extras: extras.map((x) => ({ label: x.label, amountPaise: x.amountPaise, paymentMode: x.paymentMode })),
        extrasTotal,
        pendingTotal,
        paidNow,
        method,
        customer: name,
        phone,
        note,
      },
    })
    for (const row of extraRows) {
      await logAudit({
        actor: by,
        action: 'charge.create',
        target: row.charge.id,
        meta: {
          bookingId: row.charge.bookingId,
          orderId,
          label: row.charge.label,
          amountPaise: row.charge.amountPaise,
          paymentMode: row.charge.paymentMode,
        },
      }).catch(() => null)
    }
    return NextResponse.json(
      {
        ok: true,
        orderId,
        bookingIds: made,
        total: quote.totalPaise,
        extrasTotal,
        pendingTotal,
        paidNow,
        grandTotal,
      },
      { status: 201 },
    )
  } catch {
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }
}
