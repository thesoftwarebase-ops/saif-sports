import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { slotPriceWriteInputSchema } from '@/data/schemas'

/*
 * Staff per-slot pricing — super-admin only (same gate as courts CRUD).
 * One block's price is set, cleared back to the resolved price, or every
 * special price of the court is cleared at once (Apply to all).
 * Every write is checked against the live properties: the court and its
 * sport must exist, the date must not be closed, and the block must be a
 * real derived block (sport hours ÷ resolved length).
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

async function staffSession() {
  const jar = await cookies()
  const { sessionUser } = await import('@/lib/auth.js')
  const session = await sessionUser(jar.get('saif_access')?.value)
  if (!session || session.role !== 'super-admin') return null
  return session
}

async function guard(request: Request) {
  const session = await staffSession()
  if (!session) return { error: NextResponse.json({ ok: false, code: 'unauthorized' }, { status: 401 }) }
  const { verifyCsrf } = await import('@/lib/csrf.js')
  if (!verifyCsrf(request)) {
    return { error: NextResponse.json({ ok: false, code: 'csrf' }, { status: 403 }) }
  }
  return { session }
}

// The live properties behind one block: sport hours, resolved length,
// closed state. Returns the court + sport or an error response.
async function blockContext(courtId: string, date: string, slotStart: string) {
  const { getSports, getSettings, getClosures } = await import('@/data/site')
  const { buildSlots } = await import('@/lib/slots.js')
  const { resolveSlotLengthMinutes } = await import('@/lib/pricing.js')

  let courts: Array<{
    id: string
    sportId: string
    basePricePaise: number | null
    advancePercent: number | null
    slotLengthMinutes: number | null
    peakPricePaise: number | null
  }>
  if (process.env.DATA_PROVIDER === 'atlas') {
    const { getDb, toPlain } = await import('@/lib/db')
    const db = await getDb()
    courts = (await db.collection('courts').find({}).toArray()).map((d: object) => toPlain(d) as {
      id: string
      sportId: string
      basePricePaise: number | null
      advancePercent: number | null
      slotLengthMinutes: number | null
      peakPricePaise: number | null
    })
  } else {
    const { courts: mockCourts } = await import('@/data/mock/catalog/courts.js')
    courts = mockCourts as typeof courts
  }
  const court = courts.find((c) => c.id === courtId) ?? null
  if (!court) return { error: NextResponse.json({ ok: false, code: 'no-court' }, { status: 404 }) }

  const [sports, settings, closures] = await Promise.all([getSports(), getSettings(), getClosures()])
  const sport = sports.find((s: { slug: string }) => s.slug === court.sportId) ?? null
  if (!sport) return { error: NextResponse.json({ ok: false, code: 'no-sport' }, { status: 404 }) }
  // Venue whole-day rows keep the old disabled-day refusal; scoped rows
  // gate their own blocks below.
  const venueRow = closures.find(
    (c: { date: string; sport: string | null; court: string | null; start: string | null; note: string }) =>
      c.date === date && c.sport === null && c.court === null && c.start === null,
  ) ?? null
  if (venueRow) {
    return { error: NextResponse.json({ ok: false, code: 'disabled', note: venueRow.note }, { status: 422 }) }
  }
  // Elapsed blocks are history: past dates, or today's blocks whose end
  // already passed (server-local day, same day the grid shows).
  const now = new Date()
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  if (date < today) {
    return { error: NextResponse.json({ ok: false, code: 'elapsed' }, { status: 422 }) }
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
  const block = blocks.find((b: { start: string }) => b.start === slotStart)
  if (!block) {
    return { error: NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 }) }
  }
  if (date === today) {
    const nowMin = now.getHours() * 60 + now.getMinutes()
    const [eh, em] = (block as { end: string }).end.split(':').map(Number)
    if (eh! * 60 + em! <= nowMin) {
      return { error: NextResponse.json({ ok: false, code: 'elapsed' }, { status: 422 }) }
    }
  }
  // Scoped shuts gate their own block (venue days refused above).
  const { closureForBlock } = await import('@/lib/closures.js')
  const shut = closureForBlock(
    closures.filter((c: { date: string }) => c.date === date),
    { sportId: court.sportId, courtId: court.id, start: slotStart },
  )
  if (shut !== null) {
    return { error: NextResponse.json({ ok: false, code: 'disabled', note: (shut as { note: string }).note }, { status: 422 }) }
  }
  return { court, sport }
}

export async function POST(request: Request) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown'
  const retryAfter = limited(ip)
  if (retryAfter > 0) {
    const res = NextResponse.json({ ok: false, code: 'slow-down', retryAfterSecs: retryAfter }, { status: 429 })
    res.headers.set('Retry-After', String(retryAfter))
    return res
  }
  const gate = await guard(request)
  if (gate.error) return gate.error

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ ok: false, code: 'bad-body' }, { status: 400 })
  }
  const parsed = slotPriceWriteInputSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }
  const { courtId, date, slotStart, pricePaise } = parsed.data
  const ctx = await blockContext(courtId, date, slotStart)
  if (ctx.error) return ctx.error

  try {
    if (process.env.DATA_PROVIDER === 'atlas') {
      const { getDb } = await import('@/lib/db')
      const db = await getDb()
      await db
        .collection('slotPrices')
        .updateOne({ courtId, date, slotStart }, { $set: { courtId, date, slotStart, pricePaise } }, { upsert: true })
    } else {
      const { slotPrices } = await import('@/data/mock/catalog/slot-prices.js')
      const at = slotPrices.findIndex((p) => p.courtId === courtId && p.date === date && p.slotStart === slotStart)
      if (at < 0) slotPrices.push({ courtId, date, slotStart, pricePaise })
      else slotPrices[at]!.pricePaise = pricePaise
    }
  } catch {
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }

  const { logAudit } = await import('@/lib/audit.js')
  await logAudit({ actor: gate.session.id, action: 'slotPrices.set', target: `${courtId} ${date} ${slotStart}` })
  return NextResponse.json({ ok: true }, { status: 200 })
}

export async function DELETE(request: Request) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown'
  const retryAfter = limited(ip)
  if (retryAfter > 0) {
    const res = NextResponse.json({ ok: false, code: 'slow-down', retryAfterSecs: retryAfter }, { status: 429 })
    res.headers.set('Retry-After', String(retryAfter))
    return res
  }
  const gate = await guard(request)
  if (gate.error) return gate.error

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ ok: false, code: 'bad-body' }, { status: 400 })
  }
  const raw = body as { courtId?: unknown; date?: unknown; slotStart?: unknown; applyToAll?: unknown; scope?: unknown }
  if (typeof raw.courtId !== 'string' || !raw.courtId || typeof raw.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw.date)) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }

  // Clearing specials: one date only, or the whole court (all dates) so
  // each block prices from the common court price again.
  const scope = raw.applyToAll === true || raw.scope === 'all' ? 'all' : raw.scope === 'day' ? 'day' : null
  if (scope !== null) {
    try {
      let cleared = 0
      if (process.env.DATA_PROVIDER === 'atlas') {
        const { getDb } = await import('@/lib/db')
        const db = await getDb()
        const res = await db
          .collection('slotPrices')
          .deleteMany(scope === 'all' ? { courtId: raw.courtId } : { courtId: raw.courtId, date: raw.date })
        cleared = res.deletedCount ?? 0
      } else {
        const { slotPrices } = await import('@/data/mock/catalog/slot-prices.js')
        const kept = slotPrices.filter((p) =>
          scope === 'all' ? p.courtId !== raw.courtId : !(p.courtId === raw.courtId && p.date === raw.date),
        )
        cleared = slotPrices.length - kept.length
        slotPrices.length = 0
        slotPrices.push(...kept)
      }
      const { logAudit } = await import('@/lib/audit.js')
      await logAudit({
        actor: gate.session.id,
        action: scope === 'all' ? 'slotPrices.apply-all' : 'slotPrices.clear-day',
        target: scope === 'all' ? raw.courtId : `${raw.courtId} ${raw.date}`,
      })
      return NextResponse.json({ ok: true, cleared }, { status: 200 })
    } catch {
      return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
    }
  }

  if (typeof raw.slotStart !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(raw.slotStart)) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }
  const ctx = await blockContext(raw.courtId, raw.date, raw.slotStart)
  if (ctx.error) return ctx.error

  try {
    if (process.env.DATA_PROVIDER === 'atlas') {
      const { getDb } = await import('@/lib/db')
      const db = await getDb()
      await db.collection('slotPrices').deleteOne({ courtId: raw.courtId, date: raw.date, slotStart: raw.slotStart })
    } else {
      const { slotPrices } = await import('@/data/mock/catalog/slot-prices.js')
      const at = slotPrices.findIndex((p) => p.courtId === raw.courtId && p.date === raw.date && p.slotStart === raw.slotStart)
      if (at >= 0) slotPrices.splice(at, 1)
    }
  } catch {
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }

  const { logAudit } = await import('@/lib/audit.js')
  await logAudit({ actor: gate.session.id, action: 'slotPrices.clear', target: `${raw.courtId} ${raw.date} ${raw.slotStart}` })
  return NextResponse.json({ ok: true }, { status: 200 })
}
