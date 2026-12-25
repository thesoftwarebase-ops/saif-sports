import Link from 'next/link'
import { cookies } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { ArrowLeft, Check, TriangleAlert, X } from 'lucide-react'
import { PendingPayButton } from '@/components/pending/pending-pay-button'
import {
  getClosures,
  getCourts,
  getExtraChargesByBookings,
  getOrderReceipt,
  getPaymentsByBookings,
  getRefundsByBookings,
  getSettings,
  getSports,
  getUi,
} from '@/data/site'
import { closureForBlock } from '@/lib/closures'

export const dynamic = 'force-dynamic'

function groupByBooking<T extends { bookingId: string }>(bookings: Array<{ id: string }>, rows: T[]): T[][] {
  const byId = new Map<string, T[]>()
  for (const row of rows) {
    const list = byId.get(row.bookingId)
    if (list) list.push(row)
    else byId.set(row.bookingId, [row])
  }
  return bookings.map((b) => byId.get(b.id) ?? [])
}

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

function fmtStamp(iso: string) {
  const dt = new Date(iso)
  if (Number.isNaN(dt.getTime())) return iso
  return `${dt.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}, ${dt
    .toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true })
    .toUpperCase()}`
}

export default async function OrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ orderId: string }>
  searchParams: Promise<{ from?: string }>
}) {
  const jar = await cookies()
  const { sessionUser, refreshBoost, refreshCookieName } = await import('@/lib/auth.js')
  const session =
    (await sessionUser(jar.get('saif_access')?.value)) ?? (await refreshBoost(jar.get(refreshCookieName())?.value))
  if (!session) redirect('/login')
  if (session.role !== 'player') redirect('/super-admin')

  const { orderId } = await params
  const { from } = await searchParams
  const backFilter = from === 'paid' || from === 'shut' || from === 'history' ? from : null
  const backHref = backFilter ? `/pending?filter=${backFilter}` : '/pending'
  const [ui, sports, receipt, settings] = await Promise.all([getUi(), getSports(), getOrderReceipt(orderId), getSettings()])
  if (!receipt || receipt.bookings.length === 0) notFound()
  if (receipt.bookings.some((b: { userPhone: string }) => b.userPhone !== session.user.phone)) notFound()
  const { getCheckoutConfig } = await import('@/lib/payments.js')
  const unpaidMinutes = settings.unpaidExpiryMinutes ?? 30
  const bookingIds = receipt.bookings.map((b: { id: string }) => b.id)
  // One wave: checkout config, court names, closures and every money row.
  const [payment, courtsBySport, closures, paymentRows, chargeRows, refundRows] = await Promise.all([
    getCheckoutConfig(),
    Promise.all(sports.map((s: { slug: string }) => getCourts(s.slug))),
    getClosures(),
    getPaymentsByBookings(bookingIds),
    getExtraChargesByBookings(bookingIds),
    getRefundsByBookings(bookingIds),
  ])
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
  const paysByBooking = groupByBooking(receipt.bookings, paymentRows)
  const chargesByBooking = groupByBooking(receipt.bookings, chargeRows)
  const refundsByBooking = groupByBooking(receipt.bookings, refundRows)
  const firstCapturedByBooking = new Map()
  paysByBooking.forEach((pays, i) => {
    const bid = (receipt.bookings[i] as { id: string }).id
    const first = (pays as unknown as Array<{ status: string; method: string; createdAt: string }>).filter((x) => x.status === 'captured').sort((x, y) => (x.createdAt < y.createdAt ? -1 : 1))[0]
    if (first) firstCapturedByBooking.set(bid, first.method)
  })
  const refundLines = refundsByBooking.flatMap((list, i) =>
    (list as unknown as Array<{ id: string; bookingId: string; amountPaise: number; method: string; note: string; createdAt: string; recordedBy: string }>).map((r) => {
      const om = firstCapturedByBooking.get(r.bookingId) as string | undefined
      const orig = om === 'cash' ? 'Cash' : om === 'gpay' ? 'GPay' : om ? ui.money.onlineLabel : null
      const here = r.method === 'gpay' ? 'GPay' : 'Cash'
      return {
        id: r.id,
        amountPaise: r.amountPaise,
        status: 'refunded',
        method: orig && orig !== here ? `${orig} \u2192 ${here}` : here,
        note: r.note ?? '',
        createdAt: r.createdAt,
        bookingId: r.bookingId,
        chargeId: null,
      }
    }),
  )
  const chargeLines = chargesByBooking.flatMap((list, i) =>
    (list as unknown as Array<{ id: string; label: string; amountPaise: number; status: string; orderId?: string }>).map((c) => ({
      ...c,
      bookingId: (receipt.bookings[i] as { id: string }).id,
    })),
  )
  const timeline = [
    ...paysByBooking.flatMap((pays, i) =>
      (
        pays as unknown as Array<{
          id: string
          amountPaise: number
          status: string
          method: string
          createdAt: string
          chargeId?: string | null
        }>
      ).map((p) => ({
        ...p,
        bookingId: (receipt.bookings[i] as { id: string }).id,
        chargeId: p.chargeId ?? null,
      })),
    ),
    ...refundLines,
  ].sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1))

  const inr = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN')}`
  const o = ui.order
  const payMethodLabel = (method: string, refunded: boolean) =>
    refunded
      ? method
      : method === 'cash'
        ? ui.money.cashLabel
        : method === 'gpay'
          ? ui.money.gpayLabel
          : ui.money.onlineLabel
  const payStatusLabel = (status: string) =>
    status === 'captured'
      ? o.paidLabel
      : status === 'refunded'
        ? o.refundLabel
        : status === 'failed'
          ? ui.money.failedAttemptLabel
          : o.pendingLabel
  const bookingById = new Map(
    (
      receipt.bookings as Array<{
        id: string
        slotStart: string
        slotEnd: string
        amountPaise: number
        advancePaise?: number
      }>
    ).map((b) => [b.id, b]),
  )
  const chargeLabelById = new Map(chargeLines.map((c) => [c.id, c.label]))
  // Label the money trail: first money on a slot is its advance, later
  // money is a balance. A single full payment stays unlabelled.
  const paymentKind = new Map<string, 'advance' | 'balance'>()
  const paidSoFar = new Map<string, number>()
  for (const p of timeline) {
    if (p.status !== 'captured' || p.chargeId) continue
    const b = bookingById.get(p.bookingId)
    if (!b) continue
    const before = paidSoFar.get(p.bookingId) ?? 0
    const after = before + p.amountPaise
    const advance = b.advancePaise ?? 0
    // A single full payment is neither an advance nor a balance.
    if (advance > 0 && advance < b.amountPaise && !(before === 0 && after >= b.amountPaise)) {
      paymentKind.set(p.id, after <= advance ? 'advance' : 'balance')
    }
    paidSoFar.set(p.bookingId, after)
  }
  const paymentContext = (p: { id: string; bookingId: string; chargeId?: string | null }) => {
    const charge = p.chargeId ? chargeLabelById.get(p.chargeId) : null
    if (charge) return charge
    const slot = bookingById.get(p.bookingId)
    if (!slot) return null
    const kind = paymentKind.get(p.id)
    return `${fmtRange(slot.slotStart, slot.slotEnd)}${
      kind ? ` · ${kind === 'advance' ? ui.dashboard.advanceLabel : o.balanceLabel}` : ''
    }`
  }
  const closuresByDate = new Map<string, typeof closures>()
  for (const c of closures as Array<{ date: string }>) {
    const list = closuresByDate.get(c.date) ?? []
    list.push(c as (typeof closures)[number])
    closuresByDate.set(c.date, list)
  }
  const shutByBooking = new Map<string, boolean>(
    (receipt.bookings as Array<{ id: string; sportSlug: string; courtId: string; date: string; slotStart: string; status: string }>).map((b) => [
      b.id,
      b.status !== 'refund-done' &&
        closureForBlock(
          closuresByDate.get(b.date) ?? [],
          { sportId: courtSport.get(b.courtId) ?? b.sportSlug, courtId: b.courtId, start: b.slotStart },
        ) !== null,
    ]),
  )
  const total = receipt.bookings.reduce(
    (n: number, b: { amountPaise: number }) => n + b.amountPaise,
    0,
  )
  const paid = receipt.bookings.reduce(
    (n: number, b: { paidPaise: number }) => n + b.paidPaise,
    0,
  )
  const liveIds = new Set(
    (receipt.bookings as Array<{ id: string; status: string }>)
      .filter((b) => b.status === 'pending' || b.status === 'paid')
      .map((b) => b.id),
  )
  const shutIds = new Set(
    (receipt.bookings as Array<{ id: string }>).filter((b) => shutByBooking.get(b.id) === true).map((b) => b.id),
  )
  const liveOpenIds = new Set([...liveIds].filter((id) => !shutIds.has(id)))
  const balance = (receipt.bookings as Array<{ id: string; amountPaise: number; paidPaise: number }>)
    .filter((b) => liveOpenIds.has(b.id))
    .reduce((n, b) => n + (b.amountPaise - b.paidPaise), 0)
  const chargeOpen = (c: { status: string; bookingId?: string; orderId?: string }) =>
    c.status === 'pending' &&
    (c.orderId ? liveOpenIds.size > 0 : liveOpenIds.has(c.bookingId ?? ''))
  const chargesDue = chargeLines.filter(chargeOpen).reduce((n, c) => n + c.amountPaise, 0)
  const dueNow = balance + chargesDue
  const allLiveBalance = (receipt.bookings as Array<{ id: string; amountPaise: number; paidPaise: number }>)
    .filter((b) => liveIds.has(b.id))
    .reduce((n, b) => n + (b.amountPaise - b.paidPaise), 0)
  const allLiveCharges = chargeLines
    .filter(
      (c) =>
        c.status === 'pending' &&
        (c.orderId ? liveIds.size > 0 : liveIds.has((c as { bookingId?: string }).bookingId ?? '')),
    )
    .reduce((n, c) => n + c.amountPaise, 0)
  const shutDue = Math.max(0, allLiveBalance + allLiveCharges - dueNow)
  const payableDue = dueNow
  const { orderStatus } = await import('@/lib/orders.js')
  const status = orderStatus(
    receipt.bookings as Array<{ status: string; amountPaise: number; paidPaise: number }>,
    chargesDue > 0,
  )
  const paidExtras = chargeLines
    .filter((c) => c.status === 'paid')
    .reduce((n, c) => n + c.amountPaise, 0)
  const totalCollected = paid + paidExtras
  const shutCollected = (receipt.bookings as Array<{ id: string; paidPaise: number }>)
    .filter((b) => shutIds.has(b.id))
    .reduce((n, b) => n + Math.max(0, b.paidPaise), 0)
  // A shut block is not a balance to pay: the hero must say refund-to-follow,
  // never "Pending ₹0". Live mixed orders with a real balance stay pending.
  const shutHero = shutIds.size > 0 && status !== 'refund-done' && dueNow === 0
  const closedBookings = (receipt.bookings as Array<{ status: string; cancelReason?: string }>).filter(
    (b) => b.status === 'cancelled' || b.status === 'refund-done',
  )
  const closedReasons = [
    ...new Set(
      closedBookings
        .map((b) => b.cancelReason)
        .filter((r): r is string => typeof r === 'string' && r.length > 0),
    ),
  ]
  const allClosed = closedBookings.length === receipt.bookings.length
  const cancelNote = allClosed && closedReasons.length === 1 ? closedReasons[0]! : null

  return (
    <section className="mx-auto max-w-5xl px-4 py-6">
      <div className="flex items-center gap-3">
        <Link
          href={backHref}
          aria-label={ui.dashboard.backLabel}
          className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full text-white/70 ring-1 ring-white/15 transition-all hover:bg-white/[0.05] hover:text-white active:scale-[0.99]"
        >
          <ArrowLeft aria-hidden className="h-5 w-5" />
        </Link>
        <div className="min-w-0">
          <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-red-300">{ui.stubs.pending.eyebrow}</p>
          <h1 className="truncate text-xl font-black tracking-tight text-white">{o.title}</h1>
        </div>
      </div>

      <div className="mt-5 grid items-start gap-4 xl:grid-cols-5">
        <div className="min-w-0 xl:col-span-2 xl:sticky xl:top-24">
          <div
        className={`flex items-center gap-4 rounded-[24px] px-5 py-5 ring-1 ${
          shutHero
            ? 'bg-amber-400/[0.08] ring-amber-300/40'
            : status === 'paid'
              ? 'bg-emerald-500/10 ring-emerald-400/40'
              : status === 'refund-done'
                ? 'bg-teal-400/[0.08] ring-teal-300/40'
                : status === 'cancelled'
                  ? 'bg-white/[0.03] ring-white/10'
                  : 'bg-red/[0.08] ring-red/30'
        }`}
      >
        <span
          className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-full ring-1 ${
            shutHero
              ? 'bg-amber-400/15 ring-amber-300/40'
              : status === 'paid'
                ? 'bg-emerald-400/20 ring-emerald-300/50'
                : status === 'refund-done'
                  ? 'bg-teal-400/20 ring-teal-300/50'
                  : status === 'cancelled'
                    ? 'bg-white/[0.06] ring-white/15'
                    : 'bg-red/20 ring-red/50 shadow-[0_0_24px_rgba(220,38,38,0.5)]'
          }`}
        >
          {shutHero ? (
            <TriangleAlert aria-hidden className="h-5 w-5 text-amber-200" />
          ) : status === 'paid' ? (
            <Check aria-hidden className="h-5 w-5 text-emerald-200" strokeWidth={3} />
          ) : status === 'refund-done' ? (
            <Check aria-hidden className="h-5 w-5 text-teal-100" strokeWidth={3} />
          ) : status === 'cancelled' ? (
            <X aria-hidden className="h-5 w-5 text-white/50" strokeWidth={3} />
          ) : (
            <span aria-hidden className="h-2.5 w-2.5 animate-pulse rounded-full bg-red" />
          )}
        </span>
        <div className="min-w-0">
          <p
            className={`text-2xl font-black tracking-tight ${
              shutHero
                ? 'text-amber-100'
                : status === 'paid'
                  ? 'text-emerald-100'
                  : status === 'refund-done'
                    ? 'text-teal-100'
                    : status === 'cancelled'
                      ? 'text-white/60'
                      : 'text-white'
            }`}
          >
            {shutHero
              ? o.shutLabel
              : status === 'paid'
                ? closedBookings.length > 0
                  ? ui.stubs.pending.settledLabel
                  : o.paidLabel
                : status === 'refund-done'
                  ? o.refundDoneLabel
                  : status === 'cancelled'
                    ? o.cancelledLabel
                    : o.pendingLabel}
          </p>
          <p className="mt-0.5 text-4xl font-black tracking-tight text-white tabular-nums">
            {inr(shutHero ? shutCollected : status === 'pending' ? dueNow : totalCollected)}
          </p>
          {status === 'cancelled' && totalCollected > 0 && (
            <p className="mt-1 text-[11px] font-bold text-white/45 tabular-nums">
              {o.keptLabel} {inr(totalCollected)}
            </p>
          )}
          {cancelNote && (
            <p className="mt-2 rounded-2xl bg-white/[0.03] px-4 py-2.5 text-[13px] font-semibold leading-relaxed text-white/65 ring-1 ring-white/10">
              <span className="font-extrabold text-white/45">{o.cancelReasonLabel}: </span>
              {cancelNote}
            </p>
          )}
        </div>
      </div>

          {payableDue > 0 && status !== 'cancelled' && status !== 'refund-done' && (
            <div className="mt-1">
              {paid === 0 && (
                <p role="alert" className="mb-2.5 rounded-2xl bg-amber-400/10 px-4 py-2.5 text-[13px] font-bold text-amber-200 ring-1 ring-amber-400/40 tabular-nums">
                  {o.payUnpaidPre} <span className="text-[15px] font-black text-white">{unpaidMinutes}</span> {o.payUnpaidPost}
                </p>
              )}
              <PendingPayButton
                orderId={orderId}
                amountPaise={payableDue}
                dev={process.env.NODE_ENV !== 'production' && payment.provider === 'mock'}
                payment={payment}
                checkoutName={ui.app.name}
                player={{ name: session.user.username, phone: session.user.phone }}
                copy={{
                  payNowLabel: ui.dashboard.payNowLabel,
                  payOrderLabel: ui.dashboard.payOrderLabel,
                  payDoneLabel: ui.dashboard.payDoneLabel,
                  payFailedLabel: ui.dashboard.payFailedLabel,
                  retryLabel: ui.dashboard.retryLabel,
                  payPaymentFailedLabel: ui.dashboard.payPaymentFailedLabel,
                }}
              />
              <p className="mt-2 text-center text-[11px] font-semibold leading-snug text-white/40">
                {o.payAllHint}
              </p>
            </div>
          )}
          {shutDue > 0 && status !== 'refund-done' && !shutHero && (
            <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-amber-400/10 px-3 py-1.5 text-[11px] font-extrabold uppercase tracking-[0.12em] text-amber-200 ring-1 ring-amber-400/40">
              <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-amber-300" />
              {o.shutLabel}
            </p>
          )}

          <div className="mt-3 space-y-1.5 rounded-2xl bg-white/[0.03] px-4 py-3.5 text-[13px] font-bold tabular-nums ring-1 ring-white/10">
            <p className="flex items-center justify-between text-white/70">
              <span>{o.slotsTotalLabel}</span>
              <span className="text-white">{inr(total)}</span>
            </p>
            <p className="flex items-center justify-between text-white/70">
              <span>{o.slotsPaidLabel}</span>
              <span className="text-emerald-200">{inr(paid)}</span>
            </p>
            {chargeLines.length > 0 && (
              <div className="border-t border-dashed border-white/10 pt-1.5">
                {chargeLines.map((c) => (
                  <p key={c.id} className="flex items-center justify-between gap-2 text-white/70">
                    <span className="truncate">+ {c.label}</span>
                    <span className="shrink-0 text-white">
                      {inr(c.amountPaise)}{' '}
                      <span
                        className={
                          c.status === 'paid'
                            ? 'text-emerald-200'
                            : chargeOpen(c)
                              ? 'text-amber-200'
                              : 'text-white/40'
                        }
                      >
                        · {c.status === 'paid' ? o.paidLabel : chargeOpen(c) ? o.pendingLabel : o.notChargedLabel}
                      </span>
                    </span>
                  </p>
                ))}
                {paidExtras > 0 && (
                  <p className="flex items-center justify-between border-t border-dashed border-white/10 pt-1.5 text-white/70">
                    <span>{o.extrasPaidLabel}</span>
                    <span className="text-emerald-200">{inr(paidExtras)}</span>
                  </p>
                )}
                {paidExtras > 0 && (
                  <p className="flex items-center justify-between text-white">
                    <span>{o.totalCollectedLabel}</span>
                    <span className="text-base font-black">{inr(totalCollected)}</span>
                  </p>
                )}
              </div>
            )}
            {(balance > 0 || chargesDue > 0) && (
              <p className="flex items-center justify-between border-t border-dashed border-white/10 pt-1.5 text-white">
                <span>{o.balanceLabel}</span>
                <span className="text-base font-black">{inr(dueNow)}</span>
              </p>
            )}
          </div>

          <p className="mt-3 rounded-2xl bg-white/[0.03] px-4 py-2.5 text-[13px] font-bold text-white/70 ring-1 ring-white/10">
            {o.orderLabel}: <span className="break-all font-mono">{orderId}</span>
          </p>

          {timeline.length > 0 && (
            <>
              <h2 className="mt-6 text-lg font-extrabold text-white">{o.paymentsTitle}</h2>
              <ul className="mt-3 space-y-0 rounded-2xl bg-white/[0.02] px-4 ring-1 ring-white/10">
                {timeline.map((p, i) => (
                  <li key={p.id} className="relative flex gap-3 py-3.5">
                    {i < timeline.length - 1 && (
                      <span aria-hidden className="absolute bottom-0 left-[7px] top-9 w-px bg-white/10" />
                    )}
                    <span
                      aria-hidden
                      className={`mt-1 h-[15px] w-[15px] shrink-0 rounded-full ring-4 ${
                        p.status === 'captured'
                          ? 'bg-emerald-400 ring-emerald-400/20'
                          : p.status === 'refunded'
                            ? 'bg-teal-300 ring-teal-300/20'
                            : p.status === 'failed'
                              ? 'bg-red ring-red/20'
                              : 'bg-white/25 ring-white/10'
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-[14px] font-black text-white tabular-nums">{inr(p.amountPaise)}</p>
                      {paymentContext(p) && (
                        <p className="mt-0.5 truncate text-[10px] font-bold text-white/55 tabular-nums">
                          {paymentContext(p)}
                        </p>
                      )}
                      <p className="mt-0.5 truncate text-[11px] font-semibold text-white/45 tabular-nums">
                        {payMethodLabel(p.method, p.status === 'refunded')} · {payStatusLabel(p.status)} ·{' '}
                        {fmtStamp(p.createdAt)}
                      </p>
                      {p.status === 'refunded' && typeof (p as { note?: string }).note === 'string' && (p as { note?: string }).note!.length > 0 && (
                        <p className="mt-1 break-words text-[12px] font-semibold leading-snug text-teal-100/80">
                          {(p as { note?: string }).note}
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}

        </div>

        <div className="min-w-0 xl:col-span-3">
          <h2 className="mb-3 text-lg font-extrabold text-white">{o.slotsHeading}</h2>
          <div className="overflow-hidden rounded-2xl bg-white/[0.03] ring-1 ring-white/10">
          <ul className="divide-y divide-dashed divide-white/10 px-4">
          {receipt.bookings.map(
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
              cancelReason?: string
            }) => {
              const shut = shutByBooking.get(b.id) === true
              const tag =
                b.status === 'cancelled'
                  ? { label: o.cancelledLabel, cls: 'bg-white/[0.05] text-white/50 ring-white/10' }
                  : b.status === 'refund-done'
                    ? { label: o.refundDoneLabel, cls: 'bg-teal-400/10 text-teal-100 ring-teal-300/30' }
                    : shut
                      ? { label: o.shutLabel, cls: 'bg-amber-400/10 text-amber-200 ring-amber-400/40' }
                      : b.status === 'pending'
                        ? { label: o.pendingLabel, cls: 'bg-red/10 text-red-200 ring-red/30' }
                        : { label: o.paidLabel, cls: 'bg-emerald-400/10 text-emerald-200 ring-emerald-400/30' }
              return (
                <li key={b.id} className="flex items-start justify-between gap-2 py-3.5 sm:gap-3">
                  <span className="min-w-0">
                    <span className="block text-[14px] font-extrabold leading-snug text-white tabular-nums sm:text-[15px]">
                      {fmtDay(b.date)} · {fmtRange(b.slotStart, b.slotEnd)}
                    </span>
                    <span className="mt-0.5 block truncate text-[12px] font-semibold text-white/50">
                      {sportName.get(b.sportSlug) ?? b.sportSlug} · {courtName.get(b.courtId) ?? ''}
                    </span>
                    <span className="mt-1.5 flex flex-wrap items-center gap-2">
                      <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-[0.1em] ring-1 ${tag.cls}`}>
                        {tag.label}
                      </span>
                      {b.status === 'cancelled' && b.paidPaise > 0 && (
                        <span className="text-[10px] font-bold text-white/35 tabular-nums">
                          {o.keptLabel} {inr(b.paidPaise)}
                        </span>
                      )}
                      {b.status === 'pending' && !shut && (
                        <span className="text-[10px] font-bold text-white/35 tabular-nums">
                          {b.paidPaise > 0 ? `${o.paidLabel} ${inr(b.paidPaise)} · ` : ''}
                          {o.balanceLabel} {inr(Math.max(0, b.amountPaise - b.paidPaise))}
                        </span>
                      )}
                    </span>
                    {b.cancelReason && (b.status === 'cancelled' || b.status === 'refund-done') && (
                      <span className="mt-1 block text-[11px] font-semibold leading-snug text-white/45">
                        {o.cancelReasonLabel}: {b.cancelReason}
                      </span>
                    )}
                  </span>
                  <span className="flex shrink-0 flex-col items-end">
                    <span className="text-[14px] font-black text-white tabular-nums">{inr(b.amountPaise)}</span>
                    {shut && b.paidPaise > 0 && (
                      <span className="text-[9px] font-bold uppercase tracking-[0.08em] text-amber-200/70 tabular-nums">
                        {o.slotsPaidLabel} {inr(b.paidPaise)}
                      </span>
                    )}
                  </span>
                </li>
              )
            },
          )}
        </ul>
          </div>
        </div>
      </div>
    </section>
  )
}
