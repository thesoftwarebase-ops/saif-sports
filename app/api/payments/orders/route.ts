import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'

/*
 * POST /api/payments/orders — pay-sheet quote turned into a payment order.
 *
 * Body: { sport, date, mode: 'advance' | 'full', slots: [{ courtId, slotStart }] }
 * The client sends WHAT it wants (slots + mode), never HOW MUCH — every
 * paise figure is recomputed here from live catalog + slot prices, exactly
 * like GET /api/availability. Client numbers are ignored entirely.
 *
 * Razorpay migration: this route is the ONLY caller of `createOrder()`
 * (plus the future webhook route calling verify/normalize). Flipping
 * PAYMENTS_PROVIDER=mock → razorpay + live keys changes nothing at any
 * call site — the adapter keeps the same { amountPaise } in,
 * { id, amount, currency, receipt, status } out contract. No Razorpay SDK
 * import may ever appear outside lib/payments.js.
 *
 * No hold or booking is created here — that is the next step. Taken,
 * held, past, and closed blocks are refused so a quote can never be
 * minted on a dead slot.
 */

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

function addDays(base: string, n: number) {
  const [y, m, d] = base.split('-').map(Number)
  const t = new Date(y!, m! - 1, d!)
  t.setDate(t.getDate() + n)
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`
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

  const jar = await cookies()
  const { sessionUser } = await import('@/lib/auth.js')
  const session = await sessionUser(jar.get('saif_access')?.value)
  if (!session) return NextResponse.json({ ok: false, code: 'unauthorized' }, { status: 401 })
  if (session.role !== 'player') return NextResponse.json({ ok: false, code: 'forbidden' }, { status: 403 })

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ ok: false, code: 'bad-body' }, { status: 400 })
  }
  const b = body as { sport?: unknown; date?: unknown; mode?: unknown; slots?: unknown }
  const sportSlug = typeof b.sport === 'string' ? b.sport : ''
  const date = typeof b.date === 'string' ? b.date : ''
  const mode = b.mode === 'advance' || b.mode === 'full' ? b.mode : null
  const rawSlots = Array.isArray(b.slots) ? b.slots : []
  const want = new Map<string, string>()
  for (const s of rawSlots) {
    const row = s as { courtId?: unknown; slotStart?: unknown }
    if (typeof row.courtId !== 'string' || typeof row.slotStart !== 'string') {
      return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
    }
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(row.slotStart)) {
      return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
    }
    const key = `${row.courtId}|${row.slotStart}`
    if (want.has(key)) return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
    want.set(key, row.courtId)
  }
  if (!sportSlug || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !mode || want.size === 0) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }

  try {
    const { getSports, getCourts, getSettings, getClosures } = await import('@/data/site')
    const { buildSlots } = await import('@/lib/slots.js')
    const { resolveAdvancePercent, resolveSlotLengthMinutes, priceForSlot } = await import('@/lib/pricing.js')
    const { quoteForSlots } = await import('@/lib/pricing.js')
    const { closureForBlock } = await import('@/lib/closures.js')
    const [sports, courts, settings, closures] = await Promise.all([
      getSports(),
      getCourts(sportSlug),
      getSettings(),
      getClosures(),
    ])
    const sport = sports.find((s: { slug: string }) => s.slug === sportSlug)
    if (!sport) return NextResponse.json({ ok: false, code: 'no-sport' }, { status: 404 })
    const today = todayLocal()
    const last = addDays(today, settings.bookingWindowDays - 1)
    if (date < today || date > last) {
      return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
    }
    const byId = new Map(courts.map((c: { id: string }) => [c.id, c]))
    for (const courtId of want.values()) {
      if (!byId.has(courtId)) return NextResponse.json({ ok: false, code: 'no-court' }, { status: 404 })
    }

    const courtIds = [...new Set(want.values())]
    const priceByBlock = new Map<string, { pricePaise: number }>()
    let holds: Array<{ courtId: string; slotStart: string }> = []
    let taken: Array<{ courtId: string; slotStart: string }> = []
    if (process.env.DATA_PROVIDER === 'atlas') {
      const { getDb } = await import('@/lib/db')
      const db = await getDb()
      const now = new Date()
      holds = (await db
        .collection('slotHolds')
        .find({ courtId: { $in: courtIds }, date, expiresAt: { $gt: now } })
        .toArray()) as typeof holds
      taken = (await db
        .collection('bookings')
        .find({ courtId: { $in: courtIds }, date, status: { $in: ['pending', 'paid'] } })
        .toArray()) as typeof taken
      const prices = (await db
        .collection('slotPrices')
        .find({ courtId: { $in: courtIds }, date })
        .toArray()) as Array<{ courtId: string; slotStart: string; pricePaise: number }>
      for (const p of prices) priceByBlock.set(`${p.courtId}|${p.slotStart}`, p)
    } else {
      const { slotPrices } = await import('@/data/mock/catalog/slot-prices.js')
      for (const p of slotPrices) {
        if (p.date === date && courtIds.includes(p.courtId)) priceByBlock.set(`${p.courtId}|${p.slotStart}`, p)
      }
    }

    const nowMin = new Date().getHours() * 60 + new Date().getMinutes()
    const toMin = (t: string) => {
      const [h, m] = t.split(':').map(Number)
      return h! * 60 + m!
    }
    const dayShuts = closures.filter((c: { date: string }) => c.date === date)
    const lines: Array<{ pricePaise: number; advancePercent: number }> = []

    for (const [key, courtId] of want) {
      const court = byId.get(courtId) as {
        id: string
        sportId: string
        basePricePaise: number | null
        advancePercent: number | null
        peakPricePaise: number | null
      }
      const length = resolveSlotLengthMinutes({
        court,
        sport,
        settings: {
          defaultAdvancePercent: settings.defaultAdvancePercent,
          defaultSlotLengthMinutes: settings.defaultSlotLengthMinutes,
        },
      })
      const blocks = buildSlots({ open: sport.operatingHours.open, close: sport.operatingHours.close, slotLengthMinutes: length })
      const starts = new Set(blocks.map((x: { start: string }) => x.start))
      const slotStart = key.slice(courtId.length + 1)
      if (!starts.has(slotStart)) {
        return NextResponse.json({ ok: false, code: 'invalid', slot: key }, { status: 422 })
      }
      const shut = closureForBlock(dayShuts, { sportId: court.sportId, courtId, start: slotStart })
      if (shut !== null) return NextResponse.json({ ok: false, code: 'closed', slot: key }, { status: 422 })
      if (date === today && toMin(slotStart) < nowMin) {
        return NextResponse.json({ ok: false, code: 'elapsed', slot: key }, { status: 422 })
      }
      if (taken.some((t) => t.courtId === courtId && t.slotStart === slotStart)) {
        return NextResponse.json({ ok: false, code: 'taken', slot: key }, { status: 409 })
      }
      if (holds.some((h) => h.courtId === courtId && h.slotStart === slotStart)) {
        return NextResponse.json({ ok: false, code: 'taken', slot: key }, { status: 409 })
      }
      const override = priceByBlock.get(key) ?? null
      const pricePaise = priceForSlot({ slotPrice: override, slotStart, court, sport })
      const advancePercent = resolveAdvancePercent({
        court,
        sport,
        settings: { defaultAdvancePercent: settings.defaultAdvancePercent },
      })
      lines.push({ pricePaise, advancePercent })
    }

    const { totalPaise, advancePaise } = quoteForSlots(lines)
    const amountPaise = mode === 'advance' ? advancePaise : totalPaise

    const { createOrder } = await import('@/lib/payments.js')
    const order = await createOrder({ amountPaise, receipt: `${sportSlug}-${date}-${want.size}` })

    const { logAudit } = await import('@/lib/audit.js')
    await logAudit({
      actor: session.user.phone ?? session.user.id,
      action: 'payment.order',
      target: order.id,
      meta: { sport: sportSlug, date, mode, amountPaise, slots: want.size },
    })

    return NextResponse.json(
      { ok: true, order, mode, totalPaise, advancePaise, amountPaise, slots: want.size },
      { status: 201 },
    )
  } catch {
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }
}
