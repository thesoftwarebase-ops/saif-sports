'use client'

/*
 * Shut days: whole-venue whole-day rows (date + note) with add and
 * two-tap reopen. Every sport shows them; prices underneath never
 * change. Every word arrives via props — nothing hardcoded.
 */

import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Plus, X } from 'lucide-react'
import { authedFetch } from '@/components/lib/authed-fetch'
import { toast } from '@/components/ui/toaster'

export interface ShutDaysCopy {
  heading: string
  body: string
  dateLabel: string
  dateHint: string
  noteLabel: string
  notePlaceholder: string
  noteHint: string
  addLabel: string
  reopenLabel: string
  confirmTitle: string
  confirmBody: string
  confirmLabel: string
  cancelLabel: string
  savedTitle: string
  removedTitle: string
  errNoteLabel: string
  failedLabel: string
  emptyLabel: string
}

interface DayRow {
  id: string | null
  date: string
  note: string
}

const label = 'mb-1.5 block text-[13px] font-extrabold uppercase tracking-[0.14em] text-white/55'
const field =
  'min-h-[44px] w-full rounded-2xl bg-white/[0.04] px-4 text-[15px] font-semibold text-white ring-1 ring-white/10 transition-all focus:bg-white/[0.06] focus:outline-none focus:ring-2 focus:ring-red aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-red'
const btn =
  'flex min-h-[44px] items-center justify-center gap-1.5 rounded-full px-4 text-[13px] font-bold ring-1 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-[0.99] disabled:opacity-60'

function todayLocal() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function ShutDays({ copy }: { copy: ShutDaysCopy }) {
  const [rows, setRows] = useState<DayRow[]>([])
  const [failed, setFailed] = useState(false)
  const [date, setDate] = useState(todayLocal)
  const [note, setNote] = useState('')
  const [noteBad, setNoteBad] = useState(false)
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const load = async () => {
    try {
      const res = await authedFetch('/api/super-admin/closures', { session: true })
      if (!res.ok) {
        setFailed(true)
        return
      }
      const data = await res.json()
      const all = Array.isArray(data.closures) ? data.closures : []
      setRows(
        all
          .filter(
            (c: { sport: string | null; court: string | null; start: string | null }) =>
              c.sport === null && c.court === null && c.start === null,
          )
          .sort((a: { date: string }, b: { date: string }) => (a.date < b.date ? -1 : 1)),
      )
    } catch {
      setFailed(true)
    }
  }

  useEffect(() => {
    let live = true
    const run = async () => {
      try {
        const res = await authedFetch('/api/super-admin/closures', { session: true })
        if (!live) return
        if (!res.ok) {
          setFailed(true)
          return
        }
        const data = await res.json()
        const all = Array.isArray(data.closures) ? data.closures : []
        setRows(
          all
            .filter(
              (c: { sport: string | null; court: string | null; start: string | null }) =>
                c.sport === null && c.court === null && c.start === null,
            )
            .sort((a: { date: string }, b: { date: string }) => (a.date < b.date ? -1 : 1)),
        )
      } catch {
        if (!live) return
        setFailed(true)
      }
    }
    run()
    return () => {
      live = false
    }
  }, [])

  const onAdd = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    if (note.trim().length < 1 || note.trim().length > 300) {
      setNoteBad(true)
      return
    }
    setBusy(true)
    setNoteBad(false)
    setFailed(false)
    try {
      const res = await authedFetch('/api/super-admin/closures', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date, note: note.trim(), sport: null, court: null, start: null, end: null }),
        session: true,
      })
      if (!res.ok) {
        setFailed(true)
        return
      }
      toast.show({ title: copy.savedTitle, body: '', tone: 'success' })
      setNote('')
      await load()
    } finally {
      setBusy(false)
    }
  }

  const onReopen = async (id: string | null) => {
    if (!id || busy) return
    setBusy(true)
    try {
      const res = await authedFetch('/api/super-admin/closures', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
        session: true,
      })
      if (!res.ok) {
        setFailed(true)
        setConfirmId(null)
        return
      }
      toast.show({ title: copy.removedTitle, body: '', tone: 'success' })
      setConfirmId(null)
      await load()
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-label={copy.heading} className="mt-6 rounded-[24px] bg-white/[0.03] p-5 ring-1 ring-white/10 md:p-6">
      <h2 className="text-xl font-extrabold tracking-tight text-white">{copy.heading}</h2>
      <p className="mt-1 text-[13px] leading-relaxed text-white/55">{copy.body}</p>

      {failed && (
        <p role="alert" className="mt-3 rounded-2xl bg-red/10 px-4 py-3 text-sm font-bold text-red-200 ring-1 ring-red/40">
          {copy.failedLabel}
        </p>
      )}

      <ul className="mt-4 space-y-2">
        {rows.map((r) =>
          confirmId === r.id ? (
            <li key={r.id ?? r.date} className="rounded-2xl bg-red/10 p-3.5 ring-1 ring-red/40">
              <p className="text-[13px] font-extrabold text-red-100">
                {copy.confirmTitle} · {r.date}
              </p>
              <p className="mt-0.5 text-xs font-semibold text-red-200/80">{copy.confirmBody}</p>
              <div className="mt-2 flex gap-2">
                <button
                  suppressHydrationWarning
                  type="button"
                  onClick={() => onReopen(r.id)}
                  disabled={busy}
                  className={`${btn} bg-red px-5 text-white hover:scale-[1.02]`}
                >
                  {copy.confirmLabel}
                </button>
                <button
                  suppressHydrationWarning
                  type="button"
                  onClick={() => setConfirmId(null)}
                  disabled={busy}
                  className={`${btn} text-white/70 ring-white/15 hover:bg-white/[0.05]`}
                >
                  <X aria-hidden className="h-4 w-4" />
                  {copy.cancelLabel}
                </button>
              </div>
            </li>
          ) : (
            <li
              key={r.id ?? r.date}
              className="flex items-center gap-3 rounded-2xl bg-slate-500/[0.07] px-4 py-3 ring-1 ring-slate-400/25"
            >
              <p className="text-[14px] font-black tracking-tight text-white">{r.date}</p>
              <p className="min-w-0 flex-1 truncate text-[13px] font-semibold text-slate-300">{r.note}</p>
              <button
                suppressHydrationWarning
                type="button"
                onClick={() => setConfirmId(r.id)}
                disabled={busy}
                aria-label={`${copy.reopenLabel} ${r.date}`}
                className={`${btn} shrink-0 text-white/70 ring-white/15 hover:bg-white/[0.05] hover:text-white`}
              >
                {copy.reopenLabel}
              </button>
            </li>
          ),
        )}
      </ul>
      {rows.length === 0 && !failed && (
        <p className="mt-3 rounded-2xl bg-white/[0.03] px-4 py-3 text-sm font-bold text-white/60 ring-1 ring-white/10">
          {copy.emptyLabel}
        </p>
      )}

      <form onSubmit={onAdd} noValidate className="mt-4 grid gap-3 sm:grid-cols-[160px_1fr_auto] sm:items-end">
        <div>
          <label className={label} htmlFor="shut-day-date">
            {copy.dateLabel}
          </label>
          <input
            suppressHydrationWarning
            id="shut-day-date"
            type="date"
            value={date}
            min={todayLocal()}
            onChange={(e) => setDate(e.target.value)}
            className={field}
          />
        </div>
        <div>
          <label className={label} htmlFor="shut-day-note">
            {copy.noteLabel}
          </label>
          <input
            suppressHydrationWarning
            id="shut-day-note"
            value={note}
            onChange={(e) => {
              setNote(e.target.value)
              setNoteBad(false)
            }}
            aria-invalid={noteBad}
            placeholder={copy.notePlaceholder}
            className={field}
          />
        </div>
        <button
          suppressHydrationWarning
          type="submit"
          disabled={busy}
          className={`${btn} bg-gradient-to-b from-red to-[#a31212] px-5 text-white shadow-[0_8px_24px_rgba(220,38,38,0.45)] hover:scale-[1.02] sm:w-auto`}
        >
          <Plus aria-hidden className="h-4 w-4" />
          {copy.addLabel}
        </button>
      </form>
      {noteBad && (
        <p role="alert" className="mt-2 text-[13px] font-bold text-red-200">
          {copy.errNoteLabel}
        </p>
      )}
      <p className="mt-1.5 text-xs text-white/45">{copy.noteHint}</p>
    </section>
  )
}
