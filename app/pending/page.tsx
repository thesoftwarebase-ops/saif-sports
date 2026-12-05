import Link from 'next/link'
import { ShieldCheck, Wallet } from 'lucide-react'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { getUi } from '@/data/site'
import {
  type PlayerOrderCopy,
  type PlayerOrderRow,
} from '@/components/pending/player-order-card'
import {
  PlayerOrdersBrowser,
  type PlayerFilter,
  type PlayerOrdersBrowserCopy,
} from '@/components/pending/player-orders-browser'

export const dynamic = 'force-dynamic'

const FILTERS: readonly PlayerFilter[] = ['to-pay', 'paid', 'shut', 'history']

export default async function PendingPage({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string }>
}) {
  const jar = await cookies()
  const { sessionUser, refreshBoost, refreshCookieName } = await import('@/lib/auth.js')
  const session =
    (await sessionUser(jar.get('saif_access')?.value)) ?? (await refreshBoost(jar.get(refreshCookieName())?.value))
  if (!session) redirect('/login')
  if (session.role !== 'player') redirect('/super-admin')

  const sp = await searchParams
  const initialFilter: PlayerFilter = FILTERS.includes(sp.filter as PlayerFilter)
    ? (sp.filter as PlayerFilter)
    : 'to-pay'

  const ui = await getUi()
  const { getCheckoutConfig } = await import('@/lib/payments.js')
  const payment = await getCheckoutConfig()
  const { listOrdersForStaff } = await import('@/lib/order-list.js')
  const { playerOrderView } = await import('@/lib/player-orders.js')
  // Last 10 digits so old 10-digit and +91 booking rows both match.
  const phoneTerm = session.user.phone.replace(/\D/g, '').slice(-10)
  const orders = await listOrdersForStaff({ term: phoneTerm, player: true })
  const now = new Date()
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  const view = playerOrderView(orders.items as PlayerOrderRow[], today)

  const lists: Record<PlayerFilter, PlayerOrderRow[]> = {
    'to-pay': view.owed,
    paid: view.paidUpcoming,
    shut: view.shut,
    history: view.history,
  }

  const p = ui.stubs.pending
  const s = ui.staff
  const d = ui.dashboard
  const inr = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN')}`
  const cardCopy: PlayerOrderCopy = {
    slotsLabel: s.bookingsOrderSlotsLabel,
    slotLabel: p.slotSingularLabel,
    paidLabel: s.bookingsPaidLabel,
    pendingLabel: s.bookingsPendingLabel,
    cancelledLabel: s.bookingsCancelledLabel,
    refundDoneLabel: s.bookingsRefundDoneLabel,
    shutLabel: p.shutBadgeLabel,
    shutChipLabel: p.shutChipLabel,
    slotsPaidLabel: ui.order.slotsPaidLabel,
    totalCollectedLabel: p.totalCollectedLabel,
    notChargedLabel: s.chargesClosedLabel,
    refundLabel: s.bookingsOrderRefundLabel,
    reasonLabel: ui.order.cancelReasonLabel,
    keptLabel: p.keptLabel,
    dueNowLabel: p.dueNowLabel,
    overdueLabel: p.overdueLabel,
    paidInFullLabel: p.paidInFullLabel,
    settledLabel: p.settledLabel,
    includesExtrasLabel: p.includesExtrasLabel,
    viewReceiptLabel: s.manualReceiptLabel,
    payNowLabel: d.payNowLabel,
    payOrderLabel: d.payOrderLabel,
    payDoneLabel: d.payDoneLabel,
    payFailedLabel: d.payFailedLabel,
    retryLabel: d.retryLabel,
    payPaymentFailedLabel: d.payPaymentFailedLabel,
  }
  const browserCopy: PlayerOrdersBrowserCopy = {
    filterLabel: p.filterLabel,
    prevPageLabel: s.bookingsPrevPageLabel,
    nextPageLabel: s.bookingsNextPageLabel,
    bookLabel: d.bookLabel,
    filters: {
      'to-pay': p.toPayTitle,
      paid: p.paidChipLabel,
      shut: p.shutChipLabel,
      history: p.historyTitle,
    },
    empty: {
      'to-pay': p.emptyToPayLabel,
      paid: p.emptyPaidLabel,
      shut: p.emptyShutLabel,
      history: p.emptyHistoryLabel,
    },
  }
  const dev = process.env.NODE_ENV !== 'production' && payment.provider === 'mock'
  const owedSlotCount = view.owed.reduce((n, o) => n + o.liveSlots, 0)
  const nothingAtAll =
    view.owed.length === 0 &&
    view.paidUpcoming.length === 0 &&
    view.shut.length === 0 &&
    view.history.length === 0

  return (
    <section className="mx-auto max-w-5xl px-4 py-6">
      <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-red-300">{p.eyebrow}</p>
      <h1 className="mt-1 text-3xl font-black tracking-tight text-white">{p.heading}</h1>
      <p className="mt-1 text-sm text-white/60">{p.body}</p>

      {view.owedTotal > 0 && (
        <div className="relative mt-5 overflow-hidden rounded-[30px] border border-red/25 bg-[linear-gradient(135deg,rgba(92,12,24,0.66),rgba(10,23,53,0.95))] p-5 shadow-[0_24px_70px_-30px_rgba(220,38,38,0.45)] sm:p-6">
          <span aria-hidden className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-red/70 to-transparent" />
          <span aria-hidden className="pointer-events-none absolute -right-16 -top-20 h-52 w-52 rounded-full bg-red/15 blur-[70px]" />
          <div className="relative flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-white/45">{p.owedTitle}</p>
              <p className="mt-1 text-5xl font-black leading-none tracking-tight text-white tabular-nums">
                {inr(view.owedTotal)}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <span className="rounded-full bg-black/20 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.1em] text-white/65 ring-1 ring-white/10 tabular-nums">
                  {view.owed.length} {view.owed.length === 1 ? p.orderSingularLabel : p.ordersLabel}
                </span>
                <span className="rounded-full bg-black/20 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.1em] text-white/45 ring-1 ring-white/10 tabular-nums">
                  {owedSlotCount} {owedSlotCount === 1 ? p.slotSingularLabel : s.bookingsOrderSlotsLabel}
                </span>
              </div>
            </div>
            <span aria-hidden className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/[0.06] ring-1 ring-white/15">
              <Wallet className="h-5 w-5 text-red-100" />
            </span>
          </div>
        </div>
      )}

      {nothingAtAll ? (
        <div className="mt-5 flex flex-col items-center rounded-[24px] bg-white/[0.02] px-4 py-10 text-center ring-1 ring-white/10">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-400/10 ring-1 ring-emerald-400/30">
            <ShieldCheck aria-hidden className="h-6 w-6 text-emerald-200" />
          </span>
          <p className="mt-3 text-sm font-bold text-white/60">{d.pendingEmptyLabel}</p>
          <Link
            href="/dashboard"
            className="mt-4 flex min-h-[44px] items-center justify-center rounded-full bg-white/[0.05] px-5 text-[12px] font-extrabold text-white/70 ring-1 ring-white/10 transition-all hover:bg-white/[0.08] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red"
          >
            {d.bookLabel}
          </Link>
        </div>
      ) : (
        <PlayerOrdersBrowser
          lists={lists}
          initialFilter={initialFilter}
          copy={cardCopy}
          labels={browserCopy}
          dev={dev}
          payment={payment}
          checkoutName={ui.app.name}
          player={{ name: session.user.username, phone: session.user.phone }}
          today={today}
        />
      )}
    </section>
  )
}
