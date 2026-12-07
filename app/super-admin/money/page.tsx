import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { getUi } from '@/data/site'
import { MoneyBrowser } from '@/components/super-admin/money-browser'

export const dynamic = 'force-dynamic'

// Money: the turf's daily tally — money in, money out, expected, owed.
// Super-admin only, full-width console table. The island below revalidates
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
  const now = new Date()
  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  const { getDayMoney } = await import('@/lib/reconcile.js')
  const initial = (await getDayMoney(todayIso).catch(() => null)) as {
    tally: unknown
    lines: unknown[]
    gaps: { under: Array<{ bookingId: string; player: string; slot: string; avatar: string | null; amount: number; payments?: number }>; over: Array<{ bookingId: string; player: string; slot: string; avatar: string | null; amount: number; payments?: number }> }
  } | null
  return (
    <section className="w-full px-4 py-6 lg:px-8">
      <MoneyBrowser
        initialDate={todayIso}
        initialTally={(initial?.tally ?? null) as never}
        initialLines={Array.isArray(initial?.lines) ? (initial.lines as never[]) : []}
        initialGaps={initial?.gaps ?? { under: [], over: [] }}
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
          prevMonthLabel: m.prevMonthLabel,
          nextMonthLabel: m.nextMonthLabel,
          prevYearLabel: m.prevYearLabel,
          nextYearLabel: m.nextYearLabel,
          yearLabel: m.yearLabel,
          todayLabel: m.todayLabel,
          legendMatchedLabel: m.legendMatchedLabel,
          legendOwedLabel: m.legendOwedLabel,
          legendGapLabel: m.legendGapLabel,
          inTitle: m.inTitle,
          onlineLabel: m.onlineLabel,
          cashLabel: m.cashLabel,
          gpayLabel: m.gpayLabel,
          openTabLabel: m.openTabLabel,
          settledLabel: m.settledLabel,
          outTitle: m.outTitle,
          refundsLabel: m.refundsLabel,
          expectedTitle: m.expectedTitle,
          expectedPaidLabel: m.expectedPaidLabel,
          expectedSettledLabel: m.expectedSettledLabel,
          owedTitle: m.owedTitle,
          refundsOwedTitle: m.refundsOwedTitle,
          failedTitle: m.failedTitle,
          gapTitle: m.gapTitle,
          matchedLabel: m.matchedLabel,
          gapLabel: m.gapLabel,
          emptyLabel: m.emptyLabel,
          futureLabel: m.futureLabel,
          countLabel: m.countLabel,
          tableDetailsLabel: m.tableDetailsLabel,
          tablePlayerLabel: m.tablePlayerLabel,
          tableBookingLabel: m.tableBookingLabel,
          tableStatusLabel: m.tableStatusLabel,
          tableExtraChargeLabel: m.tableExtraChargeLabel,
          tableTotalDueLabel: m.tableTotalDueLabel,
          tableMethodLabel: m.tableMethodLabel,
          tableRefundMethodLabel: m.tableRefundMethodLabel,
          tableNoteLabel: m.tableNoteLabel,
          tableOrderLabel: m.tableOrderLabel,
          tableRoomLabel: m.tableRoomLabel,
          manageBookingLabel: m.manageBookingLabel,
          orderExpandLabel: m.orderExpandLabel,
          orderCollapseLabel: m.orderCollapseLabel,
          orderSlotsLabel: m.orderSlotsLabel,
          orderWideLabel: m.orderWideLabel,
          tableTimeLabel: m.tableTimeLabel,
          failedAttemptLabel: m.failedAttemptLabel,
          allLabel: m.allLabel,
          noRowsLabel: m.noRowsLabel,
          totalLabel: m.totalLabel,
          paidLabel: m.paidLabel,
          dueLabel: m.dueLabel,
          recordedByLabel: m.recordedByLabel,
          settlesLabel: m.settlesLabel,
          extrasTitle: m.extrasTitle,
          owedShutLabel: m.owedShutLabel,
          gapOverLabel: m.gapOverLabel,
          gapUnderLabel: m.gapUnderLabel,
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
        }}
      />
    </section>
  )
}
