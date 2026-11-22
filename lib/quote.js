import 'server-only'

/*
 * Server-side slot quoting (server-only — never import from client code).
 *
 * Both money routes (`POST /api/bookings`, `POST /api/payments/balance`)
 * validate through here: the client sends WHAT it wants (sport + date +
 * slots), never HOW MUCH. Every paise figure is recomputed from the live
 * catalog + slot prices, exactly like GET /api/availability.
 *
 * Throws a coded error `{ code, status, slot? }` the routes map to HTTP.
 * Success returns { sport, lines, totalPaise, advancePaise } where each
 * line is one slot with its own price + advance % (weighted per court).
 */

function fail(code, status, slot) {
  throw Object.assign(new Error(code), { code, status, slot })
}

function todayLocal() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

function addDays(base, n) {
  const [y, m, d] = base.split('-').map(Number)
  const t = new Date(y, m - 1, d)
  t.setDate(t.getDate() + n)
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`
}

export async function quoteBooking({ sportSlug, date, slots, ignoreOrderId = null }) {
  if (typeof sportSlug !== 'string' || !sportSlug) fail('invalid', 422)
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) fail('invalid', 422)
  if (!Array.isArray(slots) || slots.length === 0) fail('invalid', 422)

  const want = new Map()
  for (const s of slots) {
    if (typeof s?.courtId !== 'string' || typeof s?.slotStart !== 'string') fail('invalid', 422)
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(s.slotStart)) fail('invalid', 422)
    const key = `${s.courtId}|${s.slotStart}`
    if (want.has(key)) fail('invalid', 422)
    want.set(key, s.courtId)
  }

  const { getSports, getCourts, getSettings, getClosures } = await import('@/data/site')
  const { buildSlots } = await import('@/lib/slots.js')
  const { resolveAdvancePercent, resolveSlotLengthMinutes, priceForSlot, advanceFor } = await import('@/lib/pricing.js')
  const { closureForBlock } = await import('@/lib/closures.js')
  const [sports, courts, settings, closures] = await Promise.all([
    getSports(),
    getCourts(sportSlug),
    getSettings(),
    getClosures(),
  ])
  const sport = sports.find((s) => s.slug === sportSlug)
  if (!sport) fail('no-sport', 404)
  const today = todayLocal()
  const last = addDays(today, settings.bookingWindowDays - 1)
  if (date < today || date > last) fail('invalid', 422)

  const byId = new Map(courts.map((c) => [c.id, c]))
  for (const courtId of want.values()) {
    if (!byId.has(courtId)) fail('no-court', 404)
  }

  const courtIds = [...new Set(want.values())]
  const priceByBlock = new Map()
  let holds = []
  let taken = []
  if (process.env.DATA_PROVIDER === 'atlas') {
    const { getDb } = await import('@/lib/db')
    const db = await getDb()
    const now = new Date()
    holds = await db
      .collection('slotHolds')
      .find({
        courtId: { $in: courtIds },
        date,
        expiresAt: { $gt: now },
        ...(typeof ignoreOrderId === 'string' && ignoreOrderId ? { orderId: { $ne: ignoreOrderId } } : {}),
      })
      .toArray()
    taken = await db
      .collection('bookings')
      .find({ courtId: { $in: courtIds }, date, status: { $in: ['pending', 'paid'] } })
      .toArray()
    const prices = await db
      .collection('slotPrices')
      .find({ courtId: { $in: courtIds }, date })
      .toArray()
    for (const p of prices) priceByBlock.set(`${p.courtId}|${p.slotStart}`, p)
  } else {
    const { slotPrices } = await import('@/data/mock/catalog/slot-prices.js')
    for (const p of slotPrices) {
      if (p.date === date && courtIds.includes(p.courtId)) priceByBlock.set(`${p.courtId}|${p.slotStart}`, p)
    }
    const { bookings } = await import('@/data/mock/booking/bookings.js')
    taken = bookings.filter((b) => courtIds.includes(b.courtId) && b.date === date && (b.status === 'pending' || b.status === 'paid'))
  }

  const nowMin = new Date().getHours() * 60 + new Date().getMinutes()
  const toMin = (t) => {
    const [h, m] = t.split(':').map(Number)
    return h * 60 + m
  }
  const dayShuts = closures.filter((c) => c.date === date)
  const lines = []
  for (const [key, courtId] of want) {
    const court = byId.get(courtId)
    const length = resolveSlotLengthMinutes({
      court,
      sport,
      settings: {
        defaultAdvancePercent: settings.defaultAdvancePercent,
        defaultSlotLengthMinutes: settings.defaultSlotLengthMinutes,
      },
    })
    const blocks = buildSlots({ open: sport.operatingHours.open, close: sport.operatingHours.close, slotLengthMinutes: length })
    const byStart = new Map(blocks.map((x) => [x.start, x]))
    const slotStart = key.slice(courtId.length + 1)
    const block = byStart.get(slotStart)
    if (!block) fail('invalid', 422, key)
    const shut = closureForBlock(dayShuts, { sportId: court.sportId, courtId, start: slotStart })
    if (shut !== null) fail('closed', 422, key)
    if (date === today && toMin(slotStart) < nowMin) fail('elapsed', 422, key)
    if (taken.some((t) => t.courtId === courtId && t.slotStart === slotStart)) fail('taken', 409, key)
    if (holds.some((h) => h.courtId === courtId && h.slotStart === slotStart)) fail('taken', 409, key)
    const override = priceByBlock.get(key) ?? null
    const pricePaise = priceForSlot({ slotPrice: override, slotStart, court, sport })
    const advancePercent = resolveAdvancePercent({
      court,
      sport,
      settings: { defaultAdvancePercent: settings.defaultAdvancePercent },
    })
    lines.push({ courtId, slotStart, slotEnd: block.end, pricePaise, advancePercent })
  }

  let totalPaise = 0
  let advancePaise = 0
  for (const line of lines) {
    totalPaise += line.pricePaise
    advancePaise += advanceFor(line.pricePaise, line.advancePercent)
  }
  return { sport, lines, totalPaise, advancePaise }
}
