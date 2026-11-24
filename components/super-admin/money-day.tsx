'use client'

/*
 * One day's money, tallied: money in (online/cash/GPay, on open vs
 * settled bookings), money out (refunds handed over), what the bookings
 * say should be paid, what players still owe, refunds still to hand
 * over, failed payments — and the difference band that names a gap or
 * confirms the day tallies. Every figure carries its count.
 */

export interface MoneyTally {
  inOnline: number
  inCash: number
  inGpay: number
  inTotal: number
  inOpen: number
  inSettled: number
  outTotal: number
  outCash: number
  outGpay: number
  outCount: number
  expected: number
  owed: number
  refundsOwed: number
  refundsOwedCount: number
  failedCount: number
  failedTotal: number
  gap: number
  bookings: number
}

export interface MoneyDayCopy {
  inTitle: string
  onlineLabel: string
  cashLabel: string
  gpayLabel: string
  openTabLabel: string
  settledLabel: string
  outTitle: string
  refundsLabel: string
  expectedTitle: string
  owedTitle: string
  refundsOwedTitle: string
  failedTitle: string
  gapTitle: string
  matchedLabel: string
  gapLabel: string
  emptyLabel: string
  futureLabel: string
  countLabel: string
}

function Row({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <p className="flex items-baseline justify-between gap-3 py-1.5">
      <span className="min-w-0 text-[13px] font-bold text-white/65">
        {label}
        {sub && <span className="ml-1.5 text-[11px] font-semibold text-white/35 tabular-nums">{sub}</span>}
      </span>
      <span className="shrink-0 text-[14px] font-black text-white tabular-nums">{value}</span>
    </p>
  )
}

export function MoneyDay({
  date,
  tally,
  isFuture,
  copy,
}: {
  date: string
  tally: MoneyTally
  isFuture: boolean
  copy: MoneyDayCopy
}) {
  const inr = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN')}`
  const matched = tally.gap === 0
  const empty = tally.bookings === 0 && tally.inTotal === 0 && tally.outTotal === 0
  return (
    <div className="overflow-hidden rounded-2xl bg-white/[0.02] ring-1 ring-white/10">
      <div
        className={`flex items-center justify-between gap-3 px-4 py-3.5 ring-1 ${
          matched ? 'bg-emerald-500/10 ring-emerald-400/40' : 'bg-red/[0.08] ring-red/30'
        }`}
      >
        <div className="min-w-0">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-white/45 tabular-nums">{date}</p>
          <p className={`mt-0.5 text-[13px] font-extrabold leading-snug ${matched ? 'text-emerald-100' : 'text-red-100'}`}>
            {matched ? copy.matchedLabel : copy.gapLabel}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-white/40">{copy.gapTitle}</p>
          <p className={`text-2xl font-black tracking-tight tabular-nums ${matched ? 'text-emerald-100' : 'text-white'}`}>
            {inr(tally.gap)}
          </p>
        </div>
      </div>

      <div className="px-4 py-2">
        {empty ? (
          <p className="py-3 text-center text-[13px] font-bold text-white/50">{isFuture ? copy.futureLabel : copy.emptyLabel}</p>
        ) : (
          <>
            <p className="pt-2 text-[11px] font-extrabold uppercase tracking-[0.16em] text-white/40">{copy.inTitle}</p>
            <div className="divide-y divide-dashed divide-white/10">
              <Row label={copy.onlineLabel} value={inr(tally.inOnline)} />
              <Row label={copy.cashLabel} value={inr(tally.inCash)} />
              <Row label={copy.gpayLabel} value={inr(tally.inGpay)} />
              <Row label={copy.openTabLabel} value={inr(tally.inOpen)} />
              <Row label={copy.settledLabel} value={inr(tally.inSettled)} />
            </div>

            <p className="pt-3 text-[11px] font-extrabold uppercase tracking-[0.16em] text-white/40">{copy.outTitle}</p>
            <div className="divide-y divide-dashed divide-white/10">
              <Row
                label={copy.refundsLabel}
                value={inr(tally.outTotal)}
                sub={tally.outCount > 0 ? `${tally.outCount} · ${inr(tally.outCash)} + ${inr(tally.outGpay)}` : undefined}
              />
            </div>

            <div className="mt-2 rounded-2xl bg-white/[0.03] px-3 py-1 ring-1 ring-white/10">
              <Row label={copy.expectedTitle} value={inr(tally.expected)} sub={`${tally.bookings} ${copy.countLabel}`} />
              <Row label={copy.owedTitle} value={inr(tally.owed)} />
              <Row
                label={copy.refundsOwedTitle}
                value={inr(tally.refundsOwed)}
                sub={tally.refundsOwedCount > 0 ? String(tally.refundsOwedCount) : undefined}
              />
              {tally.failedCount > 0 && (
                <Row label={copy.failedTitle} value={inr(tally.failedTotal)} sub={String(tally.failedCount)} />
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
