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
  if (!session || session.role !== 'super-admin') {
    redirect(session ? '/dashboard' : '/super-admin/login')
  }

  const ui = await getUi()
  const m = ui.money
  const now = new Date()
  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  const { getDayMoney } = await import('@/lib/reconcile.js')
  const initial = (await getDayMoney(todayIso).catch(() => null)) as { tally: unknown; lines: unknown } | null
  return (
    <section className="w-full px-4 py-6 lg:px-8">
      <MoneyBrowser
        initialDate={todayIso}
        initialTally={(initial?.tally ?? null) as never}
        initialLines={Array.isArray(initial?.lines) ? (initial.lines as never[]) : []}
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
          tableOrderLabel: m.tableOrderLabel,
          tableTimeLabel: m.tableTimeLabel,
          tableAmountLabel: m.tableAmountLabel,
          allLabel: m.allLabel,
          noRowsLabel: m.noRowsLabel,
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
        }}
      />
    </section>
  )
}
