import { getBookingMonthCounts, getSports, getUi } from '@/data/site'
import type { ReactNode } from 'react'

export const dynamic = 'force-dynamic'

const PAGE_SIZE = 5
// 'ongoing' is the brief's word for the orders that are still to come;
// the old id 'active' is still accepted so old links land in the same
// list.
const STATUS_FILTERS = ['all', 'ongoing', 'paid', 'pending', 'pending-all', 'cancelled', 'refund-done'] as const
type StatusFilter = (typeof STATUS_FILTERS)[number]
const ALL_TABS: readonly StatusFilter[] = STATUS_FILTERS

function isoDay(y: number, m: number, d: number) {
  return `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

/**
 * The staff bookings console - month calendar with live dots, the status
 * tabs, the counter search, paging and the order rows. Shared by the
 * Super-Admin (/super-admin/bookings) and the Admin (/admin/bookings) so
 * both roles get exactly the same tooling; only the URL prefix differs.
 *
 * `action` is the role's own tool in the header - the Admin's counter
 * booking. The Super-Admin passes nothing: its counter lives on the sport
 * page.
 */
export async function BookingsConsole({
  basePath,
  heading,
  body,
  searchParams,
  tabs = ALL_TABS,
  defaultStatus = 'ongoing',
  action,
}: {
  basePath: string
  heading: string
  body: string
  searchParams: { page?: string; date?: string; month?: string; q?: string; phone?: string; status?: string }
  tabs?: readonly StatusFilter[]
  defaultStatus?: StatusFilter
  action?: ReactNode
}) {
  const sp = searchParams
  const rawStatus = typeof sp.status === 'string' ? sp.status : ''
  // 'active' was the old name of 'ongoing'.
  const wanted = rawStatus === 'active' ? 'ongoing' : rawStatus
  const status: StatusFilter =
    (STATUS_FILTERS as readonly string[]).includes(wanted) && tabs.includes(wanted as StatusFilter)
      ? (wanted as StatusFilter)
      : defaultStatus
  const now0 = new Date()
  const todayIso0 = `${now0.getFullYear()}-${String(now0.getMonth() + 1).padStart(2, '0')}-${String(now0.getDate()).padStart(2, '0')}`
  const date = typeof sp.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : todayIso0
  const rawQuery = typeof sp.q === 'string' ? sp.q : typeof sp.phone === 'string' ? sp.phone : ''
  const query = rawQuery.trim().replace(/\s+/g, ' ').slice(0, 60)
  const hunt = query.length >= 1 ? query : null
  const [my, mm] = typeof sp.month === 'string' && /^\d{4}-\d{2}$/.test(sp.month) ? sp.month.split('-').map(Number) : []
  const base = date ? date.split('-').map(Number) : null
  const now = new Date()
  const year = my ?? base?.[0] ?? now.getFullYear()
  const month = (mm !== undefined ? mm - 1 : (base?.[1] ?? now.getMonth() + 1) - 1) as number

  const rawPage = typeof sp.page === 'string' ? parseInt(sp.page, 10) : 1
  const { listOrdersForStaff, pendingOrdersAcrossDates } = await import('@/lib/order-list.js')
  // Start the list reads with the header/calendar reads: same inputs, one
  // wave instead of calendar -> list -> sports waterfalls.
  const pendingAllPromise =
    status === 'pending-all'
      ? Promise.all([
          listOrdersForStaff({ term: hunt }),
          hunt ? Promise.resolve(null) : listOrdersForStaff({ date }),
        ])
      : Promise.resolve(null)
  const singlePromise =
    status === 'pending-all' ? Promise.resolve(null) : listOrdersForStaff({ date, term: hunt })
  const [ui, monthCounts, sports, pendingAll, single] = await Promise.all([
    getUi(),
    getBookingMonthCounts({ from: isoDay(year, month, 1), to: isoDay(year, month + 1, 0) }),
    getSports(),
    pendingAllPromise,
    singlePromise,
  ])
  const dots: Record<string, { active: number; completed: number }> = {}
  for (const [d, c] of monthCounts) dots[d] = c as { active: number; completed: number }
  let firstList
  let firstCounts
  let firstTruncated
  if (status === 'pending-all') {
    // The all-pending view ignores the selected day for its list, while the
    // day's own counts still ride along so the date tabs stay honest.
    const [all, day] = pendingAll!
    firstList = pendingOrdersAcrossDates(all.items)
    firstCounts = (day ?? all).statusCounts
    firstTruncated = all.truncated === true
  } else {
    const first = single!
    firstList =
      status === 'all'
        ? first.items
        : status === 'ongoing'
          ? first.items.filter((o) => o.ongoing === true)
          : first.items.filter((o) => o.status === status)
    firstCounts = first.statusCounts
    firstTruncated = first.truncated === true
  }
  const firstPages = Math.max(1, Math.ceil(firstList.length / PAGE_SIZE))
  const firstPage = Math.min(Math.max(1, rawPage), firstPages)
  const firstSlice = firstList.slice((firstPage - 1) * PAGE_SIZE, firstPage * PAGE_SIZE)
  const sportNames = new Map(sports.map((s: { slug: string; name: string }) => [s.slug, s.name]))
  const enriched = firstSlice.map((o) => ({
    ...o,
    sportName: o.sportName ?? (sportNames.get(o.sportSlug) ?? o.sportSlug),
  }))

  const s = ui.staff
  const pages = firstPages
  const { BookingsBrowser } = await import('@/components/super-admin/bookings-browser')
  return (
    <section className="staff-pure-white mx-auto max-w-5xl px-4 py-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-3xl font-black tracking-tight text-white">{heading}</h1>
          <p className="mt-1 text-sm text-white/60">{body}</p>
        </div>
        {action}
      </div>
      <BookingsBrowser
        basePath={basePath}
        tabs={tabs}
        pageSize={PAGE_SIZE}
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
          counts: firstCounts,
          dots,
          truncated: firstTruncated,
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
        tabOngoingLabel: s.bookingsTabOngoingLabel,
        tabCompletedLabel: s.bookingsTabCompletedLabel,
        allLabel: s.bookingsTabAllLabel,
        filterLabel: s.bookingsFilterLabel,
        emptyLabel: s.bookingsEmptyLabel,
        emptyFilterLabel: s.bookingsEmptyFilterLabel,
        loadFailedLabel: s.bookingsLoadFailedLabel,
        pendingLabel: s.bookingsPendingLabel,
        pendingAllLabel: s.bookingsPendingAllLabel,
        pendingAllNote: s.bookingsPendingAllNote,
        pendingAllEmptyLabel: s.bookingsPendingAllEmptyLabel,
        paidLabel: s.bookingsPaidLabel,
        cancelledLabel: s.bookingsCancelledLabel,
        refundDoneLabel: s.bookingsRefundDoneLabel,
        prevPageLabel: s.bookingsPrevPageLabel,
        nextPageLabel: s.bookingsNextPageLabel,
        pagerLabel: s.pagerLabel,
        pagerShowingLabel: s.pagerShowingLabel,
        pagerOfLabel: s.pagerOfLabel,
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
