import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'

/*
 * Staff slots read — super-admin only.
 * Derived slots per court for one date (no writes): opening hours ÷
 * resolved slot length, priced per block (override → peak → base).
 * The list is rebuilt on every call — nothing about slots is stored.
 */

async function staffSession() {
  const jar = await cookies()
  const { sessionUser } = await import('@/lib/auth.js')
  const session = await sessionUser(jar.get('saif_access')?.value)
  if (!session || session.role !== 'super-admin') return null
  return session
}

export async function GET(request: Request) {
  const session = await staffSession()
  if (!session) return NextResponse.json({ ok: false, code: 'unauthorized' }, { status: 401 })

  const { searchParams } = new URL(request.url)
  const sportSlug = searchParams.get('sport') ?? ''
  const date = searchParams.get('date') ?? ''
  const onlyCourt = searchParams.get('court') ?? ''
  if (!sportSlug || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }

  try {
    const { getSports, getCourts, getSettings, getSlotPrice, getClosures } = await import('@/data/site')
    const { buildSlots } = await import('@/lib/slots.js')
    const { resolveSlotLengthMinutes, priceForSlot, resolvePeakPrice, isPeakSlot } = await import('@/lib/pricing.js')
    const { closureForBlock } = await import('@/lib/closures.js')
    const [sports, courts, settings, closures] = await Promise.all([
      getSports(),
      getCourts(sportSlug),
      getSettings(),
      getClosures(),
    ])
    const sport = sports.find((s: { slug: string }) => s.slug === sportSlug)
    if (!sport) return NextResponse.json({ ok: false, code: 'no-sport' }, { status: 404 })
    const wanted = onlyCourt ? courts.filter((c: { id: string }) => c.id === onlyCourt) : courts
    if (onlyCourt && wanted.length === 0) return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })

    // Venue whole-day rows (no sport, court, or window) carry the old
    // disabled-day meaning; scoped rows surface in step 3 display.
    const disabledRow =
      closures.find(
        (c: { date: string; sport: string | null; court: string | null; start: string | null }) =>
          c.date === date && c.sport === null && c.court === null && c.start === null,
      ) ?? null
    const disabled = disabledRow !== null
    const out = []
    for (const court of wanted) {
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
      const dayShuts = closures.filter((c: { date: string }) => c.date === date)
      const slots = []
      for (const b of blocks) {
        const override = await getSlotPrice(court.id, date, b.start)
        const pricePaise = priceForSlot({ slotPrice: override, slotStart: b.start, court, sport })
        const shut = closureForBlock(dayShuts, { sportId: court.sportId, courtId: court.id, start: b.start })
        slots.push({
          start: b.start,
          end: b.end,
          pricePaise,
          peak: peak.pricePaise !== null && isPeakSlot({ slotStart: b.start, window: peak.window }),
          override: override ? override.pricePaise : null,
          closed: shut !== null,
          closedNote: shut ? (shut as { note: string }).note : null,
          closedId: shut ? (shut as { id: string }).id ?? null : null,
        })
      }
      out.push({ id: court.id, name: court.name, slotLengthMinutes: length, slots })
    }
    return NextResponse.json({ ok: true, sport: sportSlug, date, disabled, disabledNote: disabledRow?.note ?? null, courts: out }, { status: 200 })
  } catch {
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }
}
