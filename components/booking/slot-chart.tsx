'use client'

/*
 * Player slot chart (one court): 24 hourly columns, 12 AM–11 PM.
 * Bar height is the price tier (base 58, special 72, peak 92);
 * tap a bar to pick its block. Closed/held/booked/past blocks sit
 * dead in their own looks. Selection bubble spans the picked
 * columns. Grotesk type, midnight-panel chrome.
 */

interface ChartSlot {
  start: string
  end: string
  pricePaise: number
  peak: boolean
  special: boolean
  status: 'free' | 'held' | 'booked' | 'past' | 'closed'
  note: string | null
}

function toMin(t: string) {
  const [h, m] = t.split(':').map(Number)
  return h! * 60 + m!
}

function hourLabel(h: number) {
  if (h === 0 || h === 12) return '12'
  return String(h % 12)
}

const TIER = { base: 58, special: 72, peak: 92 }

export function SlotChart({
  courtId,
  slots,
  picked,
  onToggle,
  inr,
  closedLabel,
  heldLabel,
  bookedLabel,
}: {
  courtId: string
  slots: ChartSlot[]
  picked: string[]
  onToggle: (courtId: string, start: string) => void
  inr: (paise: number) => string
  closedLabel: string
  heldLabel: string
  bookedLabel: string
}) {
  const byHour: ChartSlot[][] = Array.from({ length: 24 }, () => [])
  for (const s of slots) {
    const h = Math.floor(toMin(s.start) / 60)
    if (h >= 0 && h < 24) byHour[h]!.push(s)
  }

  const pickedHere = slots.filter((s) => picked.includes(`${courtId}|${s.start}`))
  const pickedHours = pickedHere.map((s) => Math.floor(toMin(s.start) / 60))
  const span =
    pickedHours.length > 0
      ? { from: Math.min(...pickedHours) + 1, to: Math.max(...pickedHours) + 1 }
      : null
  const pickedTotal = pickedHere.reduce((n, s) => n + s.pricePaise, 0)
  const pickedRange =
    pickedHere.length > 0
      ? `${pickedHere.map((s) => s.start).sort()[0]}–${pickedHere.map((s) => s.end).sort().pop()}`
      : ''

  const barFor = (s: ChartSlot) => {
    const h = s.peak ? TIER.peak : s.special ? TIER.special : TIER.base
    const key = `${courtId}|${s.start}`
    const on = picked.includes(key)
    const label = `${s.start} ${inr(s.pricePaise)}`
    const shape = 'w-full rounded-[8px_8px_3px_3px]'
    if (s.status === 'free') {
      return (
        <button
          key={s.start}
          suppressHydrationWarning
          type="button"
          onClick={() => onToggle(courtId, s.start)}
          aria-pressed={on}
          aria-label={label}
          style={{ height: h }}
          className={`${shape} self-end transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-[0.97] ${
            on
              ? 'bg-[linear-gradient(180deg,#FF6A6E,#B3151B)] shadow-[0_0_22px_rgba(255,70,76,0.75)]'
              : 'bg-[linear-gradient(180deg,#6BA0FF,#1F3FA6)] shadow-[0_0_14px_rgba(79,139,255,0.35)] hover:brightness-125'
          }`}
        />
      )
    }
    const dead =
      s.status === 'booked'
        ? 'bg-[repeating-linear-gradient(135deg,#2A3160_0_3px,#10173A_3px_6px)]'
        : s.status === 'held'
          ? 'bg-[repeating-linear-gradient(135deg,#4A3A1F_0_3px,#1A1430_3px_6px)]'
          : 'bg-[#18214A]'
    const word = s.status === 'booked' ? bookedLabel : s.status === 'held' ? heldLabel : s.status === 'closed' ? closedLabel : ''
    return (
      <div
        key={s.start}
        aria-disabled="true"
        aria-label={`${s.start} ${word}`}
        title={s.note ?? word}
        style={{ height: h }}
        className={`${shape} self-end ${dead}`}
      />
    )
  }

  return (
    <div
      data-rail
      className="no-scrollbar overflow-x-auto [font-family:var(--font-grotesk)]"
      style={{
        padding: '22px 24px 20px',
        borderRadius: 24,
        border: '1px solid #2B4FA8',
        background: 'linear-gradient(180deg, rgba(23,38,96,.55), rgba(8,14,40,.85))',
        boxShadow: '0 0 60px rgba(47,95,208,.18), inset 0 1px 0 rgba(255,255,255,.08)',
      }}
    >
      <div
        className="grid min-w-[880px]"
        style={{ gridTemplateColumns: 'repeat(24, minmax(0, 1fr))', gap: 4 }}
      >
        {byHour.map((_, h) => (
          <div key={h} style={{ height: 34 }} />
        ))}
        {span && (
          <div
            className="flex items-center justify-center self-start overflow-hidden whitespace-nowrap rounded-full bg-white px-3 text-[#0A1330]"
            style={{ gridColumn: `${span.from} / ${span.to + 1}`, gridRow: 1, height: 30, fontSize: 12, fontWeight: 700 }}
          >
            {pickedRange} · {inr(pickedTotal)}
          </div>
        )}
        {byHour.map((hourSlots, h) => (
          <div key={h} className="flex items-end" style={{ height: 116 }}>
            {hourSlots.length === 0 ? (
              <div className="w-full" style={{ height: 116 }} />
            ) : (
              <div className="flex w-full items-end gap-[3px]" style={{ height: 116 }}>
                {hourSlots.map((s) => (
                  <div key={s.start} className="flex min-w-0 flex-1 items-end" style={{ height: 116 }}>
                    {barFor(s)}
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
        <div className="col-span-24 mt-[6px] flex" style={{ borderTop: '1px solid #2B4FA8' }} aria-hidden>
          {byHour.map((_, h) => (
            <p key={h} className="min-w-0 flex-1 pt-1 text-center text-[11px] font-medium text-white/55">
              {hourLabel(h)}
            </p>
          ))}
        </div>
        <p className="mt-[8px] text-center text-[11px] font-semibold uppercase tracking-[0.3em] text-white/40" style={{ gridColumn: '1 / 13' }} aria-hidden>
          AM
        </p>
        <p className="mt-[8px] text-center text-[11px] font-semibold uppercase tracking-[0.3em] text-white/40" style={{ gridColumn: '13 / 25' }} aria-hidden>
          PM
        </p>
      </div>
    </div>
  )
}
