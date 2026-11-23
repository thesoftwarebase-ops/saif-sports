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
import { RefundBox } from '@/components/super-admin/refund-box'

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
  refundDoneLabel: string
  refundRecordLabel: string
  refundAmountLabel: string
  refundAmountHint: string
  refundModeLabel: string
  refundCashLabel: string
  refundGPayLabel: string
  refundNoteLabel: string
  refundNotePlaceholder: string
  refundSaveLabel: string
  refundEditLabel: string
  refundSavedTitle: string
  refundErrLabel: string
  refundErrAmountLabel: string
  refundsTitleLabel: string
  refundsEmptyLabel: string
  refundsLoadingLabel: string
  refundsPrevLabel: string
  refundsNextLabel: string
  refundsPaidRowLabel: string
  withBookingsTitle: string
  withBookingsLine: string
  withBookingsYes: string
  reopenStampedTitle: string
  reopenStampedLine: string
  reopenStampedYes: string
  skippedLabel: string
  refundedTitle: string
  reopenedTitle: string
  dayElapsedLabel: string
  dayInvalidLabel: string
  dayNothingLabel: string
  dayBusyLabel: string
  dayRetryLabel: string
}

interface DayRow {
  id: string | null
  date: string
  note: string
  dayCancel?: string | null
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
  const [expanded, setExpanded] = useState<string | null>(null)
  const [addConfirm, setAddConfirm] = useState<number | null>(null)
  const [revertStamped, setRevertStamped] = useState<number | null>(null)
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

  const reasonMessage = (code: string | null) =>
    code === 'elapsed'
      ? copy.dayElapsedLabel
      : code === 'invalid'
        ? copy.dayInvalidLabel
        : code === 'slow-down'
          ? copy.dayBusyLabel
          : code
            ? copy.dayRetryLabel
            : copy.failedLabel

  const [reason, setReason] = useState<string | null>(null)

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
    setReason(null)
    setAddConfirm(null)
    try {
      // A shut day with live bookings refunds them — the confirm names
      // the count first so the tap stays deliberate.
      const probe = await authedFetch(`/api/super-admin/bookings/day-cancel?date=${date}`, { session: true })
      if (probe.ok) {
        const data = await probe.json().catch(() => null)
        if (typeof data?.live === 'number' && data.live > 0) {
          setAddConfirm(data.live)
          return
        }
      }
      const res = await authedFetch('/api/super-admin/closures', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date, note: note.trim(), sport: null, court: null, start: null, end: null }),
        session: true,
      })
      if (!res.ok) {
        const data = await res.json().catch(() => null)
        setReason(reasonMessage(typeof data?.code === 'string' ? data.code : null))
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

  const onAddRefunds = async () => {
    if (busy) return
    setBusy(true)
    setFailed(false)
    setReason(null)
    try {
      const res = await authedFetch('/api/super-admin/bookings/day-cancel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date, note: note.trim() }),
        session: true,
      })
      if (!res.ok) {
        const data = await res.json().catch(() => null)
        setReason(reasonMessage(typeof data?.code === 'string' ? data.code : null))
        setFailed(true)
        setAddConfirm(null)
        return
      }
      toast.show({ title: copy.refundedTitle, body: '', tone: 'success' })
      setNote('')
      setAddConfirm(null)
      await load()
    } finally {
      setBusy(false)
    }
  }

  const onReopenTap = async (row: DayRow) => {
    if (!row.id || busy) return
    if (!row.dayCancel) {
      setConfirmId(row.id)
      setRevertStamped(null)
      return
    }
    setBusy(true)
    setFailed(false)
    setReason(null)
    try {
      // A stamped shutdown carries refunds — reopening offers them back.
      const probe = await authedFetch(`/api/super-admin/bookings/day-cancel?date=${row.date}`, { session: true })
      const data = probe.ok ? await probe.json().catch(() => null) : null
      setConfirmId(row.id)
      setRevertStamped(typeof data?.stamped === 'number' ? data.stamped : 0)
    } finally {
      setBusy(false)
    }
  }

  const onReopenRefunds = async (id: string | null) => {
    if (!id || busy) return
    setBusy(true)
    try {
      const row = rows.find((r) => r.id === id)
      const res = await authedFetch('/api/super-admin/bookings/day-revert', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date: row?.date ?? date }),
        session: true,
      })
      if (!res.ok) {
        const data = await res.json().catch(() => null)
        const code = typeof data?.code === 'string' ? data.code : null
        setReason(code === 'invalid' ? copy.dayNothingLabel : reasonMessage(code))
        setFailed(true)
        setConfirmId(null)
        setRevertStamped(null)
        return
      }
      const data = await res.json().catch(() => null)
      toast.show({
        title: copy.reopenedTitle,
        body: Array.isArray(data?.skipped) && data.skipped.length > 0 ? copy.skippedLabel : '',
        tone: 'success',
      })
      setConfirmId(null)
      setRevertStamped(null)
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
          {reason ?? copy.failedLabel}
        </p>
      )}

      <ul className="mt-4 space-y-2">
        {rows.map((r) =>
          confirmId === r.id ? (
            <li key={r.id ?? r.date} className={`rounded-2xl p-3.5 ring-1 ${revertStamped !== null ? 'bg-teal-400/[0.07] ring-teal-300/40' : 'bg-red/10 ring-red/40'}`}>
              {revertStamped !== null ? (
                <>
                  <p className="text-[13px] font-extrabold text-teal-100">
                    {copy.reopenStampedTitle} · {r.date}
                  </p>
                  <p className="mt-0.5 text-xs font-semibold text-teal-100/80 tabular-nums">
                    <span className="text-sm font-black text-teal-100">{revertStamped}</span> {copy.reopenStampedLine}
                  </p>
                </>
              ) : (
                <>
                  <p className="text-[13px] font-extrabold text-red-100">
                    {copy.confirmTitle} · {r.date}
                  </p>
                  <p className="mt-0.5 text-xs font-semibold text-red-200/80">{copy.confirmBody}</p>
                </>
              )}
              <div className="mt-2 flex gap-2">
                <button
                  suppressHydrationWarning
                  type="button"
                  onClick={() => (revertStamped !== null ? onReopenRefunds(r.id) : onReopen(r.id))}
                  disabled={busy}
                  className={`${btn} px-5 text-white hover:scale-[1.02] ${revertStamped !== null ? 'bg-teal-500 text-[#06281f]' : 'bg-red'}`}
                >
                  {revertStamped !== null ? copy.reopenStampedYes : copy.confirmLabel}
                </button>
                <button
                  suppressHydrationWarning
                  type="button"
                  onClick={() => {
                    setConfirmId(null)
                    setRevertStamped(null)
                  }}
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
              className="rounded-2xl bg-slate-500/[0.07] px-4 py-3 ring-1 ring-slate-400/25"
            >
              <div className="flex items-center gap-3">
              <p className="text-[14px] font-black tracking-tight text-white">{r.date}</p>
              <p className="min-w-0 flex-1 truncate text-[13px] font-semibold text-slate-300">{r.note}</p>
              {r.dayCancel && (
                <button
                  suppressHydrationWarning
                  type="button"
                  onClick={() => setExpanded(expanded === (r.id ?? r.date) ? null : (r.id ?? r.date))}
                  aria-expanded={expanded === (r.id ?? r.date)}
                  className="shrink-0 rounded-full bg-teal-400/10 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-teal-100 ring-1 ring-teal-300/40 transition-all hover:bg-teal-400/20"
                >
                  {copy.refundsTitleLabel}
                </button>
              )}
              <button
                suppressHydrationWarning
                type="button"
                onClick={() => onReopenTap(r)}
                disabled={busy}
                aria-label={`${copy.reopenLabel} ${r.date}`}
                className={`${btn} shrink-0 text-white/70 ring-white/15 hover:bg-white/[0.05] hover:text-white`}
              >
                {copy.reopenLabel}
              </button>
              </div>
              {r.dayCancel && expanded === (r.id ?? r.date) && (
                <RefundBox
                  date={r.date}
                  sport={null}
                  court={null}
                  start={null}
                  end={null}
                  copy={{
                    recordLabel: copy.refundRecordLabel,
                    amountLabel: copy.refundAmountLabel,
                    amountHint: copy.refundAmountHint,
                    modeLabel: copy.refundModeLabel,
                    cashLabel: copy.refundCashLabel,
                    gpayLabel: copy.refundGPayLabel,
                    noteLabel: copy.refundNoteLabel,
                    notePlaceholder: copy.refundNotePlaceholder,
                    saveLabel: copy.refundSaveLabel,
                    editLabel: copy.refundEditLabel,
                    savedTitle: copy.refundSavedTitle,
                    errLabel: copy.refundErrLabel,
                    errAmountLabel: copy.refundErrAmountLabel,
                    paidRowLabel: copy.refundsPaidRowLabel,
                    titleLabel: copy.refundsTitleLabel,
                    emptyLabel: copy.refundsEmptyLabel,
                    loadingLabel: copy.refundsLoadingLabel,
                    prevLabel: copy.refundsPrevLabel,
                    nextLabel: copy.refundsNextLabel,
                  }}
                />
              )}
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
      {addConfirm !== null && (
        <div className="mt-3 rounded-2xl bg-red/[0.07] px-4 py-3.5 ring-1 ring-red/40" role="alertdialog" aria-label={copy.withBookingsTitle}>
          <p className="text-[13px] font-extrabold text-red-100">
            {copy.withBookingsTitle} · {date}
          </p>
          <p className="mt-0.5 text-[13px] font-bold text-red-100/80 tabular-nums">
            <span className="text-base font-black text-white">{addConfirm}</span> {copy.withBookingsLine}
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              suppressHydrationWarning
              type="button"
              onClick={() => setAddConfirm(null)}
              disabled={busy}
              className="flex min-h-[52px] items-center justify-center rounded-2xl bg-white/[0.06] px-4 text-[14px] font-extrabold text-white ring-1 ring-white/15 transition-all hover:bg-white/[0.1] active:scale-[0.99]"
            >
              {copy.cancelLabel}
            </button>
            <button
              suppressHydrationWarning
              type="button"
              onClick={onAddRefunds}
              disabled={busy}
              aria-disabled={busy}
              className="flex min-h-[52px] items-center justify-center rounded-2xl bg-red px-4 text-[14px] font-black text-white transition-all hover:brightness-110 active:scale-[0.99] disabled:opacity-60"
            >
              {copy.withBookingsYes}
            </button>
          </div>
        </div>
      )}
      <p className="mt-1.5 text-xs text-white/45">{copy.noteHint}</p>
    </section>
  )
}
