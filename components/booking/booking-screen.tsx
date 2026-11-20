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
  const wd = dt.toLocaleDateString('en-GB', { weekday: 'short' })
  const md = dt.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
  return { wd, md }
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
      <div className="mt-2 flex gap-2 overflow-x-auto pb-2" role="listbox" aria-label={copy.pickDateLabel}>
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
              className="flex min-h-[64px] min-w-[68px] shrink-0 flex-col items-center justify-center rounded-2xl bg-white/[0.02] px-3 ring-1 ring-white/10 opacity-50"
              style={{ backgroundImage: 'repeating-linear-gradient(45deg, transparent, transparent 6px, rgba(255,255,255,0.05) 6px, rgba(255,255,255,0.05) 8px)' }}
            >
              <span className="text-[11px] font-extrabold uppercase tracking-wide text-white/40">{f.wd}</span>
              <span className="text-[13px] font-bold text-white/40">{f.md}</span>
              <span className="text-[10px] font-extrabold uppercase tracking-wide text-white/35">{copy.closedLabel}</span>
            </div>
          ) : (
            <button
              key={d.date}
              suppressHydrationWarning
              type="button"
              role="option"
              aria-selected={selected}
              onClick={() => setDate(d.date)}
              className={`flex min-h-[64px] min-w-[68px] shrink-0 flex-col items-center justify-center rounded-2xl px-3 ring-1 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-[0.98] ${
                selected
                  ? 'bg-gradient-to-b from-red to-[#a31212] text-white shadow-[0_8px_24px_rgba(220,38,38,0.45)] ring-red/40'
                  : 'bg-white/[0.04] text-white ring-white/10 hover:bg-white/[0.08]'
              }`}
            >
              <span className={`text-[11px] font-extrabold uppercase tracking-wide ${selected ? 'text-white/80' : 'text-white/50'}`}>{f.wd}</span>
              <span className="text-[15px] font-black">{f.md}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
