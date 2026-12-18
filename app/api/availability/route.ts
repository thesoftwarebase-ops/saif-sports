import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { addDays, isSlotElapsed, venueToday } from '@/lib/venue-time.js'

/*
 * Player availability — any signed-in user (player booking screens,
 * staff previews). One sport + one date → every court → every block
 * with its live state: free (with price), held (mid-payment), booked
 * (paid or owing), past (time gone), closed (shut with the note).
 * Read-only; holds and bookings are written by the booking step.
 */

const WINDOW_MS = 60 * 1000
const MAX_PER_WINDOW = 120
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

export async function GET(request: Request) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown'
  const retryAfter = limited(ip)
  if (retryAfter > 0) {
    const res = NextResponse.json({ ok: false, code: 'slow-down', retryAfterSecs: retryAfter }, { status: 429 })
    res.headers.set('Retry-After', String(retryAfter))
    return res
  }
  const jar = await cookies()
  const { sessionUser } = await import('@/lib/auth.js')
  const session = await sessionUser(jar.get('saif_access')?.value)
  if (!session) return NextResponse.json({ ok: false, code: 'unauthorized' }, { status: 401 })
  const isStaff = session.role === 'admin' || session.role === 'super-admin'

  const { searchParams } = new URL(request.url)
  const sportSlug = searchParams.get('sport') ?? ''
  const date = searchParams.get('date') ?? ''
  if (!sportSlug || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }

  try {
    const { releaseUnpaidExpired } = await import('@/lib/unpaid.js')
    await releaseUnpaidExpired()
    const { getSports, getCourts, getSettings, getClosures } = await import('@/data/site')
    const { buildSlots } = await import('@/lib/slots.js')
    const { resolveAdvancePercent, resolveSlotLengthMinutes, priceForSlot, resolvePeakPrice, isPeakSlot } = await import('@/lib/pricing.js')
    const { closureForBlock } = await import('@/lib/closures.js')
    const [sports, courts, settings, closures] = await Promise.all([
      getSports(),
      getCourts(sportSlug),
      getSettings(),
      getClosures(),
    ])
    const sport = sports.find((s: { slug: string }) => s.slug === sportSlug)
    if (!sport) return NextResponse.json({ ok: false, code: 'no-sport' }, { status: 404 })

    // The window number bounds the strip: today through window-1 ahead.
    const today = venueToday()
    const last = addDays(today, settings.bookingWindowDays - 1)
    // Staff screens (the Money day sheet, history views) may read any date,
    // past the player window or before today. Players always stay in window.
    const allDates = searchParams.get('allDates') === '1' && isStaff
    if (!allDates && (date < today || date > last)) {
      return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
    }

    const courtIds = courts.map((c: { id: string }) => c.id)
    let holds: Array<{ courtId: string; slotStart: string; userPhone?: string; orderId?: string; expiresAt?: Date; mode?: string }> = []
    let taken: Array<{ courtId: string; slotStart: string }> = []
    // Staff only: a slot whose booking was cancelled is free again, but
    // the counter needs to see that it was taken before - so the manual
    // booking sheet can say "Cancelled" instead of a plain free slot.
    let freed: Array<{ courtId: string; slotStart: string }> = []
    const priceByBlock = new Map<string, { pricePaise: number }>()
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
      if (isStaff) {
        freed = (await db
          .collection('bookings')
          .find({ courtId: { $in: courtIds }, date, status: { $in: ['cancelled', 'refund-done'] } })
          .toArray()) as typeof freed
      }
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
      if (isStaff) {
        const { bookings } = await import('@/data/mock/booking/bookings.js')
        freed = bookings.filter(
          (b: { courtId: string; date: string; status: string }) =>
            b.date === date &&
            courtIds.includes(b.courtId) &&
            (b.status === 'cancelled' || b.status === 'refund-done'),
        )
      }
    }

    const dayShuts = closures.filter((c: { date: string }) => c.date === date)

    const out = []
    for (const court of courts) {
      const length = resolveSlotLengthMinutes({
        court,
        sport,
        settings: {
          defaultAdvancePercent: settings.defaultAdvancePercent,
          defaultSlotLengthMinutes: settings.defaultSlotLengthMinutes,
        },
      })
      const blocks = buildSlots({
        open: sport.operatingHours.open,
        close: sport.operatingHours.close,
        slotLengthMinutes: length,
      })
      const peak = resolvePeakPrice({ court, sport })
      const advancePercent = resolveAdvancePercent({
        court,
        sport,
        settings: { defaultAdvancePercent: settings.defaultAdvancePercent },
      })
      const slots = []
      for (const b of blocks) {
        const override = priceByBlock.get(`${court.id}|${b.start}`) ?? null
        const pricePaise = priceForSlot({ slotPrice: override, slotStart: b.start, court, sport })
        const shut = closureForBlock(dayShuts, { sportId: court.sportId, courtId: court.id, start: b.start })
        // Any earlier date is history, not just today's blocks already started.
        const past = date < today || isSlotElapsed(date, b.start)
        const myHold = holds.find(
          (h) => h.courtId === court.id && h.slotStart === b.start && h.userPhone === session.user.phone && typeof h.orderId === 'string',
        )
        const status = shut !== null ? 'closed' : past ? 'past' : taken.some((t) => t.courtId === court.id && t.slotStart === b.start) ? 'booked' : holds.some((h) => h.courtId === court.id && h.slotStart === b.start) ? 'held' : 'free'
        slots.push({
          start: b.start,
          end: b.end,
          pricePaise,
          peak: peak.pricePaise !== null && isPeakSlot({ slotStart: b.start, window: peak.window }),
          special: override !== null,
          status,
          // The booking on this slot was cancelled: the slot is free
          // again, but the counter can see it was taken before.
          cancelled:
            status === 'free' && freed.some((f) => f.courtId === court.id && f.slotStart === b.start),
          note: shut ? (shut as { note: string }).note : null,
          mine: myHold !== undefined,
          orderId: myHold?.orderId ?? null,
          holdExpiresAt: myHold?.expiresAt instanceof Date ? myHold.expiresAt.toISOString() : null,
          holdMode: myHold?.mode === 'advance' || myHold?.mode === 'full' ? myHold.mode : null,
        })
      }
      out.push({ id: court.id, name: court.name, slotLengthMinutes: length, advancePercent, slots })
    }
    return NextResponse.json({ ok: true, sport: sportSlug, date, courts: out }, { status: 200 })
  } catch {
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }
}
