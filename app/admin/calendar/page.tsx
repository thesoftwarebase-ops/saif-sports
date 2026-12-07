import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { getSports, getUi } from '@/data/site'
import { addDays, venueToday } from '@/lib/venue-time.js'
import { adminSheetCopy, adminWeekCopy } from '@/lib/admin-copy.js'
import { WeekBoard } from '@/components/admin/week-board'

export const dynamic = 'force-dynamic'

const WEEK_DAYS = 7

/**
 * The Admin weekly calendar (BRIEF 7.1): today and the next six days -
 * the locked rolling window - with the bookings and pending orders of each
 * day. The window is a venue-clock window, so the board always starts on
 * the day the players are booking, never on a UTC date.
 *
 * The board also carries EVERY order that still owes money, on any date:
 * an unpaid booking from last week stays visible without moving any
 * calendar. It is a second read of the same money truth, not a second
 * source.
 */
export default async function AdminCalendarPage() {
  const jar = await cookies()
  const { sessionUser, refreshBoost, refreshCookieName } = await import('@/lib/auth.js')
  const session =
    (await sessionUser(jar.get('saif_access')?.value)) ?? (await refreshBoost(jar.get(refreshCookieName())?.value))
  if (!session) redirect('/admin/login')
  if (session.role === 'super-admin') redirect('/super-admin/money')
  if (session.role !== 'admin') redirect('/dashboard')

  const today = venueToday()
  const dates = Array.from({ length: WEEK_DAYS }, (_, i) => addDays(today, i))
  const from = dates[0]!
  const to = dates[dates.length - 1]!

  const { listOrdersForStaff } = await import('@/lib/order-list.js')
  const [ui, sports, week, all] = await Promise.all([
    getUi(),
    getSports(),
    listOrdersForStaff({ from, to }),
    // Every sale ever made: the pending view reads the whole history so
    // an unpaid booking from any past day is on the board.
    listOrdersForStaff({}),
  ])

  const weekday = (date: string) =>
    new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' })
  const dayNumber = (date: string) =>
    new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', timeZone: 'UTC' })
  const monthLabel = (date: string) =>
    new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' })
  const firstSlot = (times: string[]) => times[0]?.slice(0, 5) ?? '99:99'

  type Order = (typeof week.items)[number]

  const toCard = (o: Order, withDate: boolean) => {
    const openCharges = o.chargeLines.filter((x: { status: string }) => x.status === 'pending')
    return {
      id: o.id,
      customerName: o.customerName,
      playerName: o.playerName || o.customerName,
      avatar: o.avatar ?? null,
      sportName: o.sportName,
      slotTimes: o.slotTimes,
      slots: o.slots,
      status: o.status,
      paid: o.paid,
      due: o.due,
      total: o.total,
      chargesDue: openCharges.reduce((n: number, x: { amountPaise: number }) => n + x.amountPaise, 0),
      chargesCount: openCharges.length,
      ...(withDate ? { dateLabel: `${weekday(o.date)} · ${dayNumber(o.date)} ${monthLabel(o.date)}` } : {}),
    }
  }

  const byDate = new Map(dates.map((d) => [d, [] as Order[]]))
  for (const o of week.items) {
    if (o.status !== 'paid' && o.status !== 'pending') continue
    const bucket = byDate.get(o.date)
    if (!bucket) continue
    bucket.push(o)
  }

  const days = dates.map((date, index) => {
    const orders = (byDate.get(date) ?? []).sort((a, b) =>
      firstSlot(a.slotTimes) === firstSlot(b.slotTimes)
        ? a.createdAt < b.createdAt
          ? 1
          : -1
        : firstSlot(a.slotTimes) < firstSlot(b.slotTimes)
          ? -1
          : 1,
    )
    return {
      date,
      label: weekday(date),
      dayNumber: dayNumber(date),
      monthLabel: monthLabel(date),
      isToday: index === 0,
      isTomorrow: index === 1,
      orders: orders.map((o) => toCard(o, false)),
      collectedPaise: orders.reduce((n, o) => n + (o.paid ?? 0), 0),
      duePaise: orders.reduce((n, o) => n + (o.due ?? 0), 0),
      slotsCount: orders.reduce((n, o) => n + (o.slots ?? 0), 0),
      pendingCount: orders.filter((o) => o.status === 'pending').length,
    }
  })

  // The debt that has waited longest comes first.
  const pending = all.items
    .filter((o) => o.status === 'pending')
    .sort((a, b) => (a.date === b.date ? (a.createdAt < b.createdAt ? -1 : 1) : a.date < b.date ? -1 : 1))
    .map((o) => toCard(o, true))

  const rangeLabel = `${dayNumber(from)} – ${dayNumber(to)} ${monthLabel(to)}`

  return (
    <WeekBoard
      days={days}
      sports={sports.map((s: { slug: string; name: string }) => ({ slug: s.slug, name: s.name }))}
      copy={adminWeekCopy(ui)}
      rangeLabel={rangeLabel}
      pending={pending}
      sheetCopy={adminSheetCopy(ui)}
    />
  )
}
