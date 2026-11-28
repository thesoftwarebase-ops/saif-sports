import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { getBookingMonthCounts, getSports, getUi } from '@/data/site'
import { BookingsBrowser } from '@/components/super-admin/bookings-browser'

export const dynamic = 'force-dynamic'

const PAGE_SIZE = 5
const STATUS_FILTERS = ['all', 'active', 'paid', 'pending', 'cancelled', 'refund-done'] as const
type StatusFilter = (typeof STATUS_FILTERS)[number]
const ZERO_COUNTS = { all: 0, active: 0, paid: 0, pending: 0, cancelled: 0, refundDone: 0, completed: 0 }

function isoDay(y: number, m: number, d: number) {
  return `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

// Thin shell: gate + first paint. Every movement after mount lives in
// the browser island (JSON, no reloads).
export default async function SuperAdminBookingsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; date?: string; month?: string; q?: string; phone?: string; status?: string }>
}) {
  const jar = await cookies()
  const { sessionUser, refreshBoost, refreshCookieName } = await import('@/lib/auth.js')
  const session =
    (await sessionUser(jar.get('saif_access')?.value)) ?? (await refreshBoost(jar.get(refreshCookieName())?.value))
  if (!session || (session.role !== 'admin' && session.role !== 'super-admin')) {
    redirect(session ? '/dashboard' : '/super-admin/login')
  }

  const sp = await searchParams
  const rawStatus = typeof sp.status === 'string' ? sp.status : ''
  const status: StatusFilter = (STATUS_FILTERS as readonly string[]).includes(rawStatus)
    ? (rawStatus as StatusFilter)
    : 'active'
  // Opening default is today — the red disc always starts on the
  // current date instead of wherever the last pick left it.
  const now0 = new Date()
  const todayIso0 = `${now0.getFullYear()}-${String(now0.getMonth() + 1).padStart(2, '0')}-${String(now0.getDate()).padStart(2, '0')}`
  const date =
    typeof sp.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : todayIso0
  const rawQuery = typeof sp.q === 'string' ? sp.q : typeof sp.phone === 'string' ? sp.phone : ''
  const query = rawQuery.trim().replace(/\s+/g, ' ').slice(0, 60)
  // A counter search is a name or the last digits of the phone — one
  // digit or one letter is enough; the doorway matches it.
  const hunt = query.length >= 1 ? query : null
  const [my, mm] = typeof sp.month === 'string' && /^\d{4}-\d{2}$/.test(sp.month) ? sp.month.split('-').map(Number) : []
  const base = date ? date.split('-').map(Number) : null
  const now = new Date()
  const year = my ?? base?.[0] ?? now.getFullYear()
  const month = (mm !== undefined ? mm - 1 : (base?.[1] ?? now.getMonth() + 1) - 1) as number

  const [ui, monthCounts] = await Promise.all([
    getUi(),
    getBookingMonthCounts({ from: isoDay(year, month, 1), to: isoDay(year, month + 1, 0) }),
  ])
  const dots: Record<string, { active: number; completed: number }> = {}
  for (const [d, c] of monthCounts) dots[d] = c as { active: number; completed: number }
  const rawPage = typeof sp.page === 'string' ? parseInt(sp.page, 10) : 1
  const { listOrdersForStaff } = await import('@/lib/order-list.js')
  const first = date || hunt
    ? await listOrdersForStaff({ date, term: hunt })
    : { items: [], statusCounts: ZERO_COUNTS, truncated: false }
  const firstList =
    status === 'all'
      ? first.items
      : status === 'active'
        ? first.items.filter((o) => o.status === 'paid' || o.status === 'pending')
        : first.items.filter((o) => o.status === status)
  const firstPages = Math.max(1, Math.ceil(firstList.length / PAGE_SIZE))
  const firstPage = Math.min(Math.max(1, rawPage), firstPages)
  const firstSlice = firstList.slice((firstPage - 1) * PAGE_SIZE, firstPage * PAGE_SIZE)
  const sports = await getSports()
  const sportNames = new Map<string, string>(sports.map((s: { slug: string; name: string }) => [s.slug, s.name]))
  const enriched = firstSlice.map((o) => ({ ...o, sportName: o.sportName ?? (sportNames.get(o.sportSlug) ?? o.sportSlug) }))

  const s = ui.staff
  const pages = firstPages
  return (
    <section className="mx-auto max-w-5xl px-4 py-6">
      <h1 className="text-3xl font-black tracking-tight text-white">{s.bookingsHeading}</h1>
      <p className="mt-1 text-sm text-white/60">{s.bookingsBody}</p>
      <BookingsBrowser
        initial={{
          year,
          month,
          date,
          status,
          query,
          items: enriched,
          total: firstList.length,
          pages,
          page: firstPage,
          counts: first.statusCounts,
          dots,
          truncated: first.truncated === true,
        }}
        copy={{
          calendarLabel: s.bookingsCalendarLabel,
          prevMonthLabel: s.bookingsPrevMonthLabel,
          nextMonthLabel: s.bookingsNextMonthLabel,
          prevYearLabel: s.bookingsPrevYearLabel,
          nextYearLabel: s.bookingsNextYearLabel,
          pickerLabel: s.bookingsMonthPickerLabel,
          yearLabel: s.bookingsYearLabel,
          chargesTitle: s.bookingsChargesTitle,
          paidRowLabel: s.bookingsPaidRowLabel,
          dueLabel: ui.money.dueLabel,
          shutLabel: s.bookingsShutLabel,
          tabActiveLabel: s.bookingsTabActiveLabel,
          tabCompletedLabel: s.bookingsTabCompletedLabel,
          allLabel: s.bookingsTabAllLabel,
          filterLabel: s.bookingsFilterLabel,
          emptyLabel: s.bookingsEmptyLabel,
          emptyFilterLabel: s.bookingsEmptyFilterLabel,
          loadFailedLabel: s.bookingsLoadFailedLabel,
          pendingLabel: s.bookingsPendingLabel,
          paidLabel: s.bookingsPaidLabel,
          cancelledLabel: s.bookingsCancelledLabel,
          refundDoneLabel: s.bookingsRefundDoneLabel,
          prevPageLabel: s.bookingsPrevPageLabel,
          nextPageLabel: s.bookingsNextPageLabel,
          loadingLabel: s.bookingsLoadingLabel,
          searchLabel: s.bookingsSearchLabel,
          searchPlaceholder: s.bookingsSearchPlaceholder,
          clearLabel: ui.dashboard.clearLabel,
          collapseLabel: s.bookingsCollapseLabel,
          expandLabel: s.bookingsExpandLabel,
          orderExpandLabel: s.bookingsOrderExpandLabel,
          orderCollapseLabel: s.bookingsOrderCollapseLabel,
          orderCounterLabel: s.bookingsOrderCounterLabel,
          orderSlotsLabel: s.bookingsOrderSlotsLabel,
          orderFinalDueLabel: s.bookingsOrderFinalDueLabel,
          orderChargesLabel: s.bookingsOrderChargesLabel,
          chargesClosedLabel: s.chargesClosedLabel,
          chargesClosedNote: s.chargesClosedNote,
          orderRefundLabel: s.bookingsOrderRefundLabel,
          orderTotalLabel: s.bookingsOrderTotalLabel,
          truncatedLabel: s.bookingsTruncatedLabel,
          orderBalanceLabel: s.bookingsOrderBalanceLabel,
          orderOpenLabel: s.bookingsOrderOpenLabel,
          cashLabel: s.bookingsCashLabel,
          gpayLabel: s.bookingsGpayLabel,
          onlineLabel: s.bookingsOnlineLabel,
          orderCancelLabel: s.bookingsOrderCancelLabel,
          orderCancelBody: s.bookingsOrderCancelBody,
          orderCancelledTitle: s.bookingsOrderCancelledTitle,
          orderYesLabel: s.bookingsCancelYesLabel,
          orderNoLabel: s.bookingsCancelNoLabel,
          orderFailedLabel: s.bookingsFailedLabel,
          orderReasonLabel: s.bookingsCancelReasonLabel,
          orderReasonPlaceholder: s.bookingsCancelReasonPlaceholder,
        }}
      />
    </section>
  )
}

async function enrich(
  items: Array<{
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
    orderId: string | null
  }>,
) {
  const { getSports, getCourts, getUsersByPhones, getAvatars } = await import('@/data/site')
  const [sports, usersByPhone, avatars] = await Promise.all([
    getSports(),
    getUsersByPhones(items.map((b) => b.userPhone)),
    getAvatars(),
  ])
  const courtsBySport = await Promise.all(sports.map((s: { slug: string }) => getCourts(s.slug)))
  const courtName = new Map<string, string>()
  const courtSport = new Map<string, string>()
  const sportName = new Map<string, string>()
  sports.forEach((s: { slug: string; name: string }, i: number) => {
    sportName.set(s.slug, s.name)
    for (const c of courtsBySport[i] as Array<{ id: string; name: string; sportId?: string }>) {
      courtName.set(c.id, c.name)
      courtSport.set(c.id, c.sportId ?? s.slug)
    }
  })
  const avatarPath = new Map<string, string>()
  for (const a of avatars as Array<{ id: string; path: string }>) avatarPath.set(a.id, a.path)
  const { getExtraChargesByBooking, getClosures } = await import('@/data/site')
  const { closureForBlock } = await import('@/lib/closures.js')
  const chargesByBooking = await Promise.all(items.map((b) => getExtraChargesByBooking(b.id)))
  const allClosures = (await getClosures()) as Array<{ date: string; sport: string | null; court: string | null; start: string | null; end: string | null; note: string }>
  const chargesMap = new Map<string, number>()
  items.forEach((b, i) => {
    const open = (chargesByBooking[i] as Array<{ amountPaise: number; status: string; paymentMode: string }>).filter(
      (c) => c.status === 'pending' && c.paymentMode === 'pending',
    )
    if (open.length > 0) chargesMap.set(b.id, open.reduce((n, c) => n + c.amountPaise, 0))
  })
  return items.map((b) => {
    const who = usersByPhone.get(b.userPhone) as { username?: string; avatarId?: string | null } | undefined
    const shut =
      closureForBlock(
        allClosures.filter((c) => c.date === b.date),
        { sportId: courtSport.get(b.courtId) ?? b.sportSlug, courtId: b.courtId, start: b.slotStart },
      ) !== null
    return {
      ...b,
      playerName: who?.username || b.customerName,
      avatar: (who?.avatarId && avatarPath.get(who.avatarId)) || null,
      sportName: sportName.get(b.sportSlug) ?? b.sportSlug,
      courtName: courtName.get(b.courtId) ?? '',
      chargesPaise: chargesMap.get(b.id) ?? 0,
      orderId: b.orderId,
      shut,
    }
  })
}
