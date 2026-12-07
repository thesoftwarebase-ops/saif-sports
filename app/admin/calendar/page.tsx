import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { getSports, getUi } from '@/data/site'
import { addDays, venueToday } from '@/lib/venue-time.js'
import { WeekBoard } from '@/components/admin/week-board'

export const dynamic = 'force-dynamic'

const WEEK_DAYS = 7

/**
 * The Admin weekly calendar (BRIEF 7.1): today and the next six days -
 * the locked rolling window - with the bookings and pending orders of each
 * day. The window is a venue-clock window, so the board always starts on the
 * day the players are booking, never on a UTC date.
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

  const [ui, sports, { items }] = await Promise.all([
    getUi(),
    getSports(),
    import('@/lib/order-list.js').then((m) => m.listOrdersForStaff({ from, to })),
  ])
  const c = ui.staff.adminOps

  const byDate = new Map(dates.map((d) => [d, [] as typeof items]))
  for (const o of items) {
    if (o.status !== 'paid' && o.status !== 'pending') continue
    const bucket = byDate.get(o.date)
    if (!bucket) continue
    bucket.push(o)
  }

  const weekday = (date: string) =>
    new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' })
  const dayNumber = (date: string) =>
    new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', timeZone: 'UTC' })
  const monthLabel = (date: string) =>
    new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' })
  const firstSlot = (times: string[]) => times[0]?.slice(0, 5) ?? '99:99'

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
      orders: orders.map((o: {
        id: string
        customerName: string
        playerName?: string
        avatar?: string | null
        sportName: string
        slotTimes: string[]
        slots: number
        status: string
        paid: number
        due: number
        total: number
        chargeLines: Array<{ status: string; amountPaise: number }>
      }) => {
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
        }
      }),
      collectedPaise: orders.reduce((n, o) => n + (o.paid ?? 0), 0),
      duePaise: orders.reduce((n, o) => n + (o.due ?? 0), 0),
      slotsCount: orders.reduce((n, o) => n + (o.slots ?? 0), 0),
      pendingCount: orders.filter((o) => o.status === 'pending').length,
    }
  })

  const rangeLabel = `${dayNumber(from)} – ${dayNumber(to)} ${monthLabel(to)}`

  return (
    <WeekBoard
      days={days}
      sports={sports.map((s: { slug: string; name: string }) => ({ slug: s.slug, name: s.name }))}
      copy={c}
      rangeLabel={rangeLabel}
    />
  )
}
