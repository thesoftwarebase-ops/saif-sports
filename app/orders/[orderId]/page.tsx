import Link from 'next/link'
import { cookies } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { ArrowLeft, Check, X } from 'lucide-react'
import { PendingPayButton } from '@/components/pending/pending-pay-button'
import { getClosures, getCourts, getOrderReceipt, getSports, getUi } from '@/data/site'
import { closureForBlock } from '@/lib/closures'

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

function fmtStamp(iso: string) {
  const dt = new Date(iso)
  if (Number.isNaN(dt.getTime())) return iso
  return `${dt.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}, ${dt
    .toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true })
    .toUpperCase()}`
}

export default async function OrderPage({ params }: { params: Promise<{ orderId: string }> }) {
  const jar = await cookies()
  const { sessionUser, refreshBoost, refreshCookieName } = await import('@/lib/auth.js')
  const session =
    (await sessionUser(jar.get('saif_access')?.value)) ?? (await refreshBoost(jar.get(refreshCookieName())?.value))
  if (!session) redirect('/login')
  if (session.role !== 'player') redirect('/super-admin')

  const { orderId } = await params
  const { getSettings } = await import('@/data/site')
  const [ui, sports, receipt, settings] = await Promise.all([getUi(), getSports(), getOrderReceipt(orderId), getSettings()])
  const unpaidMinutes = settings.unpaidExpiryMinutes ?? 30
  if (!receipt || receipt.bookings.length === 0) notFound()
  if (receipt.bookings.some((b: { userPhone: string }) => b.userPhone !== session.user.phone)) notFound()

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
  const { getPaymentsByBooking } = await import('@/data/site')
  const paysByBooking = await Promise.all(receipt.bookings.map((b: { id: string }) => getPaymentsByBooking(b.id)))
  const { getExtraChargesByBooking } = await import('@/data/site')
  const chargesByBooking = await Promise.all(
    receipt.bookings.map((b: { id: string }) => getExtraChargesByBooking(b.id)),
  )
  const { getRefundsByBooking } = await import('@/data/site')
  const refundsByBooking = await Promise.all(receipt.bookings.map((b: { id: string }) => getRefundsByBooking(b.id)))
  const firstCapturedByBooking = new Map()
  paysByBooking.forEach((pays, i) => {
    const bid = (receipt.bookings[i] as { id: string }).id
    const first = (pays as Array<{ status: string; method: string; createdAt: string }>).filter((x) => x.status === 'captured').sort((x, y) => (x.createdAt < y.createdAt ? -1 : 1))[0]
    if (first) firstCapturedByBooking.set(bid, first.method)
  })
  const refundLines = refundsByBooking.flatMap((list, i) =>
    (list as Array<{ id: string; bookingId: string; amountPaise: number; method: string; note: string; createdAt: string; recordedBy: string }>).map((r) => {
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
      }
    }),
  )
  const chargeLines = chargesByBooking.flatMap((list, i) =>
    (list as Array<{ id: string; label: string; amountPaise: number; status: string }>).map((c) => ({
      ...c,
      bookingId: (receipt.bookings[i] as { id: string }).id,
    })),
  )
  const timeline = [
    ...paysByBooking.flatMap((pays, i) =>
      (pays as Array<{ id: string; amountPaise: number; status: string; method: string; createdAt: string }>).map(
        (p) => ({ ...p, bookingId: (receipt.bookings[i] as { id: string }).id }),
      ),
    ),
    ...refundLines,
  ].sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1))

  const inr = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN')}`
  const o = ui.order
  const closures = (await getClosures()) as Array<{ date: string; sport: string | null; court: string | null; start: string | null; end: string | null; note: string }>
  const shutByBooking = new Map<string, boolean>(
    (receipt.bookings as Array<{ id: string; sportSlug: string; courtId: string; date: string; slotStart: string; status: string }>).map((b) => [
      b.id,
      b.status !== 'refund-done' &&
        closureForBlock(
          closures.filter((c) => c.date === b.date),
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
  const balance = (receipt.bookings as Array<{ id: string; amountPaise: number; paidPaise: number }>)
    .filter((b) => liveIds.has(b.id))
    .reduce((n, b) => n + (b.amountPaise - b.paidPaise), 0)
  const chargesDue = chargeLines
    .filter((c) => c.status === 'pending' && liveIds.has((c as { bookingId?: string }).bookingId ?? ''))
    .reduce((n, c) => n + c.amountPaise, 0)
  const dueNow = balance + chargesDue
  // Shut bookings take no more money — the order button below only ever
  // collects the open ones. When every paise due sits on shut bookings
  // there is no button at all, just the tag.
  const shutIds = new Set(
    (receipt.bookings as Array<{ id: string }>).filter((b) => shutByBooking.get(b.id) === true).map((b) => b.id),
  )
  const payableDue =
    (receipt.bookings as Array<{ id: string; amountPaise: number; paidPaise: number }>)
      .filter((b) => liveIds.has(b.id) && !shutIds.has(b.id))
      .reduce((n, b) => n + (b.amountPaise - b.paidPaise), 0) +
    chargeLines
      .filter(
        (c) =>
          c.status === 'pending' &&
          liveIds.has((c as { bookingId?: string }).bookingId ?? '') &&
          !shutIds.has((c as { bookingId?: string }).bookingId ?? ''),
      )
      .reduce((n, c) => n + c.amountPaise, 0)
  const { orderStatus } = await import('@/lib/orders.js')
  const status = orderStatus(
    receipt.bookings as Array<{ status: string; amountPaise: number; paidPaise: number }>,
  )
  const cancelNote = (receipt.bookings as Array<{ cancelReason?: string }>)
    .map((b) => b.cancelReason)
    .find((r) => typeof r === 'string' && r.length > 0) ?? null

  return (
    <section className="mx-auto max-w-5xl px-4 py-6">
      <div className="flex items-center gap-3">
        <Link
          href="/dashboard"
          aria-label={ui.dashboard.backLabel}
          className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full text-white/70 ring-1 ring-white/15 transition-all hover:bg-white/[0.05] hover:text-white active:scale-[0.99]"
        >
          <ArrowLeft aria-hidden className="h-5 w-5" />
        </Link>
        <div className="min-w-0">
          <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-red-300">{o.title}</p>
          <h1 className="truncate text-xl font-black tracking-tight text-white">{o.title}</h1>
        </div>
      </div>

      <div className="mt-5 grid items-start gap-4 md:grid-cols-5">
        <div className="md:col-span-2 md:sticky md:top-24">
          <div
        className={`flex items-center gap-4 rounded-[24px] px-5 py-5 ring-1 ${
          status === 'paid'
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
            status === 'paid'
              ? 'bg-emerald-400/20 ring-emerald-300/50'
              : status === 'refund-done'
                ? 'bg-teal-400/20 ring-teal-300/50'
                : status === 'cancelled'
                  ? 'bg-white/[0.06] ring-white/15'
                  : 'bg-red/20 ring-red/50 shadow-[0_0_24px_rgba(220,38,38,0.5)]'
          }`}
        >
          {status === 'paid' ? (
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
              status === 'paid' ? 'text-emerald-100' : status === 'refund-done' ? 'text-teal-100' : status === 'cancelled' ? 'text-white/60' : 'text-white'
            }`}
          >
            {status === 'paid' ? o.paidLabel : status === 'refund-done' ? o.refundDoneLabel : status === 'cancelled' ? o.cancelledLabel : o.pendingLabel}
          </p>
          <p className="mt-0.5 text-4xl font-black tracking-tight text-white tabular-nums">
            {inr(status === 'pending' ? dueNow : total)}
          </p>
          {cancelNote && (
            <p className="mt-2 rounded-2xl bg-white/[0.03] px-4 py-2.5 text-[13px] font-semibold leading-relaxed text-white/65 ring-1 ring-white/10">
              <span className="font-extrabold text-white/45">{o.cancelReasonLabel}: </span>
              {cancelNote}
            </p>
          )}
        </div>
      </div>

          <div className="mt-3 space-y-1.5 rounded-2xl bg-white/[0.03] px-4 py-3.5 text-[13px] font-bold tabular-nums ring-1 ring-white/10">
            <p className="flex items-center justify-between text-white/70">
              <span>{o.totalLabel}</span>
              <span className="text-white">{inr(total)}</span>
            </p>
            <p className="flex items-center justify-between text-white/70">
              <span>{o.paidRowLabel}</span>
              <span className="text-emerald-200">{inr(paid)}</span>
            </p>
            {chargeLines.length > 0 && (
              <div className="border-t border-dashed border-white/10 pt-1.5">
                {chargeLines.map((c) => (
                  <p key={c.id} className="flex items-center justify-between gap-2 text-white/70">
                    <span className="truncate">+ {c.label}</span>
                    <span className="shrink-0 text-white">
                      {inr(c.amountPaise)}{' '}
                      <span className={c.status === 'paid' ? 'text-emerald-200' : 'text-amber-200'}>· {c.status}</span>
                    </span>
                  </p>
                ))}
              </div>
            )}
            {balance > 0 && (
              <p className="flex items-center justify-between text-white">
                <span>{o.balanceLabel}</span>
                <span className="text-base font-black">{inr(balance)}</span>
              </p>
            )}
            {chargesDue > 0 && (
              <p className="flex items-center justify-between border-t border-dashed border-white/10 pt-1.5 text-white">
                <span>{o.totalBalanceLabel}</span>
                <span className="text-base font-black">{inr(dueNow)}</span>
              </p>
            )}
          </div>

          <p className="mt-3 rounded-2xl bg-white/[0.03] px-4 py-2.5 text-[13px] font-bold text-white/70 ring-1 ring-white/10">
            {o.orderLabel}: <span className="font-mono">{orderId}</span>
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
                      <p className="mt-0.5 truncate text-[11px] font-semibold capitalize text-white/45 tabular-nums">
                        {p.method} · {p.status === 'refunded' ? o.refundLabel : p.status} · {fmtStamp(p.createdAt)}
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

          {payableDue > 0 && status !== 'cancelled' && status !== 'refund-done' && (
            <div className="mt-4">
              {paid === 0 && (
                <p role="alert" className="mb-2.5 rounded-2xl bg-amber-400/10 px-4 py-2.5 text-[13px] font-bold text-amber-200 ring-1 ring-amber-400/40 tabular-nums">
                  {o.payUnpaidPre} <span className="text-[15px] font-black text-white">{unpaidMinutes}</span> {o.payUnpaidPost}
                </p>
              )}
              <PendingPayButton
                orderId={orderId}
                amountPaise={payableDue}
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
            </div>
          )}
          {payableDue <= 0 && dueNow > 0 && status !== 'refund-done' && (
            <p className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-amber-400/10 px-3 py-1.5 text-[11px] font-extrabold uppercase tracking-[0.12em] text-amber-200 ring-1 ring-amber-400/40">
              <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-amber-300" />
              {o.shutLabel}
            </p>
          )}
        </div>

        <div className="overflow-hidden rounded-2xl bg-white/[0.03] ring-1 ring-white/10 md:col-span-3">
          <ul className="divide-y divide-dashed divide-white/10 px-4">
          {receipt.bookings.map(
            (b: {
              id: string
              sportSlug: string
              courtId: string
              date: string
              slotStart: string
              slotEnd: string
              amountPaise: number
            }) => (
              <li key={b.id} className="flex items-center justify-between gap-3 py-3.5">
                <span className="min-w-0">
                  <span className="block truncate text-[15px] font-extrabold text-white tabular-nums">
                    {fmtDay(b.date)} · {fmtRange(b.slotStart, b.slotEnd)}
                  </span>
                  <span className="mt-0.5 block truncate text-[12px] font-semibold text-white/50">
                    {sportName.get(b.sportSlug) ?? b.sportSlug} · {courtName.get(b.courtId) ?? ''}
                  </span>
                  {shutByBooking.get(b.id) === true && (
                    <span className="mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-amber-400/10 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.12em] text-amber-200 ring-1 ring-amber-400/40">
                      <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-amber-300" />
                      {o.shutLabel}
                    </span>
                  )}
                </span>
                <span className="shrink-0 text-[14px] font-black text-white tabular-nums">{inr(b.amountPaise)}</span>
              </li>
            ),
          )}
        </ul>
        </div>
      </div>
    </section>
  )
}
