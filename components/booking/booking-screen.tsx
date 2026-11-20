'use client'

/*
 * Player booking screen (step 1): back header plus the date strip.
 * Dates run today through the booking window; shut dates sit
 * unpickable with their note. Timelines land on this screen next.
 * Every word arrives via props — nothing hardcoded.
 */

import Link from 'next/link'
import { useState } from 'react'
import { ArrowLeft } from 'lucide-react'

export interface BookingDay {
  date: string
  closed: boolean
  note: string | null
}

export interface BookingScreenCopy {
  backLabel: string
  pickDateLabel: string
  closedLabel: string
}

function fmtDay(iso: string) {
  const [y, m, d] = iso.split('-').map(Number)
  const dt = new Date(y!, m! - 1, d!)
  return {
    wd: dt.toLocaleDateString('en-GB', { weekday: 'short' }),
    day: String(dt.getDate()),
    mon: dt.toLocaleDateString('en-GB', { month: 'short' }),
  }
}

export function BookingScreen({
  sport,
  days,
  copy,
}: {
  sport: { slug: string; name: string }
  days: BookingDay[]
  copy: BookingScreenCopy
}) {
  const firstOpen = days.find((d) => !d.closed) ?? days[0]
  const [date, setDate] = useState(firstOpen?.date ?? '')

  return (
    <div>
      <div className="flex items-center gap-3">
        <Link
          href="/dashboard"
          aria-label={copy.backLabel}
          className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-white/70 ring-1 ring-white/15 transition-all hover:bg-white/[0.05] hover:text-white active:scale-[0.99]"
        >
          <ArrowLeft aria-hidden className="h-5 w-5" />
        </Link>
        <h1 className="truncate text-2xl font-black tracking-tight text-white">{sport.name}</h1>
      </div>

      <p className="mt-5 text-[13px] font-extrabold uppercase tracking-[0.14em] text-white/55">{copy.pickDateLabel}</p>
      <div className="mt-3 flex gap-2.5 overflow-x-auto px-0.5 py-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="listbox" aria-label={copy.pickDateLabel}>
        {days.map((d) => {
          const f = fmtDay(d.date)
          const selected = d.date === date
          return d.closed ? (
            <div
              key={d.date}
              role="option"
              aria-selected="false"
              aria-disabled="true"
              title={d.note ?? copy.closedLabel}
              className="flex min-h-[86px] min-w-[72px] shrink-0 flex-col items-center justify-center rounded-2xl bg-white/[0.02] px-3 ring-1 ring-white/10 opacity-45"
              style={{ backgroundImage: 'repeating-linear-gradient(45deg, transparent, transparent 7px, rgba(255,255,255,0.06) 7px, rgba(255,255,255,0.06) 9px)' }}
            >
              <span className="text-[11px] font-extrabold uppercase tracking-widest text-white/40">{f.wd}</span>
              <span className="text-[26px] font-black leading-none text-white/40">{f.day}</span>
              <span className="text-[11px] font-bold text-white/40">{f.mon}</span>
            </div>
          ) : (
            <button
              key={d.date}
              suppressHydrationWarning
              type="button"
              role="option"
              aria-selected={selected}
              onClick={() => setDate(d.date)}
              className={`flex min-h-[86px] min-w-[72px] shrink-0 flex-col items-center justify-center rounded-2xl px-3 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-[0.97] ${
                selected
                  ? 'bg-red text-white'
                  : 'bg-white/[0.04] text-white ring-1 ring-white/10 hover:bg-white/[0.09] hover:ring-white/20'
              }`}
            >
              <span className={`text-[11px] font-extrabold uppercase tracking-widest ${selected ? 'text-white/80' : 'text-red-300/90'}`}>{f.wd}</span>
              <span className="text-[26px] font-black leading-none">{f.day}</span>
              <span className={`text-[11px] font-bold ${selected ? 'text-white/80' : 'text-white/55'}`}>{f.mon}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
