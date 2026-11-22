import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'

/*
 * Staff bookings reads — super-admin only (admin role accepted from
 * day one for the Phase 6 stakeholder). The console browser island
 * moves on these instead of full page loads: one JSON round trip per
 * tap, sections repaint in place.
 *
 * GET /api/super-admin/bookings?date=&tab=active|completed&page=
 *   → one numbered page of enriched rows (player name + avatar path +
 *   sport/court names resolved server-side) + totals + tab counts.
 * GET /api/super-admin/booking-counts?from=&to=
 *   → per-day active/completed counts for the calendar dots.
 */

async function staffSession() {
  const jar = await cookies()
  const { sessionUser } = await import('@/lib/auth.js')
  const session = await sessionUser(jar.get('saif_access')?.value)
  if (!session || (session.role !== 'admin' && session.role !== 'super-admin')) return null
  return session
}

const TABS = {
  active: ['pending'],
  completed: ['paid', 'cancelled', 'refund-done'],
} as const

const PAGE_SIZE = 5

export async function GET(request: Request) {
  const session = await staffSession()
  if (!session) return NextResponse.json({ ok: false, code: 'unauthorized' }, { status: 401 })

  const { searchParams } = new URL(request.url)
  const date = searchParams.get('date') ?? ''
  const tab = searchParams.get('tab') === 'completed' ? 'completed' : 'active'
  const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10) || 1)
  // Staff type 10 digits; storage is E.164. Exact match on the indexed
  // field — no substring scans, instant at any volume.
  const rawPhone = (searchParams.get('phone') ?? '').replace(/\D/g, '')
  let phone: string | null = null
  if (rawPhone) {
    if (/^[6-9]\d{9}$/.test(rawPhone)) phone = `+91${rawPhone}`
    else if (/^91[6-9]\d{9}$/.test(rawPhone)) phone = `+${rawPhone}`
    else if (/^0[6-9]\d{9}$/.test(rawPhone)) phone = `+91${rawPhone.slice(1)}`
    else return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) && !phone) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }

  try {
    const { getBookingsPage, getSports, getCourts, getUsersByPhones, getAvatars, getExtraChargesByBooking } = await import('@/data/site')
    const [sports, booked, otherTotal] = await Promise.all([
      getSports(),
      getBookingsPage({ statuses: [...TABS[tab]], date: date || null, phone, page, limit: PAGE_SIZE, splitCharges: true }),
      getBookingsPage({ statuses: [...TABS[tab === 'active' ? 'completed' : 'active']], date: date || null, phone, page: 1, limit: 1, splitCharges: true }).then(
        (r) => r.total,
      ),
    ])
    const courtsBySport = await Promise.all(sports.map((s: { slug: string }) => getCourts(s.slug)))
    const courtName = new Map<string, string>()
    const sportName = new Map<string, string>()
    sports.forEach((s: { slug: string; name: string }, i: number) => {
      sportName.set(s.slug, s.name)
      for (const c of courtsBySport[i] as Array<{ id: string; name: string }>) courtName.set(c.id, c.name)
    })
    const usersByPhone = await getUsersByPhones(booked.items.map((b: { userPhone: string }) => b.userPhone))
    const avatars = await getAvatars()
    const chargesByBooking = await Promise.all(
      booked.items.map((b: { id: string }) => getExtraChargesByBooking(b.id)),
    )
    const chargesMap = new Map<string, number>()
    booked.items.forEach((b: { id: string }, i: number) => {
      const open = (chargesByBooking[i] as Array<{ amountPaise: number; status: string; paymentMode: string }>).filter(
        (c) => c.status === 'pending' && c.paymentMode === 'pending',
      )
      if (open.length > 0) {
        chargesMap.set(
          b.id,
          open.reduce((n, c) => n + c.amountPaise, 0),
        )
      }
    })
    const avatarPath = new Map<string, string>()
    for (const a of avatars as Array<{ id: string; path: string }>) avatarPath.set(a.id, a.path)

    const pages = Math.max(1, Math.ceil(booked.total / PAGE_SIZE))
    const counts = tab === 'active' ? { active: booked.total, completed: otherTotal } : { active: otherTotal, completed: booked.total }
    // The whole-day state rides along so the island can offer revert:
    // stamped rows mean this date was day-cancelled and not yet reverted.
    let dayCancelled = false
    if (/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      if (process.env.DATA_PROVIDER === 'atlas') {
        const { getDb } = await import('@/lib/db')
        const db = await getDb()
        dayCancelled = (await db.collection('bookings').findOne({ date, dayCancel: date })) !== null
      } else {
        const { bookings } = await import('@/data/mock/booking/bookings.js')
        dayCancelled = (bookings as Array<{ date: string; dayCancel?: string }>).some(
          (b) => b.date === date && b.dayCancel === date,
        )
      }
    }
    const items = booked.items.map(
      (b: {
        id: string
        userPhone: string
        customerName: string
        sportSlug: string
        courtId: string
        date: string
        slotStart: string
        slotEnd: string
        status: string
        amountPaise: number
        paidPaise: number
      }) => {
        const who = usersByPhone.get(b.userPhone) as { username?: string; avatarId?: string | null } | undefined
        return {
          ...b,
          playerName: who?.username || b.customerName,
          avatar: (who?.avatarId && avatarPath.get(who.avatarId)) || null,
          sportName: sportName.get(b.sportSlug) ?? b.sportSlug,
          courtName: courtName.get(b.courtId) ?? '',
          chargesPaise: chargesMap.get(b.id) ?? 0,
        }
      },
    )
    return NextResponse.json({ ok: true, items, total: booked.total, pages, page: Math.min(booked.page, pages), counts, dayCancelled }, { status: 200 })
  } catch {
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }
}
