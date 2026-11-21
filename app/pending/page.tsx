import Link from 'next/link'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { getBookingsByPhone, getCourts, getSports, getUi } from '@/data/site'
import { PendingPayButton } from '@/components/pending/pending-pay-button'

export const dynamic = 'force-dynamic'

function fmtDay(iso: string) {
  const [y, m, d] = iso.split('-').map(Number)
  const dt = new Date(y!, m! - 1, d!)
  return `${dt.toLocaleDateString('en-GB', { weekday: 'short' })} ${dt.getDate()} ${dt.toLocaleDateString('en-GB', { month: 'short' })}`
}

function fmtRange(start: string, end: string) {
  const t = (x: string) => {
    const [h, m] = x.split(':').map(Number)
    const ap = h! >= 12 ? 'PM' : 'AM'
    const hh = h! % 12 === 0 ? 12 : h! % 12
    return { text: `${hh}:${String(m).padStart(2, '0')}`, ap }
  }
  const a = t(start)
  const b = t(end)
  if (a.ap === b.ap) return `${a.text} – ${b.text} ${b.ap}`
  return `${a.text} ${a.ap} – ${b.text} ${b.ap}`
}

export default async function PendingPage() {
  const jar = await cookies()
  const { sessionUser, refreshBoost, refreshCookieName } = await import('@/lib/auth.js')
  const session =
    (await sessionUser(jar.get('saif_access')?.value)) ?? (await refreshBoost(jar.get(refreshCookieName())?.value))
  if (!session) redirect('/login')
  // Players only — staff use a separate profile/tab.
  if (session.role !== 'player') redirect('/super-admin')
  const [ui, sports, bookings] = await Promise.all([getUi(), getSports(), getBookingsByPhone(session.user.phone)])
  const courtsBySport = await Promise.all(sports.map((s: { slug: string }) => getCourts(s.slug)))
  const courtName = new Map<string, string>()
  const sportName = new Map<string, string>()
  sports.forEach((s: { slug: string; name: string }, i: number) => {
    sportName.set(s.slug, s.name)
    for (const c of courtsBySport[i] as Array<{ id: string; name: string }>) courtName.set(c.id, c.name)
  })

  const inr = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN')}`
  const owed = bookings.filter(
    (b: { status: string; amountPaise: number; paidPaise: number }) =>
      b.status === 'pending' && b.amountPaise - b.paidPaise > 0,
  )
  const owedTotal = owed.reduce(
    (n: number, b: { amountPaise: number; paidPaise: number }) => n + (b.amountPaise - b.paidPaise),
    0,
  )
  const now = new Date()
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  type Row = {
    id: string
    sportSlug: string
    courtId: string
    date: string
    slotStart: string
    slotEnd: string
    status: string
    amountPaise: number
    paidPaise: number
  }
  const live = (bookings as Row[]).filter((b) => b.status === 'pending' || b.status === 'paid')
  // Action needed first: overdue unpaid leads, then today onward.
  // Settled past bookings rest in history.
  const upcoming = live
    .filter((b) => b.date >= todayStr || b.status === 'pending')
    .sort((a, b) => (a.date === b.date ? (a.slotStart < b.slotStart ? -1 : 1) : a.date < b.date ? -1 : 1))
  const history = (bookings as Row[])
    .filter((b) => b.status === 'cancelled' || (b.status === 'paid' && b.date < todayStr))
    .sort((a, b) => (a.date === b.date ? (a.slotStart < b.slotStart ? -1 : 1) : a.date < b.date ? 1 : -1))
  const { getPaymentsByBooking } = await import('@/data/site')
  const shownPayments = await Promise.all(
    [...upcoming, ...history].map((b) => getPaymentsByBooking(b.id)),
  )
  const orderOf = new Map<string, string>()
  ;[...upcoming, ...history].forEach((b, i) => {
    const pays = shownPayments[i] as Array<{ orderId?: string }>
    const last = pays.filter((p) => p.orderId).pop()
    if (last?.orderId) orderOf.set(b.id, last.orderId)
  })
  const p = ui.stubs.pending
  const emptyLabel: string = ui.dashboard.pendingEmptyLabel

  return (
    <>
      <section className="mx-auto max-w-5xl px-4 py-6">
        <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-red-300">{p.heading}</p>
        <h1 className="mt-1 text-3xl font-black tracking-tight text-white">{p.heading}</h1>
        <p className="mt-1 text-sm text-white/60">{p.body}</p>

        {owed.length > 0 && (
          <div className="mt-5 rounded-[24px] bg-red/[0.08] px-5 py-4 text-center ring-1 ring-red/30">
            <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-white/50">{p.owedTitle}</p>
            <p className="mt-1 text-4xl font-black tracking-tight text-white tabular-nums">{inr(owedTotal)}</p>
          </div>
        )}
        {upcoming.length === 0 && history.length === 0 && (
          <p className="mt-5 rounded-2xl bg-white/[0.03] px-4 py-3.5 text-center text-sm font-bold text-white/60 ring-1 ring-white/10">
            {emptyLabel}
          </p>
        )}

        {upcoming.length > 0 && (
          <>
            <h2 className="mt-8 text-lg font-extrabold text-white">{p.upcomingTitle}</h2>
            <ul className="mt-3 space-y-3 sm:grid sm:grid-cols-2 sm:items-start sm:gap-4 sm:space-y-0">
              {upcoming.map((b: Row) => {
                const orderHref = orderOf.get(b.id)
                const balance = b.amountPaise - b.paidPaise
                const summary = (
                  <>
                    <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-white/40">
                      {sportName.get(b.sportSlug) ?? b.sportSlug} · {courtName.get(b.courtId) ?? ''}
                    </p>
                    <div className="mt-1.5 flex items-end justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-[15px] font-extrabold text-white">{fmtDay(b.date)}</p>
                        <p className="mt-0.5 text-[13px] font-bold text-white/55 tabular-nums">
                          {fmtRange(b.slotStart, b.slotEnd)}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        {balance > 0 ? (
                          <>
                            <p className="text-xl font-black tracking-tight text-white tabular-nums">{inr(balance)}</p>
                            <p className="mt-0.5 text-[11px] font-bold text-white/45 tabular-nums">
                              {p.paidLabel} {inr(b.paidPaise)} · {p.balanceLabel}
                            </p>
                          </>
                        ) : (
                          <span className="flex items-center gap-1.5 text-[12px] font-extrabold text-emerald-200">
                            <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                            {p.paidLabel}
                          </span>
                        )}
                      </div>
                    </div>
                    <span className="mt-2.5 block h-1 overflow-hidden rounded-full bg-white/10" aria-hidden>
                      <span
                        className={`block h-full rounded-full ${
                          balance > 0 ? 'bg-red shadow-[0_0_8px_rgba(220,38,38,0.7)]' : 'bg-emerald-400'
                        }`}
                        style={{ width: `${b.amountPaise > 0 ? Math.min(100, Math.round((b.paidPaise / b.amountPaise) * 100)) : 0}%` }}
                      />
                    </span>
                  </>
                )
                return (
                  <li
                    key={b.id}
                    className="overflow-hidden rounded-2xl bg-white/[0.03] ring-1 ring-white/10 transition-all hover:ring-white/20"
                  >
                    <div className="px-4 pb-3.5 pt-3.5">
                      {orderHref ? (
                        <Link
                          href={`/orders/${orderHref}`}
                          className="block rounded-xl transition-all active:scale-[0.99]"
                        >
                          {summary}
                        </Link>
                      ) : (
                        summary
                      )}
                      {balance > 0 && (
                        <PendingPayButton
                          bookingId={b.id}
                          amountPaise={balance}
                          dev={process.env.NODE_ENV !== 'production'}
                          copy={{
                            payNowLabel: ui.dashboard.payNowLabel,
                            payOrderLabel: ui.dashboard.payOrderLabel,
                            payDoneLabel: ui.dashboard.payDoneLabel,
                            payFailedLabel: ui.dashboard.payFailedLabel,
                            retryLabel: ui.dashboard.retryLabel,
                            payPaymentFailedLabel: ui.dashboard.payPaymentFailedLabel,
                          }}
                        />
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          </>
        )}

        {history.length > 0 && (
          <>
            <h2 className="mt-8 text-lg font-extrabold text-white">{p.historyTitle}</h2>
            <ul className="mt-3 divide-y divide-dashed divide-white/10 rounded-2xl bg-white/[0.02] px-4 ring-1 ring-white/10">
              {history.map(
                (b: {
                  id: string
                  sportSlug: string
                  courtId: string
                  date: string
                  slotStart: string
                  slotEnd: string
                  status: string
                  amountPaise: number
                  paidPaise: number
                }) => {
                  const orderHref = orderOf.get(b.id)
                  const row = (
                    <>
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-bold text-white/75">
                          {fmtDay(b.date)} · {fmtRange(b.slotStart, b.slotEnd)}
                        </p>
                        <p className="mt-0.5 truncate text-[11px] font-semibold text-white/40">
                          {sportName.get(b.sportSlug) ?? b.sportSlug} · {courtName.get(b.courtId) ?? ''}
                        </p>
                      </div>
                      {b.status === 'paid' ? (
                        <span className="flex shrink-0 items-center gap-1.5 text-[12px] font-extrabold text-emerald-200">
                          <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                          <span className="tabular-nums">{inr(b.paidPaise)}</span>
                        </span>
                      ) : (
                        <span className="shrink-0 text-[12px] font-bold text-white/40">{p.cancelledLabel}</span>
                      )}
                    </>
                  )
                  return (
                    <li key={b.id} className="py-3">
                      {orderHref ? (
                        <Link
                          href={`/orders/${orderHref}`}
                          className="flex items-center justify-between gap-3 rounded-xl transition-all hover:bg-white/[0.03] active:scale-[0.99]"
                        >
                          {row}
                        </Link>
                      ) : (
                        <div className="flex items-center justify-between gap-3">{row}</div>
                      )}
                    </li>
                  )
                },
              )}
            </ul>
          </>
        )}
      </section>
    </>
  )
}
