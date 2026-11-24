import Link from 'next/link'
import { Check } from 'lucide-react'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { getBookingsByPhone, getClosures, getCourts, getSettings, getSports, getUi } from '@/data/site'
import { closureForBlock } from '@/lib/closures'
import { PendingPayButton } from '@/components/pending/pending-pay-button'

export const dynamic = 'force-dynamic'

function fmtDay(iso: string) {
  const f = fmtDayParts(iso)
  return `${f.wd} ${f.day} ${f.mon}`
}

function fmtDayParts(iso: string) {
  const [y, m, d] = iso.split('-').map(Number)
  const dt = new Date(y!, m! - 1, d!)
  return {
    wd: dt.toLocaleDateString('en-GB', { weekday: 'short' }),
    day: String(dt.getDate()),
    mon: dt.toLocaleDateString('en-GB', { month: 'short' }),
  }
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

function pageHref(o: number, h: number) {
  const q = new URLSearchParams()
  if (o > 1) q.set('opage', String(o))
  if (h > 1) q.set('hpage', String(h))
  const s = q.toString()
  return s ? `/pending?${s}` : '/pending'
}

function PageNav({
  page,
  pages,
  other,
  which,
  prevLabel,
  nextLabel,
}: {
  page: number
  pages: number
  other: number
  which: 'o' | 'h'
  prevLabel: string
  nextLabel: string
}) {
  if (pages <= 1) return null
  const nums = [...new Set([1, pages, page - 1, page, page + 1])]
    .filter((n) => n >= 1 && n <= pages)
    .sort((a, b) => a - b)
  const hrefFor = (n: number) => (which === 'o' ? pageHref(n, other) : pageHref(other, n))
  return (
    <nav className="mt-4 flex items-center justify-center gap-1.5" aria-label={`${prevLabel} / ${nextLabel}`}>
      <Link
        href={hrefFor(Math.max(1, page - 1))}
        aria-label={prevLabel}
        aria-disabled={page <= 1}
        className={`flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full ring-1 transition-all active:scale-[0.97] ${
          page <= 1 ? 'text-white/25 ring-white/[0.08]' : 'text-white/65 ring-white/10 hover:bg-white/[0.05] hover:text-white'
        }`}
      >
        <span aria-hidden className="text-lg font-black leading-none">‹</span>
      </Link>
      {nums.map((n, i) => (
        <span key={n} className="flex items-center gap-1.5">
          {i > 0 && nums[i - 1]! < n - 1 && (
            <span aria-hidden className="px-0.5 text-[12px] font-black text-white/30">
              …
            </span>
          )}
          <Link
            href={hrefFor(n)}
            aria-label={`${n}`}
            aria-current={n === page ? 'page' : undefined}
            className={`flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-[12px] font-extrabold tabular-nums transition-all active:scale-[0.97] ${
              n === page
                ? 'bg-red text-white shadow-[0_6px_20px_rgba(220,38,38,0.4)]'
                : 'text-white/55 ring-1 ring-white/[0.08] hover:bg-white/[0.04] hover:text-white'
            }`}
          >
            {n}
          </Link>
        </span>
      ))}
      <Link
        href={hrefFor(Math.min(pages, page + 1))}
        aria-label={nextLabel}
        aria-disabled={page >= pages}
        className={`flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full ring-1 transition-all active:scale-[0.97] ${
          page >= pages ? 'text-white/25 ring-white/[0.08]' : 'text-white/65 ring-white/10 hover:bg-white/[0.06] hover:text-white'
        }`}
      >
        <span aria-hidden className="text-lg font-black leading-none">›</span>
      </Link>
    </nav>
  )
}

export default async function PendingPage({
  searchParams,
}: {
  searchParams: Promise<{ opage?: string; hpage?: string }>
}) {
  const jar = await cookies()
  const { sessionUser, refreshBoost, refreshCookieName } = await import('@/lib/auth.js')
  const session =
    (await sessionUser(jar.get('saif_access')?.value)) ?? (await refreshBoost(jar.get(refreshCookieName())?.value))
  if (!session) redirect('/login')
  // Players only — staff use a separate profile/tab.
  if (session.role !== 'player') redirect('/super-admin')
  const sp = await searchParams
  const PAGE = 5
  const opage = Math.max(1, parseInt(typeof sp.opage === 'string' ? sp.opage : '1', 10) || 1)
  const hpage = Math.max(1, parseInt(typeof sp.hpage === 'string' ? sp.hpage : '1', 10) || 1)
  const [ui, sports, bookings, settings, closures] = await Promise.all([
    getUi(),
    getSports(),
    getBookingsByPhone(session.user.phone),
    getSettings(),
    getClosures(),
  ])
  const unpaidMinutes = settings.unpaidExpiryMinutes ?? 30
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
  const shutFor = (b: Row) =>
    closureForBlock(
      (closures as Array<{ date: string; sport: string | null; court: string | null; start: string | null; end: string | null; note: string }>).filter(
        (c) => c.date === b.date,
      ),
      { sportId: courtSport.get(b.courtId) ?? b.sportSlug, courtId: b.courtId, start: b.slotStart },
    )

  const inr = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN')}`
  const owed = bookings.filter(
    (b: { status: string; amountPaise: number; paidPaise: number }) =>
      b.status === 'pending' && b.amountPaise - b.paidPaise > 0,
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
    .filter((b) => b.status === 'cancelled' || b.status === 'refund-done' || (b.status === 'paid' && b.date < todayStr))
    .sort((a, b) => (a.date === b.date ? (a.slotStart < b.slotStart ? -1 : 1) : a.date < b.date ? 1 : -1))
  const { getExtraChargesByBooking } = await import('@/data/site')
  // Charges attach to every upcoming booking — including fully-paid
  // ones with extras added later (the owner-reported case).
  const upcomingCharges = await Promise.all(upcoming.map((b) => getExtraChargesByBooking(b.id)))
  const chargeDue = new Map<string, Array<{ id: string; label: string; amountPaise: number }>>()
  upcoming.forEach((b, i) => {
    const open = (
      upcomingCharges[i] as Array<{ id: string; label: string; amountPaise: number; status: string; paymentMode: string }>
    ).filter((c) => c.status === 'pending' && c.paymentMode === 'pending')
    if (open.length > 0) chargeDue.set(b.id, open)
  })
  const chargesOwedTotal = [...chargeDue.values()]
    .flat()
    .reduce((n, c) => n + c.amountPaise, 0)
  const owedTotal =
    owed.reduce((n: number, b: { amountPaise: number; paidPaise: number }) => n + (b.amountPaise - b.paidPaise), 0) +
    chargesOwedTotal
  const owedPaidTotal = owed.reduce((n: number, b: { paidPaise: number }) => n + b.paidPaise, 0)
  const opages = Math.max(1, Math.ceil(upcoming.length / PAGE))
  const hpages = Math.max(1, Math.ceil(history.length / PAGE))
  const oPage = Math.min(opage, opages)
  const hPage = Math.min(hpage, hpages)
  const upcomingShown = upcoming.slice((oPage - 1) * PAGE, oPage * PAGE)
  const historyShown = history.slice((hPage - 1) * PAGE, hPage * PAGE)
  const { getPaymentsByBooking } = await import('@/data/site')
  const shownPayments = await Promise.all(
    [...upcomingShown, ...historyShown].map((b) => getPaymentsByBooking(b.id)),
  )
  const orderOf = new Map<string, string>()
  ;[...upcomingShown, ...historyShown].forEach((b, i) => {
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

        {owedTotal > 0 && (
          <div className="relative mt-5 overflow-hidden rounded-[28px] bg-gradient-to-b from-red/[0.14] to-red/[0.04] px-5 py-5 text-center ring-1 ring-red/30 shadow-[0_18px_60px_rgba(220,38,38,0.18)]">
            <span aria-hidden className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-red/70 to-transparent" />
            <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-white/50">{p.owedTitle}</p>
            <p className="mt-1 text-5xl font-black tracking-tight text-white tabular-nums">{inr(owedTotal)}</p>
            <p className="mt-1.5 text-[12px] font-bold text-white/50 tabular-nums">
              {p.paidLabel} {inr(owedPaidTotal)} · {p.balanceLabel} {inr(owedTotal)}
            </p>
          </div>
        )}
        {upcoming.length === 0 && history.length === 0 && (
          <div className="mt-5 flex flex-col items-center rounded-[24px] bg-white/[0.02] px-4 py-10 text-center ring-1 ring-white/10">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-400/10 ring-1 ring-emerald-400/30">
              <Check aria-hidden className="h-6 w-6 text-emerald-200" strokeWidth={2.5} />
            </span>
            <p className="mt-3 text-sm font-bold text-white/60">{emptyLabel}</p>
          </div>
        )}

        {upcoming.length > 0 && (
          <>
            <h2 className="mt-8 text-lg font-extrabold text-white">
              {p.upcomingTitle} <span className="text-white/40 tabular-nums">· {upcoming.length}</span>
            </h2>
            <ul className="mt-3 space-y-3 sm:grid sm:grid-cols-2 sm:items-start sm:gap-4 sm:space-y-0">
              {upcomingShown.map((b: Row) => {
                const orderHref = orderOf.get(b.id)
                const balance = b.amountPaise - b.paidPaise
                const extras = chargeDue.get(b.id) ?? []
                const extrasTotal = extras.reduce((n, c) => n + c.amountPaise, 0)
                const dueNow = balance + extrasTotal
                const f = fmtDayParts(b.date)
                const body = (
                  <div className="flex gap-3.5">
                    <div
                      aria-hidden
                      className={`flex w-[68px] shrink-0 flex-col items-center justify-center self-stretch rounded-xl py-2.5 ${
                        dueNow > 0 ? 'bg-red/[0.12] ring-1 ring-red/30' : 'bg-emerald-400/10 ring-1 ring-emerald-400/30'
                      }`}
                    >
                      <span className="text-[9px] font-extrabold uppercase tracking-[0.16em] text-white/45">{f.wd}</span>
                      <span className="text-[26px] font-black leading-none text-white tabular-nums">{f.day}</span>
                      <span className="mt-0.5 text-[10px] font-bold text-white/45">{f.mon}</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[10px] font-extrabold uppercase tracking-[0.16em] text-white/40">
                        {sportName.get(b.sportSlug) ?? b.sportSlug} · {courtName.get(b.courtId) ?? ''}
                      </p>
                      {shutFor(b) !== null && b.status !== 'refund-done' && (
                        <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-amber-400/10 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.12em] text-amber-200 ring-1 ring-amber-400/40">
                          <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-amber-300" />
                          {p.shutBadgeLabel}
                        </p>
                      )}
                      <p className="mt-1 truncate text-[14px] font-extrabold text-white tabular-nums">
                        {fmtRange(b.slotStart, b.slotEnd)}
                      </p>
                      <div className="mt-1 flex items-center justify-between gap-2">
                        {dueNow > 0 ? (
                          <>
                            <p className="text-[11px] font-bold text-emerald-200/70 tabular-nums">
                              {p.paidLabel} {inr(b.paidPaise)}
                            </p>
                            <p className="text-[19px] font-black tracking-tight text-white tabular-nums">{inr(dueNow)}</p>
                          </>
                        ) : (
                          <span className="flex items-center gap-1.5 text-[12px] font-extrabold text-emerald-200">
                            <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                            {p.paidLabel}
                          </span>
                        )}
                      </div>
                      {b.paidPaise === 0 && dueNow > 0 && (
                        <p className="mt-1.5 rounded-xl bg-amber-400/10 px-2.5 py-1.5 text-[11px] font-bold leading-snug text-amber-200 ring-1 ring-amber-400/40 tabular-nums">
                          {p.unpaidPre} <span className="text-[13px] font-black text-white">{unpaidMinutes}</span> {p.unpaidPost}
                        </p>
                      )}
                      {extras.length > 0 && (
                        <ul className="mt-1.5 space-y-1 border-t border-dashed border-white/10 pt-1.5">
                          {extras.map((c) => (
                            <li key={c.id} className="flex items-center justify-between gap-3 text-[12px]">
                              <span className="truncate font-bold text-violet-200/80">+ {c.label}</span>
                              <span className="shrink-0 font-extrabold text-violet-200 tabular-nums">{inr(c.amountPaise)}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                      <span className="mt-2 block h-1 overflow-hidden rounded-full bg-white/10" aria-hidden>
                        <span
                          className={`block h-full rounded-full ${
                            dueNow > 0 ? 'bg-red shadow-[0_0_8px_rgba(220,38,38,0.7)]' : 'bg-emerald-400'
                          }`}
                          style={{
                            width: `${
                              b.amountPaise + extrasTotal > 0
                                ? Math.min(100, Math.round((b.paidPaise / (b.amountPaise + extrasTotal)) * 100))
                                : 0
                            }%`,
                          }}
                        />
                      </span>
                    </div>
                  </div>
                )
                return (
                  <li
                    key={b.id}
                    className={`overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.015] transition-all duration-300 hover:-translate-y-0.5 hover:border-white/20 hover:bg-white/[0.03] hover:shadow-[0_16px_50px_rgba(0,0,0,0.5)] active:scale-[0.99] ${
                      dueNow > 0
                        ? 'shadow-[inset_3px_0_0_rgba(220,38,38,0.8)]'
                        : 'shadow-[inset_3px_0_0_rgba(52,211,153,0.8)]'
                    }`}
                  >
                    <div className="px-4 pb-3.5 pt-3.5">
                      {orderHref ? (
                        <Link
                          href={`/orders/${orderHref}`}
                          className="block rounded-xl transition-all active:scale-[0.99]"
                        >
                          {body}
                        </Link>
                      ) : (
                        body
                      )}
                      {dueNow > 0 && shutFor(b) === null && (
                        <PendingPayButton
                          bookingId={b.id}
                          amountPaise={dueNow}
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
            <PageNav
              page={oPage}
              pages={opages}
              other={hPage}
              which="o"
              prevLabel={ui.staff.bookingsPrevPageLabel}
              nextLabel={ui.staff.bookingsNextPageLabel}
            />
          </>
        )}

        {history.length > 0 && (
          <>
            <h2 className="mt-8 text-lg font-extrabold text-white">
              {p.historyTitle} <span className="text-white/40 tabular-nums">· {history.length}</span>
            </h2>
            <ul className="mt-3 divide-y divide-dashed divide-white/10 rounded-2xl bg-white/[0.02] px-4 ring-1 ring-white/10">
              {historyShown.map(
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
                      ) : b.status === 'refund-done' ? (
                        <span className="shrink-0 rounded-full bg-teal-400/10 px-2 py-0.5 text-[11px] font-extrabold text-teal-100 ring-1 ring-teal-300/40">
                          {p.refundDoneLabel}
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
            <PageNav
              page={hPage}
              pages={hpages}
              other={oPage}
              which="h"
              prevLabel={ui.staff.bookingsPrevPageLabel}
              nextLabel={ui.staff.bookingsNextPageLabel}
            />
          </>
        )}
      </section>
    </>
  )
}
