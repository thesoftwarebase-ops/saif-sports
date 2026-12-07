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
    new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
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
      isToday: index === 0,
      isTomorrow: index === 1,
      orders: orders.map((o) => ({
        id: o.id,
        customerName: o.customerName,
        sportName: o.sportName,
        date: o.date,
        slotTimes: o.slotTimes,
        slots: o.slots,
        status: o.status,
        paid: o.paid,
        due: o.due,
        total: o.total,
        chargeLines: o.chargeLines,
      })),
      collectedPaise: orders.reduce((n, o) => n + (o.paid ?? 0), 0),
      duePaise: orders.reduce((n, o) => n + (o.due ?? 0), 0),
    }
  })

  return (
    <WeekBoard
      days={days}
      sports={sports.map((s: { slug: string; name: string }) => ({ slug: s.slug, name: s.name }))}
      copy={c}
    />
  )
}
