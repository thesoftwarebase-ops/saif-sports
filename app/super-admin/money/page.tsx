import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { getSports, getUi } from '@/data/site'
import { MoneyBrowser } from '@/components/super-admin/money-browser'
import { venueToday } from '@/lib/venue-time.js'

export const dynamic = 'force-dynamic'

// Money: the turf's daily tally — money in, money out, expected, owed.
// Super-admin only, full-width calendar board. The island below revalidates
// after mount, but the first paint is server-rendered from the same tally.
export default async function SuperAdminMoneyPage() {
  const jar = await cookies()
  const { sessionUser, refreshBoost, refreshCookieName } = await import('@/lib/auth.js')
  const session =
    (await sessionUser(jar.get('saif_access')?.value)) ?? (await refreshBoost(jar.get(refreshCookieName())?.value))
  if (!session) redirect('/super-admin/login')
  if (session.role !== 'super-admin') redirect('/admin/bookings')

  const ui = await getUi()
  const m = ui.money
  const todayIso = venueToday()
  const { getDayMoney } = await import('@/lib/reconcile.js')
  const { listOrdersForStaff, pendingOrdersAcrossDates } = await import('@/lib/order-list.js')
  const [initial, sportsList, allOrders] = await Promise.all([
    getDayMoney(todayIso).catch(() => null) as Promise<{
      tally: unknown
      lines: unknown[]
      tableLines?: unknown[]
      gaps: {
        under: Array<{ bookingId: string; player: string; slot: string; avatar: string | null; amount: number; payments?: number }>
        over: Array<{ bookingId: string; player: string; slot: string; avatar: string | null; amount: number; payments?: number }>
      }
    } | null>,
    getSports(),
    // Every sale ever made: the pending view reads the whole history so an
    // unpaid booking from any past day is on the board.
    listOrdersForStaff({}),
  ])
  const initialLines = Array.isArray(initial?.tableLines)
    ? initial.tableLines
    : Array.isArray(initial?.lines)
      ? initial.lines
      : []

  const weekday = (date: string) =>
    new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' })
  const dayNumber = (date: string) =>
    new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', timeZone: 'UTC' })
  const monthLabel = (date: string) =>
    new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' })

  type Order = (typeof allOrders.items)[number]
  type SlotRow = { courtId: string; courtName?: string; date: string; slotStart: string; slotEnd: string; status: string }
  const toCard = (o: Order) => {
    const liveSlots = o.liveSlots ?? o.slots
    const openCharges = o.chargeLines.filter(
      (x: { status: string; onOrder?: boolean; slotLive?: boolean }) =>
        x.status === 'pending' && (x.onOrder ? liveSlots > 0 : x.slotLive),
    )
    const slotDetails = ((o as { slotDetails?: SlotRow[] }).slotDetails ?? []).map((s) => ({
      courtId: s.courtId,
      courtName: s.courtName ?? '',
      date: s.date,
      start: s.slotStart,
      end: s.slotEnd,
      status: s.status,
    }))
    return {
      id: o.id,
      orderId: o.orderId ?? null,
      customerName: o.customerName,
      playerName: o.playerName || o.customerName,
      userPhone: o.userPhone,
      avatar: o.avatar ?? null,
      sportName: o.sportName,
      date: o.date,
      slotTimes: o.slotTimes,
      slotDetails,
      slots: o.slots,
      status: o.status,
      mode: o.mode,
      method: o.method,
      source: o.source,
      createdAt: o.createdAt,
      paid: o.paid,
      due: o.due,
      total: o.total,
      charges: o.charges,
      chargesDue: openCharges.reduce((n: number, x: { amountPaise: number }) => n + x.amountPaise, 0),
      chargesCount: openCharges.length,
      dateLabel: `${weekday(o.date)} · ${dayNumber(o.date)} ${monthLabel(o.date)}`,
    }
  }

  const pending = pendingOrdersAcrossDates(allOrders.items).map(toCard)

  return (
    <section className="w-full px-4 py-6 lg:px-8">
      <MoneyBrowser
        initialDate={todayIso}
        initialTally={(initial?.tally ?? null) as never}
        initialLines={initialLines as never[]}
        initialGaps={initial?.gaps ?? { under: [], over: [] }}
        sports={sportsList.map((s: { slug: string; name: string }) => ({ slug: s.slug, name: s.name }))}
        pending={pending as never[]}
        copy={{
          heading: m.heading,
          body: m.body,
          shownTitle: m.shownTitle,
          shownInLabel: m.shownInLabel,
          shownOutLabel: m.shownOutLabel,
          shownExpectedLabel: m.shownExpectedLabel,
          shownOwedLabel: m.shownOwedLabel,
          shownRefundsOwedLabel: m.shownRefundsOwedLabel,
          calendarLabel: m.calendarLabel,
          calendarHeading: m.calendarHeading,
          calendarTitle: m.calendarTitle,
          calendarBody: m.calendarBody,
          monthRangeLabel: m.monthRangeLabel,
          pendingHeading: m.pendingHeading,
          pendingTitle: m.pendingTitle,
          pendingBody: m.pendingBody,
          pendingRangeLabel: m.pendingRangeLabel,
          monthViewLabel: m.monthViewLabel,
          pendingViewLabel: m.pendingViewLabel,
          refreshLabel: m.refreshLabel,
          pendingOrdersLabel: m.pendingOrdersLabel,
          pendingSlotsLabel: m.pendingSlotsLabel,
          pendingCollectedLabel: m.pendingCollectedLabel,
          pendingDueLabel: m.pendingDueLabel,
          pendingEmpty: m.pendingEmpty,
          dayOrdersLabel: m.dayOrdersLabel,
          dayBasisLabel: m.dayBasisLabel,
          slotsLabel: m.slotsLabel,
          sportLabel: m.sportLabel,
          allSportsLabel: m.allSportsLabel,
          extrasLabel: m.extrasLabel,
          prevMonthLabel: m.prevMonthLabel,
          nextMonthLabel: m.nextMonthLabel,
          monthPickerLabel: m.monthPickerLabel,
          monthPickerHeading: m.monthPickerHeading,
          prevYearLabel: m.prevYearLabel,
          nextYearLabel: m.nextYearLabel,
          yearLabel: m.yearLabel,
          yearPickerHeading: m.yearPickerHeading,
          earlierYearsLabel: m.earlierYearsLabel,
          laterYearsLabel: m.laterYearsLabel,
          calendarNavLabel: m.calendarNavLabel,
          todayLabel: m.todayLabel,
          legendMatchedLabel: m.legendMatchedLabel,
          legendOwedLabel: m.legendOwedLabel,
          legendGapLabel: m.legendGapLabel,
          gapOverLabel: m.gapOverLabel,
          gapUnderLabel: m.gapUnderLabel,
          onlineLabel: m.onlineLabel,
          cashLabel: m.cashLabel,
          gpayLabel: m.gpayLabel,
          outTitle: m.outTitle,
          refundsOwedTitle: m.refundsOwedTitle,
          failedTitle: m.failedTitle,
          emptyLabel: m.emptyLabel,
          emptyBookingsLabel: m.emptyBookingsLabel,
          futureLabel: m.futureLabel,
          tableBookingLabel: m.tableBookingLabel,
          tableStatusLabel: m.tableStatusLabel,
          tableExtraChargeLabel: m.tableExtraChargeLabel,
          tableMethodLabel: m.tableMethodLabel,
          tableNoteLabel: m.tableNoteLabel,
          tableOrderLabel: m.tableOrderLabel,
          orderSlotsLabel: m.orderSlotsLabel,
          orderWideLabel: m.orderWideLabel,
          tableTimeLabel: m.tableTimeLabel,
          noRowsLabel: m.noRowsLabel,
          totalLabel: m.totalLabel,
          paidLabel: m.paidLabel,
          dueLabel: m.dueLabel,
          recordedByLabel: m.recordedByLabel,
          settlesLabel: m.settlesLabel,
          extrasTitle: m.extrasTitle,
          owedShutLabel: m.owedShutLabel,
          statusPaidLabel: m.statusPaidLabel,
          statusPendingLabel: m.statusPendingLabel,
          statusCancelledLabel: m.statusCancelledLabel,
          statusRefundDoneLabel: m.statusRefundDoneLabel,
          loadingLabel: m.loadingLabel,
          failedLabel: m.failedLabel,
          retryLabel: m.retryLabel,
          slowDownLabel: m.slowDownLabel,
          csvTitle: m.csvTitle,
          csvBody: m.csvBody,
          csvScopeLabel: m.csvScopeLabel,
          csvScopeHelp: m.csvScopeHelp,
          csvDayLabel: m.csvDayLabel,
          csvMonthLabel: m.csvMonthLabel,
          csvYearLabel: m.csvYearLabel,
          csvDayInputLabel: m.csvDayInputLabel,
          csvDayHelp: m.csvDayHelp,
          csvMonthInputLabel: m.csvMonthInputLabel,
          csvMonthHelp: m.csvMonthHelp,
          csvYearInputLabel: m.csvYearInputLabel,
          csvYearHelp: m.csvYearHelp,
          csvCurrentLabel: m.csvCurrentLabel,
          csvDownloadLabel: m.csvDownloadLabel,
          csvMakingLabel: m.csvMakingLabel,
          csvFailedLabel: m.csvFailedLabel,
          csvDoneLabel: m.csvDoneLabel,
          pdfDownloadLabel: m.pdfDownloadLabel,
          pdfMakingLabel: m.pdfMakingLabel,
          pdfDoneLabel: m.pdfDoneLabel,
          csvShowLabel: m.csvShowLabel,
          csvHideLabel: m.csvHideLabel,
          monthBoardTitle: m.monthBoardTitle,
          monthBoardBody: m.monthBoardBody,
          monthLoadingLabel: m.monthLoadingLabel,
          monthFailedLabel: m.monthFailedLabel,
          dayFutureLabel: m.dayFutureLabel,
          dayEmptyLabel: m.dayEmptyLabel,
          dayBookingsLabel: m.dayBookingsLabel,
          dayInLabel: m.dayInLabel,
          dayOwedLabel: m.dayOwedLabel,
          consoleLinkLabel: m.consoleLinkLabel,
          openDayLabel: m.openDayLabel,
          statusUnpaidLabel: m.statusUnpaidLabel,
          statusOwedLabel: m.statusOwedLabel,
          statusShutLabel: m.statusShutLabel,
          statusFailedLabel: m.statusFailedLabel,
          statusNotPaidLabel: m.statusNotPaidLabel,
          paidAtLabel: m.paidAtLabel,
          refundedAtLabel: m.refundedAtLabel,
          bookedOnLabel: m.bookedOnLabel,
          chargedAtLabel: m.chargedAtLabel,
          attemptedAtLabel: m.attemptedAtLabel,
          paidByLabel: m.paidByLabel,
          refundedToLabel: m.refundedToLabel,
          mixedLabel: m.mixedLabel,
          balanceLabel: m.balanceLabel,
          amountLabel: m.amountLabel,
          phoneLabel: m.phoneLabel,
          slotLabel: m.slotLabel,
          refundAmountLabel: m.refundAmountLabel,
          refundNoteLabel: m.refundNoteLabel,
          paymentsLabel: m.paymentsLabel,
          closeLabel: m.closeLabel,
          openDetailLabel: m.openDetailLabel,
          openOrderLabel: m.openOrderLabel,
          openBookingLabel: m.openBookingLabel,
          pagerLabel: m.pagerLabel,
          pagerShowingLabel: m.pagerShowingLabel,
          pagerOfLabel: m.pagerOfLabel,
          prevPageLabel: m.prevPageLabel,
          nextPageLabel: m.nextPageLabel,
          slots: m.slots,
        }}
      />
    </section>
  )
}
