'use client'

/*
 * Money calendar: one month grid for picking the tally day. Each date
 * with business wears a status dot — emerald tallied, amber refunds
 * still to hand over, red does-not-tally. Same Mon-first language as
 * the bookings calendar, 44px targets throughout.
 */

export interface MoneyDayDot {
  gap: number
  refundsOwed: number
  refundsOwedCount: number
  status: 'matched' | 'owed' | 'gap' | null
}

function monthDays(year: number, monthIdx: number) {
  const first = new Date(year, monthIdx, 1)
  const lead = (first.getDay() + 6) % 7
  const count = new Date(year, monthIdx + 1, 0).getDate()
  const cells: Array<{ day: number; iso: string } | null> = []
  for (let i = 0; i < lead; i++) cells.push(null)
  for (let d = 1; d <= count; d++) {
    cells.push({ day: d, iso: `${year}-${String(monthIdx + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}` })
  }
  return cells
}

export function MoneyCalendar({
  year,
  monthIdx,
  days,
  selected,
  todayIso,
  onPick,
  onMonth,
  copy,
}: {
  year: number
  monthIdx: number
  days: Record<string, MoneyDayDot>
  selected: string
  todayIso: string
  onPick: (iso: string) => void
  onMonth: (year: number, monthIdx: number) => void
  copy: { prevMonthLabel: string; nextMonthLabel: string; todayLabel: string; calendarLabel: string }
}) {
  const title = new Date(year, monthIdx, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
  const cells = monthDays(year, monthIdx)
  const go = (delta: number) => {
    const t = new Date(year, monthIdx + delta, 1)
    onMonth(t.getFullYear(), t.getMonth())
  }
  return (
    <div className="rounded-2xl bg-white/[0.02] p-4 ring-1 ring-white/10">
      <div className="flex items-center justify-between gap-2">
        <button
          suppressHydrationWarning
          type="button"
          onClick={() => go(-1)}
          aria-label={copy.prevMonthLabel}
          className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-white/65 ring-1 ring-white/10 transition-all hover:bg-white/[0.05] hover:text-white active:scale-[0.97]"
        >
          <span aria-hidden className="text-lg font-black leading-none">‹</span>
        </button>
        <p className="text-[15px] font-extrabold text-white tabular-nums">{title}</p>
        <button
          suppressHydrationWarning
          type="button"
          onClick={() => go(1)}
          aria-label={copy.nextMonthLabel}
          className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-white/65 ring-1 ring-white/10 transition-all hover:bg-white/[0.05] hover:text-white active:scale-[0.97]"
        >
          <span aria-hidden className="text-lg font-black leading-none">›</span>
        </button>
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1" role="grid" aria-label={copy.calendarLabel}>
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((w, i) => (
          <p key={`${w}-${i}`} className="py-1 text-center text-[10px] font-extrabold uppercase tracking-[0.14em] text-white/35">
            {w}
          </p>
        ))}
        {cells.map((c, i) =>
          c === null ? (
            <span key={`x-${i}`} aria-hidden />
          ) : (
            <button
              suppressHydrationWarning
              key={c.iso}
              type="button"
              onClick={() => onPick(c.iso)}
              aria-label={c.iso}
              aria-current={c.iso === selected ? 'date' : undefined}
              className={`flex min-h-[44px] min-w-[44px] flex-col items-center justify-center gap-0.5 rounded-full text-[13px] font-extrabold tabular-nums transition-all active:scale-[0.95] ${
                c.iso === selected
                  ? 'bg-red text-white shadow-[0_6px_20px_rgba(220,38,38,0.4)]'
                  : c.iso === todayIso
                    ? 'text-white ring-1 ring-red/60'
                    : 'text-white/60 ring-1 ring-white/[0.07] hover:bg-white/[0.04] hover:text-white'
              }`}
            >
              {c.day}
              <span aria-hidden className="flex h-1.5 items-center gap-1">
                {days[c.iso]?.status === 'matched' && <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />}
                {days[c.iso]?.status === 'owed' && <span className="h-1.5 w-1.5 rounded-full bg-amber-300" />}
                {days[c.iso]?.status === 'gap' && <span className="h-1.5 w-1.5 rounded-full bg-red" />}
              </span>
            </button>
          ),
        )}
      </div>
      <button
        suppressHydrationWarning
        type="button"
        onClick={() => {
          const t = new Date()
          onMonth(t.getFullYear(), t.getMonth())
          onPick(`${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`)
        }}
        className="mt-2 flex min-h-[44px] w-full items-center justify-center rounded-full text-[12px] font-extrabold text-white/60 ring-1 ring-white/10 transition-all hover:bg-white/[0.05] hover:text-white active:scale-[0.99]"
      >
        {copy.todayLabel}
      </button>
    </div>
  )
}
