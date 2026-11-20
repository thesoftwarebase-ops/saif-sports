'use client'

/*
 * Player booking screen: back header, date strip, then per-court
 * timelines in 3-hour rows with grid/list views and tap-to-pick.
 * Only free blocks pick; held/booked/past/closed sit dead with
 * their state. Picks gather in a sticky bar with the running total.
 * Every word arrives via props — nothing hardcoded.
 */

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { ArrowLeft, LayoutGrid, List } from 'lucide-react'
import { authedFetch } from '@/components/lib/authed-fetch'

export interface BookingDay {
  date: string
  closed: boolean
  note: string | null
}

export interface BookingScreenCopy {
  backLabel: string
  pickDateLabel: string
  pickSlotLabel: string
  gridLabel: string
  listLabel: string
  twilightLabel: string
  morningLabel: string
  noonLabel: string
  eveningLabel: string
  heldLabel: string
  bookedLabel: string
  pickedLabel: string
  clearLabel: string
  loadFailedLabel: string
  retryLabel: string
  loadingLabel: string
  closedLabel: string
}

interface AvailSlot {
  start: string
  end: string
  pricePaise: number
  peak: boolean
  status: 'free' | 'held' | 'booked' | 'past' | 'closed'
  note: string | null
}

interface AvailCourt {
  id: string
  name: string
  slotLengthMinutes: number
  slots: AvailSlot[]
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

function toMin(t: string) {
  const [h, m] = t.split(':').map(Number)
  return h! * 60 + m!
}

function to12h(t: string) {
  const [h, m] = t.split(':').map(Number)
  const ap = h! >= 12 ? 'PM' : 'AM'
  const hh = h! % 12 === 0 ? 12 : h! % 12
  return `${hh} ${ap}`
}

function nowLabel() {
  const n = new Date()
  return to12h(`${String(n.getHours()).padStart(2, '0')}:${String(n.getMinutes()).padStart(2, '0')}`)
}

function isToday(iso: string) {
  const n = new Date()
  const t = `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`
  return iso === t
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
  const [view, setView] = useState<'grid' | 'list'>('grid')
  const [courts, setCourts] = useState<AvailCourt[] | null>(null)
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const [picked, setPicked] = useState<string[]>([])
  const [part, setPart] = useState<'twilight' | 'morning' | 'noon' | 'evening' | null>(null)

  const PARTS = [
    { id: 'twilight', from: 0, to: 6 },
    { id: 'morning', from: 6, to: 12 },
    { id: 'noon', from: 12, to: 17 },
    { id: 'evening', from: 17, to: 24 },
  ] as const

  const partLabel: Record<string, string> = {
    twilight: copy.twilightLabel,
    morning: copy.morningLabel,
    noon: copy.noonLabel,
    evening: copy.eveningLabel,
  }

  const partOf = (startMin: number) =>
    PARTS.find((p) => startMin >= p.from * 60 && startMin < p.to * 60)?.id ?? 'evening'

  const presentParts = (() => {
    const seen: string[] = []
    for (const c of courts ?? []) {
      for (const s of c.slots) {
        const p = partOf(toMin(s.start))
        if (!seen.includes(p)) seen.push(p)
      }
    }
    return PARTS.map((p) => p.id).filter((id) => seen.includes(id as string))
  })()

  const activePart = (() => {
    if (part && presentParts.includes(part)) return part
    const n = new Date().getHours() * 60 + new Date().getMinutes()
    const nowP = partOf(n)
    return presentParts.includes(nowP) ? nowP : (presentParts[0] ?? 'evening')
  })()

  useEffect(() => {
    if (!date) return
    let live = true
    const run = async () => {
      setFailed(false)
      setLoading(true)
      try {
        const res = await authedFetch(
          `/api/availability?sport=${encodeURIComponent(sport.slug)}&date=${date}`,
          { session: true },
        )
        if (!live) return
        if (!res.ok) {
          setFailed(true)
          setCourts(null)
          setLoading(false)
          return
        }
        const data = await res.json()
        setCourts(data.courts ?? [])
        setLoading(false)
      } catch {
        if (!live) return
        setFailed(true)
        setCourts(null)
        setLoading(false)
      }
    }
    run()
    return () => {
      live = false
    }
  }, [sport.slug, date, reloadKey])

  const inr = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN')}`

  const timeCell = (courtId: string, s: AvailSlot) => {
    const key = `${courtId}|${s.start}`
    const on = picked.includes(key)
    const seg = 'flex min-h-[58px] w-full flex-col items-center justify-center gap-0.5 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-red'
    if (s.status === 'free') {
      return (
        <button
          key={s.start}
          suppressHydrationWarning
          type="button"
          onClick={() => togglePick(courtId, s.start)}
          aria-pressed={on}
          aria-label={`${s.start} ${inr(s.pricePaise)}`}
          className={`${seg} ${on ? 'bg-blue-600 text-white' : 'text-white hover:bg-blue-600/15 active:scale-[0.98]'}`}
        >
          <span className="text-[12px] font-black">{s.start}</span>
          <span className={`text-[11px] font-bold ${on ? 'text-white/85' : 'text-white/55'}`}>{inr(s.pricePaise)}</span>
        </button>
      )
    }
    const words =
      s.status === 'held' ? copy.heldLabel : s.status === 'booked' ? copy.bookedLabel : s.status === 'closed' ? copy.closedLabel : ''
    return (
      <div
        key={s.start}
        aria-disabled="true"
        title={s.note ?? words}
        className={`${seg} ${
          s.status === 'past'
            ? 'text-white/30'
            : s.status === 'held'
              ? 'bg-amber-400/10 text-amber-200/70'
              : s.status === 'closed'
                ? 'bg-slate-500/10 text-slate-300/70'
                : 'bg-white/[0.07] text-white/40'
        }`}
        style={
          s.status === 'past'
            ? { backgroundImage: 'repeating-linear-gradient(135deg, transparent, transparent 5px, rgba(255,255,255,0.07) 5px, rgba(255,255,255,0.07) 7px)' }
            : undefined
        }
      >
        <span className="text-[12px] font-black">{s.start}</span>
        <span className="text-[10px] font-bold uppercase tracking-widest">{words}</span>
      </div>
    )
  }

  const togglePick = (courtId: string, start: string) => {
    const key = `${courtId}|${start}`
    setPicked((p) => (p.includes(key) ? p.filter((k) => k !== key) : [...p, key]))
  }

  const pickedSlots = (courts ?? []).flatMap((c) =>
    c.slots.filter((s) => picked.includes(`${c.id}|${s.start}`)).map((s) => ({ ...s, courtId: c.id })),
  )
  const total = pickedSlots.reduce((n, s) => n + s.pricePaise, 0)

  // 3-hour rows from the court's own blocks.
  const rowsOf = (slots: AvailSlot[]): Array<{ label: string; slots: AvailSlot[] }> => {
    const rows: AvailSlot[][] = []
    if (slots.length === 0) return []
    let rowStart = Math.floor(toMin(slots[0]!.start) / 180) * 180
    let row: AvailSlot[] = []
    for (const s of slots) {
      if (toMin(s.start) >= rowStart + 180) {
        rows.push(row)
        row = []
        rowStart = Math.floor(toMin(s.start) / 180) * 180
      }
      row.push(s)
    }
    if (row.length > 0) rows.push(row)
    return rows.map((r) => ({ label: `${to12h(r[0]!.start)} – ${to12h(r[r.length - 1]!.end)}`, slots: r }))
  }

  const todayMin = new Date().getHours() * 60 + new Date().getMinutes()

  const cellFor = (courtId: string, s: AvailSlot, wide: boolean) => {
    const key = `${courtId}|${s.start}`
    const on = picked.includes(key)
    const base = `relative flex min-h-[68px] ${wide ? 'w-full flex-row items-center justify-between px-4' : 'w-[96px] shrink-0 snap-start flex-col items-center justify-center px-2'} rounded-2xl text-center ring-1 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red`
    if (s.status === 'free') {
      return (
        <button
          key={s.start}
          suppressHydrationWarning
          type="button"
          onClick={() => togglePick(courtId, s.start)}
          aria-pressed={on}
          aria-label={`${s.start} ${inr(s.pricePaise)}`}
          className={`${base} ${
            on
              ? 'bg-blue-600 text-white ring-blue-300 shadow-[0_0_18px_rgba(37,99,235,0.55)]'
              : 'bg-white/[0.04] text-white ring-blue-400/50 hover:bg-blue-600/15 active:scale-[0.96]'
          }`}
        >
          <span className="text-[14px] font-black tracking-tight">{s.start}</span>
          <span className={`text-[12px] font-bold ${on ? 'text-white/85' : 'text-white/60'}`}>{inr(s.pricePaise)}</span>
        </button>
      )
    }
    const words =
      s.status === 'held'
        ? copy.heldLabel
        : s.status === 'booked'
          ? copy.bookedLabel
          : s.status === 'closed'
            ? copy.closedLabel
            : ''
    return (
      <div
        key={s.start}
        aria-disabled="true"
        title={s.note ?? undefined}
        className={`${base} ${
          s.status === 'past'
            ? 'text-white/30 ring-white/10'
            : 'bg-white/[0.02] text-white/40 ring-white/10'
        }`}
        style={
          s.status === 'past'
            ? { backgroundImage: 'repeating-linear-gradient(45deg, transparent, transparent 6px, rgba(255,255,255,0.06) 6px, rgba(255,255,255,0.06) 8px)' }
            : undefined
        }
      >
        <span className="text-[14px] font-black tracking-tight">{s.start}</span>
        <span className="text-[10px] font-bold uppercase tracking-widest">{words}</span>
      </div>
    )
  }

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
      <div className="no-scrollbar mt-3 flex gap-2.5 overflow-x-auto px-0.5 py-1" role="listbox" aria-label={copy.pickDateLabel}>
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
              onClick={() => {
                setDate(d.date)
                setPicked([])
                setPart(null)
              }}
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

      <div className="mt-6 flex items-center justify-between gap-3">
        <h2 className="text-lg font-extrabold text-white">{copy.pickSlotLabel}</h2>
        <div className="flex rounded-full bg-white/[0.04] p-1 ring-1 ring-white/10" role="group" aria-label={copy.pickSlotLabel}>
          {(
            [
              { v: 'grid', label: copy.gridLabel, Icon: LayoutGrid },
              { v: 'list', label: copy.listLabel, Icon: List },
            ] as const
          ).map(({ v, label, Icon }) => (
            <button
              key={v}
              suppressHydrationWarning
              type="button"
              onClick={() => setView(v)}
              aria-pressed={view === v}
              className={`flex min-h-[44px] items-center gap-1.5 rounded-full px-4 text-[13px] font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red ${
                view === v ? 'bg-red text-white' : 'text-white/60 hover:text-white'
              }`}
            >
              <Icon aria-hidden className="h-4 w-4" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {loading && courts === null && !failed && (
        <p className="mt-4 rounded-2xl bg-white/[0.03] px-4 py-3 text-sm font-bold text-white/60 ring-1 ring-white/10">
          {copy.loadingLabel}
        </p>
      )}
      {failed && (
        <p role="alert" className="mt-4 rounded-2xl bg-red/10 px-4 py-3 text-sm font-bold text-red-200 ring-1 ring-red/40">
          {copy.loadFailedLabel}{' '}
          <button suppressHydrationWarning type="button" onClick={() => setReloadKey((k) => k + 1)} className="underline underline-offset-2">
            {copy.retryLabel}
          </button>
        </p>
      )}

      <div className="no-scrollbar mt-4 flex gap-2 overflow-x-auto px-0.5 py-1" role="tablist" aria-label={copy.pickSlotLabel}>
        {presentParts.map((id) => {
          const on = id === activePart
          return (
            <button
              key={id}
              suppressHydrationWarning
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => setPart(id)}
              className={`flex min-h-[44px] shrink-0 items-center rounded-full px-5 text-[14px] font-extrabold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-[0.98] ${
                on ? 'bg-white/[0.1] text-white ring-1 ring-white/25' : 'text-white/45 hover:text-white'
              }`}
            >
              {partLabel[id] ?? id}
            </button>
          )
        })}
      </div>

      {!failed &&
        courts !== null &&
        courts.map((court) => (
          <section key={court.id} aria-label={court.name} className="mt-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2 px-0.5">
              <h3 className="text-xl font-black tracking-tight text-white">{court.name}</h3>
              <p className="text-xs font-bold text-white/45">{court.slotLengthMinutes} min</p>
            </div>
            <div className="mt-2.5 space-y-5">
              {rowsOf(court.slots)
                .filter((row) => partOf(toMin(row.slots[0]!.start)) === activePart)
                .map((row) => {
                const showNow =
                  isToday(date) &&
                  row.slots.length > 0 &&
                  todayMin >= toMin(row.slots[0]!.start) &&
                  todayMin < toMin(row.slots[row.slots.length - 1]!.end)
                const pct = showNow
                  ? Math.min(
                      100,
                      Math.max(
                        0,
                        ((todayMin - toMin(row.slots[0]!.start)) /
                          (toMin(row.slots[row.slots.length - 1]!.end) - toMin(row.slots[0]!.start))) *
                          100,
                      ),
                    )
                  : 0
                return (
                  <div key={row.label}>
                    <div className="mb-1.5 flex items-end justify-between gap-2 px-1">
                      <div className="flex min-w-0 flex-1">
                        {row.slots.map((s) => (
                          <p key={s.start} className="min-w-0 flex-1 text-[12px] font-bold text-white/60">
                            {to12h(s.start).replace(' ', '')}
                          </p>
                        ))}
                        <p className="shrink-0 text-[12px] font-bold text-white/60">
                          {to12h(row.slots[row.slots.length - 1]!.end).replace(' ', '')}
                        </p>
                      </div>
                      {showNow && (
                        <p className="ml-2 shrink-0 rounded-full bg-red px-2.5 py-0.5 text-[11px] font-black text-white">
                          {nowLabel()}
                        </p>
                      )}
                    </div>
                    <div className="relative">
                      {showNow && (
                        <span
                          aria-hidden
                          className="pointer-events-none absolute -top-1 bottom-0 z-10 w-[2px] rounded-full bg-red shadow-[0_0_10px_rgba(220,38,38,0.9)]"
                          style={{ left: `calc(${pct}% - 1px)` }}
                        />
                      )}
                      {view === 'grid' ? (
                        <div className="flex divide-x divide-blue-400/60 overflow-hidden rounded-full ring-1 ring-blue-400/60">
                          {row.slots.map((s) => timeCell(court.id, s))}
                        </div>
                      ) : (
                        <ul className="space-y-1.5">
                          {row.slots.map((s) => (
                            <li key={s.start}>{cellFor(court.id, s, true)}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </section>
        ))}

      {picked.length > 0 && (
        <div className="fixed inset-x-4 bottom-24 z-40 md:bottom-6">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 rounded-2xl bg-[#0a1735]/95 px-4 py-3 ring-1 ring-red/40 backdrop-blur">
            <p className="text-[14px] font-extrabold text-white">
              {picked.length} {copy.pickedLabel} · {inr(total)}
            </p>
            <button
              suppressHydrationWarning
              type="button"
              onClick={() => setPicked([])}
              className="flex min-h-[44px] items-center rounded-full px-4 text-[13px] font-bold text-white/70 ring-1 ring-white/15 transition-all hover:bg-white/[0.05] hover:text-white"
            >
              {copy.clearLabel}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
