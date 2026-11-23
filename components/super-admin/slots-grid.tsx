'use client'

/*
 * Slots of one sport for one day: date picker plus one block per court
 * with every time piece and its live price. All numbers come from
 * GET /api/super-admin/slots — nothing is stored here and nothing is
 * hardcoded. On the court page (`editable`) each block opens a price
 * editor (save / clear back) and an Apply-to-all bar clears every
 * special price of the court.
 */

import { useEffect, useState } from 'react'
import { authedFetch } from '@/components/lib/authed-fetch'
import { toast } from '@/components/ui/toaster'
import { RefundBox } from '@/components/super-admin/refund-box'

export interface SlotsGridCopy {
  titleLabel: string
  bodyLabel: string
  dateLabel: string
  dateHint: string
  emptyLabel: string
  closedLabel: string
  failedLabel: string
  peakLabel: string
  specialLabel: string
  priceLabel: string
  priceHint: string
  setLabel: string
  clearLabel: string
  applyAllLabel: string
  applyAllTitle: string
  clearDayLabel: string
  clearAllLabel: string
  confirmDay: string
  confirmAll: string
  applyAllHint: string
  savedTitle: string
  clearedTitle: string
  appliedTitle: string
  errPriceLabel: string
  disabledLabel: string
  elapsedLabel: string
  loadingLabel: string
  cancelLabel: string
  savingLabel: string
  reopenLabel: string
  closeNoteLabel: string
  closeNotePlaceholder: string
  closeNoteHint: string
  closeErrNoteLabel: string
  closeBlockLabel: string
  closeCourtLabel: string
  closeListLabel: string
  closeFullCourtLabel: string
  closeFullSportLabel: string
  closeSportHeading: string
  closeSportBody: string
  closeSportLabel: string
  closeEmptyLabel: string
  closeSavedTitle: string
  closeRemovedTitle: string
  refundDoneLabel: string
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
}

interface SlotBlock {
  start: string
  end: string
  pricePaise: number
  peak: boolean
  override: number | null
  closed: boolean
  closedNote: string | null
  closedId: string | null
}

interface CourtSlots {
  id: string
  name: string
  slotLengthMinutes: number
  slots: SlotBlock[]
}

interface Editing {
  courtId: string
  courtName: string
  start: string
  end: string
  current: number
  hasOverride: boolean
  shutNote: string | null
  shutId: string | null
}

interface ShutRow {
  id: string | null
  sport: string | null
  court: string | null
  start: string | null
  end: string | null
  note: string
  dayCancel?: string | null
}

const label = 'mb-1.5 block text-[13px] font-extrabold uppercase tracking-[0.14em] text-white/55'
const field =
  'min-h-[44px] w-full rounded-2xl bg-white/[0.04] px-4 text-[15px] font-semibold text-white ring-1 ring-white/10 transition-all focus:bg-white/[0.06] focus:outline-none focus:ring-2 focus:ring-red'
const btn =
  'flex min-h-[44px] items-center justify-center gap-1.5 rounded-full px-4 text-[13px] font-bold ring-1 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-[0.99] disabled:opacity-60'

function todayLocal() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function SlotsGrid({
  sportSlug,
  courtId,
  editable,
  sportClosable,
  copy,
}: {
  sportSlug: string
  courtId?: string
  editable?: boolean
  sportClosable?: boolean
  copy: SlotsGridCopy
}) {
  const [date, setDate] = useState(todayLocal)
  const [courts, setCourts] = useState<CourtSlots[] | null>(null)
  const [disabledNote, setDisabledNote] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState<Editing | null>(null)
  const [price, setPrice] = useState('')
  const [priceBad, setPriceBad] = useState(false)
  const [blocked, setBlocked] = useState(false)
  const [elapsedMsg, setElapsedMsg] = useState(false)
  const [busy, setBusy] = useState(false)
  const [confirmClear, setConfirmClear] = useState<'day' | 'all' | null>(null)
  const [shutConfirm, setShutConfirm] = useState<{ kind: 'sport' | 'court' | 'block'; courtId?: string; start?: string; end?: string; live: number; note: string } | null>(null)
  const [reopenRevert, setReopenRevert] = useState<{ id: string; stamped: number } | null>(null)
  const [expandedRefund, setExpandedRefund] = useState<string | null>(null)

  const refundBoxCopy = {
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
  }
  const [shuts, setShuts] = useState<ShutRow[]>([])
  const [shutNote, setShutNote] = useState('')
  const [shutBad, setShutBad] = useState(false)
  const [panelNote, setPanelNote] = useState('')
  const [panelBad, setPanelBad] = useState(false)

  const inr = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN')}`

  // Elapsed blocks are history: past dates, or today's blocks already started.
  const todayStr = todayLocal()
  const nowMin = new Date().getHours() * 60 + new Date().getMinutes()
  const toMin = (t: string) => {
    const [h, m] = t.split(':').map(Number)
    return h! * 60 + m!
  }
  const isElapsed = (s: SlotBlock) => date < todayStr || (date === todayStr && toMin(s.start) < nowMin)

  useEffect(() => {
    let live = true
    const run = async () => {
      setFailed(false)
      setLoading(true)
      const url =
        `/api/super-admin/slots?sport=${encodeURIComponent(sportSlug)}&date=${date}` +
        (courtId ? `&court=${encodeURIComponent(courtId)}` : '')
      try {
        const res = await authedFetch(url, {
          session: true,
        })
        if (!live) return
        if (!res.ok) {
          setFailed(true)
          setCourts(null)
          setLoading(false)
          return
        }
        const data = await res.json()
        setCourts(data.courts ?? [])
        setDisabledNote(typeof data.disabledNote === 'string' ? data.disabledNote : null)
        setLoading(false)
        if (editable || sportClosable) {
          try {
            const shutRes = await authedFetch(`/api/super-admin/closures?date=${date}`, { session: true })
            if (!live) return
            if (shutRes.ok) {
              const shutData = await shutRes.json()
              setShuts(Array.isArray(shutData.closures) ? shutData.closures : [])
            }
          } catch {
            // Shut list is decoration; the grid already priced from it.
          }
        }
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
  }, [sportSlug, date, reloadKey, courtId, editable, sportClosable])

  useEffect(() => {
    const bump = () => {
      setReloadKey((k) => k + 1)
    }
    try {
      window.addEventListener('saif-catalog-changed', bump)
    } catch {
      // Non-browser render: no catalog events.
    }
    return () => {
      try {
        window.removeEventListener('saif-catalog-changed', bump)
      } catch {
        // Already gone.
      }
    }
  }, [])

  const retry = () => {
    setReloadKey((k) => k + 1)
  }

  const openEditor = (court: CourtSlots, s: SlotBlock) => {
    setEditing({ courtId: court.id, courtName: court.name, start: s.start, end: s.end, current: s.pricePaise, hasOverride: s.override !== null, shutNote: s.closedNote, shutId: s.closedId })
    setPrice((s.pricePaise / 100).toString())
    setPriceBad(false)
    setBlocked(false)
    setElapsedMsg(false)
    setShutNote('')
    setShutBad(false)
  }

  const closeEditor = () => {
    if (busy) return
    setEditing(null)
    setPriceBad(false)
    setBlocked(false)
    setElapsedMsg(false)
    setShutNote('')
    setShutBad(false)
  }

  const refresh = () => {
    setReloadKey((k) => k + 1)
  }

  const onShutBlock = async () => {
    if (!editing || busy) return
    if (shutNote.trim().length < 1 || shutNote.trim().length > 300) {
      setShutBad(true)
      return
    }
    setBusy(true)
    setShutBad(false)
    try {
      // A shut block with live bookings refunds them — the confirm
      // names the count first so the tap stays deliberate.
      const counts = await probeCounts(editing.courtId, editing.start, editing.end)
      if (counts && counts.live > 0) {
        setShutConfirm({
          kind: 'block',
          courtId: editing.courtId,
          start: editing.start,
          end: editing.end,
          live: counts.live,
          note: shutNote.trim(),
        })
        return
      }
      const res = await authedFetch('/api/super-admin/closures', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date,
          note: shutNote.trim(),
          sport: sportSlug,
          court: editing.courtId,
          start: editing.start,
          end: editing.end,
        }),
        session: true,
      })
      if (!res.ok) return
      toast.show({ title: copy.closeSavedTitle, body: '', tone: 'success' })
      setEditing(null)
      setShutNote('')
      refresh()
    } finally {
      setBusy(false)
    }
  }

  const onReopenEditor = async () => {
    if (!editing || !editing.shutId || busy) return
    const row = shuts.find((r) => r.id === editing.shutId)
    if (!row) {
      await onReopen(editing.shutId)
      return
    }
    await onReopenTap(row)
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
      if (!res.ok) return
      toast.show({ title: copy.closeRemovedTitle, body: '', tone: 'success' })
      setEditing(null)
      setShutNote('')
      refresh()
    } finally {
      setBusy(false)
    }
  }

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

  const probeCounts = async (courtId?: string, start?: string, end?: string) => {
    let q = `/api/super-admin/bookings/day-cancel?date=${date}&sport=${encodeURIComponent(sportSlug)}`
    if (courtId) q += `&court=${encodeURIComponent(courtId)}`
    if (start && end) q += `&start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`
    const res = await authedFetch(q, { session: true })
    if (!res.ok) return null
    const data = await res.json().catch(() => null)
    if (typeof data?.live !== 'number' || typeof data?.stamped !== 'number') return null
    return data as { live: number; stamped: number }
  }

  const onShutCourt = async (id: string) => {
    if (busy) return
    if (panelNote.trim().length < 1 || panelNote.trim().length > 300) {
      setPanelBad(true)
      return
    }
    setBusy(true)
    setPanelBad(false)
    try {
      // A shut court with live bookings refunds them — the confirm
      // names the count first so the tap stays deliberate.
      const counts = await probeCounts(id)
      if (counts && counts.live > 0) {
        setShutConfirm({ kind: 'court', courtId: id, live: counts.live, note: panelNote.trim() })
        return
      }
      const res = await authedFetch('/api/super-admin/closures', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date, note: panelNote.trim(), sport: sportSlug, court: id, start: null, end: null }),
        session: true,
      })
      if (!res.ok) return
      toast.show({ title: copy.closeSavedTitle, body: '', tone: 'success' })
      setPanelNote('')
      refresh()
    } finally {
      setBusy(false)
    }
  }

  const onShutCourtRefunds = async () => {
    if (!shutConfirm || busy) return
    setBusy(true)
    try {
      const res = await authedFetch('/api/super-admin/bookings/day-cancel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date,
          note: shutConfirm.note,
          sport: sportSlug,
          ...(shutConfirm.courtId ? { court: shutConfirm.courtId } : {}),
          ...(shutConfirm.start && shutConfirm.end ? { start: shutConfirm.start, end: shutConfirm.end } : {}),
        }),
        session: true,
      })
      if (!res.ok) {
        const data = await res.json().catch(() => null)
        toast.show({ title: reasonMessage(typeof data?.code === 'string' ? data.code : null), body: '', tone: 'error' })
        setShutConfirm(null)
        return
      }
      toast.show({ title: copy.refundedTitle, body: '', tone: 'success' })
      if (shutConfirm.kind === 'block') {
        setEditing(null)
        setShutNote('')
      } else {
        setPanelNote('')
      }
      setShutConfirm(null)
      refresh()
    } finally {
      setBusy(false)
    }
  }

  const onShutSport = async () => {
    if (busy) return
    if (panelNote.trim().length < 1 || panelNote.trim().length > 300) {
      setPanelBad(true)
      return
    }
    setBusy(true)
    setPanelBad(false)
    try {
      const counts = await probeCounts()
      if (counts && counts.live > 0) {
        setShutConfirm({ kind: 'sport', live: counts.live, note: panelNote.trim() })
        return
      }
      const res = await authedFetch('/api/super-admin/closures', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date, note: panelNote.trim(), sport: sportSlug, court: null, start: null, end: null }),
        session: true,
      })
      if (!res.ok) return
      toast.show({ title: copy.closeSavedTitle, body: '', tone: 'success' })
      setPanelNote('')
      refresh()
    } finally {
      setBusy(false)
    }
  }

  const onReopenTap = async (row: ShutRow) => {
    if (!row.id || busy) return
    if (!row.dayCancel) {
      await onReopen(row.id)
      return
    }
    setBusy(true)
    try {
      // A stamped shutdown carries refunds — reopening offers them back.
      const counts = await probeCounts(row.court ?? undefined, row.start ?? undefined, row.end ?? undefined)
      setReopenRevert({ id: row.id, stamped: counts?.stamped ?? 0 })
    } finally {
      setBusy(false)
    }
  }

  const onReopenRefunds = async () => {
    if (!reopenRevert || busy) return
    const row = shuts.find((r) => r.id === reopenRevert.id)
    setBusy(true)
    try {
      const res = await authedFetch('/api/super-admin/bookings/day-revert', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date,
          sport: sportSlug,
          ...(row?.court ? { court: row.court } : {}),
          ...(row?.start && row?.end ? { start: row.start, end: row.end } : {}),
        }),
        session: true,
      })
      if (!res.ok) {
        const data = await res.json().catch(() => null)
        const code = typeof data?.code === 'string' ? data.code : null
        toast.show({ title: code === 'invalid' ? copy.dayNothingLabel : reasonMessage(code), body: '', tone: 'error' })
        setReopenRevert(null)
        return
      }
      const data = await res.json().catch(() => null)
      toast.show({
        title: copy.reopenedTitle,
        body: Array.isArray(data?.skipped) && data.skipped.length > 0 ? copy.skippedLabel : '',
        tone: 'success',
      })
      setReopenRevert(null)
      refresh()
    } finally {
      setBusy(false)
    }
  }

  const onSave = async () => {
    if (!editing || busy) return
    const n = Number(price)
    if (!Number.isFinite(n) || n < 0) {
      setPriceBad(true)
      setBlocked(false)
      return
    }
    setBusy(true)
    setPriceBad(false)
    setBlocked(false)
    setElapsedMsg(false)
    try {
      const res = await authedFetch('/api/super-admin/slot-prices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courtId: editing.courtId,
          date,
          slotStart: editing.start,
          pricePaise: Math.round(n * 100),
        }),
        session: true,
      })
      if (!res.ok) {
        const data = await res.json().catch(() => null)
        if (data?.code === 'disabled') setBlocked(true)
        else if (data?.code === 'elapsed') setElapsedMsg(true)
        else setPriceBad(true)
        return
      }
      toast.show({ title: copy.savedTitle, body: '', tone: 'success' })
      setEditing(null)
      refresh()
    } finally {
      setBusy(false)
    }
  }

  const onClear = async () => {
    if (!editing || busy) return
    setBusy(true)
    setPriceBad(false)
    setBlocked(false)
    setElapsedMsg(false)
    try {
      const res = await authedFetch('/api/super-admin/slot-prices', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ courtId: editing.courtId, date, slotStart: editing.start }),
        session: true,
      })
      if (!res.ok) {
        const data = await res.json().catch(() => null)
        if (data?.code === 'disabled') setBlocked(true)
        else if (data?.code === 'elapsed') setElapsedMsg(true)
        else setPriceBad(true)
        return
      }
      toast.show({ title: copy.clearedTitle, body: '', tone: 'success' })
      setEditing(null)
      refresh()
    } finally {
      setBusy(false)
    }
  }

  const onClearScope = async (scope: 'day' | 'all') => {
    if (busy || !courtId) return
    setBusy(true)
    try {
      const res = await authedFetch('/api/super-admin/slot-prices', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(scope === 'all' ? { courtId, date, applyToAll: true } : { courtId, date, scope }),
        session: true,
      })
      if (!res.ok) return
      const data = await res.json().catch(() => null)
      const n = typeof data?.cleared === 'number' ? data.cleared : 0
      toast.show({ title: copy.appliedTitle, body: `${n}`, tone: 'success' })
      setConfirmClear(null)
      refresh()
    } finally {
      setBusy(false)
    }
  }

  const specialCount = courts?.reduce((n, c) => n + c.slots.filter((s) => s.override !== null).length, 0) ?? 0

  return (
    <section aria-label={copy.titleLabel} className="mt-6 rounded-3xl bg-white/[0.02] p-5 ring-1 ring-white/10">
      <h2 className="text-lg font-extrabold text-white">{copy.titleLabel}</h2>
      <p className="mt-1 text-[13px] leading-relaxed text-white/55">{copy.bodyLabel}</p>
      <div className="mt-4 max-w-xs">
        <label className={label} htmlFor="slots-date">
          {copy.dateLabel}
        </label>
        <input
          suppressHydrationWarning
          id="slots-date"
          type="date"
          value={date}
          min={todayStr}
          onChange={(e) => setDate(e.target.value)}
          className={field}
        />
        <p className="mt-1.5 text-xs text-white/45">{copy.dateHint}</p>
        <p className="mt-1 text-xs font-bold text-white/70">
          Current: <span className="text-white">{date}</span>
        </p>
      </div>

      {shutConfirm !== null && (
        <div className="mt-4 rounded-2xl bg-red/[0.07] px-4 py-3.5 ring-1 ring-red/40" role="alertdialog" aria-label={copy.withBookingsTitle}>
          <p className="text-[13px] font-extrabold text-red-100">
            {copy.withBookingsTitle} · {date}
          </p>
          <p className="mt-0.5 text-[13px] font-bold text-red-100/80 tabular-nums">
            <span className="text-base font-black text-white">{shutConfirm.live}</span> {copy.withBookingsLine}
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              suppressHydrationWarning
              type="button"
              onClick={() => setShutConfirm(null)}
              disabled={busy}
              className="flex min-h-[52px] items-center justify-center rounded-2xl bg-white/[0.06] px-4 text-[14px] font-extrabold text-white ring-1 ring-white/15 transition-all hover:bg-white/[0.1] active:scale-[0.99]"
            >
              {copy.cancelLabel}
            </button>
            <button
              suppressHydrationWarning
              type="button"
              onClick={onShutCourtRefunds}
              disabled={busy}
              aria-disabled={busy}
              className="flex min-h-[52px] items-center justify-center rounded-2xl bg-red px-4 text-[14px] font-black text-white transition-all hover:brightness-110 active:scale-[0.99] disabled:opacity-60"
            >
              {copy.withBookingsYes}
            </button>
          </div>
        </div>
      )}

      {reopenRevert !== null && (
        <div className="mt-4 rounded-2xl bg-teal-400/[0.07] px-4 py-3.5 ring-1 ring-teal-300/40" role="alertdialog" aria-label={copy.reopenStampedTitle}>
          <p className="text-[13px] font-extrabold text-teal-100">{copy.reopenStampedTitle}</p>
          <p className="mt-0.5 text-[13px] font-bold text-teal-100/80 tabular-nums">
            <span className="text-base font-black text-teal-100">{reopenRevert.stamped}</span> {copy.reopenStampedLine}
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              suppressHydrationWarning
              type="button"
              onClick={() => setReopenRevert(null)}
              disabled={busy}
              className="flex min-h-[52px] items-center justify-center rounded-2xl bg-white/[0.06] px-4 text-[14px] font-extrabold text-white ring-1 ring-white/15 transition-all hover:bg-white/[0.1] active:scale-[0.99]"
            >
              {copy.cancelLabel}
            </button>
            <button
              suppressHydrationWarning
              type="button"
              onClick={onReopenRefunds}
              disabled={busy}
              aria-disabled={busy}
              className="flex min-h-[52px] items-center justify-center rounded-2xl bg-teal-400 px-4 text-[14px] font-black text-[#06281f] transition-all hover:brightness-110 active:scale-[0.99] disabled:opacity-60"
            >
              {copy.reopenStampedYes}
            </button>
          </div>
        </div>
      )}

      {sportClosable && courts !== null && (
        <div className="mt-4 rounded-2xl bg-slate-500/[0.07] p-4 ring-1 ring-slate-400/25">
          <p className="text-[14px] font-extrabold text-white">{copy.closeSportHeading}</p>
          <p className="mt-1 text-xs leading-relaxed text-white/60">{copy.closeSportBody}</p>
          {shuts.filter((r) => r.sport === sportSlug && r.court === null).length > 0 ? (
            <ul className="mt-2.5 space-y-1.5">
              {shuts
                .filter((r) => r.sport === sportSlug && r.court === null)
                .map((r) => (
                  <li
                    key={r.id ?? `${r.start ?? 'full'}`}
                    className="rounded-xl bg-black/30 px-3 py-2 ring-1 ring-white/10"
                  >
                    <div className="flex items-center gap-2">
                    <p className="min-w-0 flex-1 truncate text-[13px] font-bold text-slate-200">
                      {r.start !== null ? `${r.start}–${r.end}` : copy.closeFullSportLabel} · {r.note}
                    </p>
                    {r.dayCancel && (
                      <button
                        suppressHydrationWarning
                        type="button"
                        onClick={() => setExpandedRefund(expandedRefund === (r.id ?? 'sport') ? null : (r.id ?? 'sport'))}
                        aria-expanded={expandedRefund === (r.id ?? 'sport')}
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
                      className="flex min-h-[44px] shrink-0 items-center rounded-full px-4 text-[13px] font-bold text-white ring-1 ring-white/15 transition-all hover:bg-white/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-[0.99] disabled:opacity-60"
                    >
                      {copy.reopenLabel}
                    </button>
                    </div>
                    {r.dayCancel && expandedRefund === (r.id ?? 'sport') && (
                      <RefundBox
                        date={date}
                        sport={sportSlug}
                        court={null}
                        start={r.start}
                        end={r.end}
                        copy={refundBoxCopy}
                      />
                    )}
                  </li>
                ))}
            </ul>
          ) : (
            <p className="mt-2 text-xs font-semibold text-white/45">{copy.closeEmptyLabel}</p>
          )}
          <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
            <input
              suppressHydrationWarning
              value={panelNote}
              onChange={(e) => {
                setPanelNote(e.target.value)
                setPanelBad(false)
              }}
              aria-invalid={panelBad}
              placeholder={copy.closeNotePlaceholder}
              aria-label={copy.closeNoteLabel}
              className="min-h-[44px] flex-1 rounded-2xl bg-white/[0.04] px-4 text-[14px] font-semibold text-white placeholder:font-normal placeholder:text-white/30 ring-1 ring-white/10 transition-all focus:bg-white/[0.06] focus:outline-none focus:ring-2 focus:ring-red aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-red"
            />
            <button
              suppressHydrationWarning
              type="button"
              onClick={onShutSport}
              disabled={busy}
              className={`${btn} bg-slate-400/15 text-slate-100 ring-slate-300/30 hover:bg-slate-400/25 sm:w-auto`}
            >
              {copy.closeSportLabel}
            </button>
          </div>
          {panelBad && (
            <p role="alert" className="mt-1.5 text-[13px] font-bold text-red-200">
              {copy.closeErrNoteLabel}
            </p>
          )}
        </div>
      )}

      {editable && courts !== null && (
        <div className="mt-4 rounded-2xl bg-violet-400/[0.07] p-4 ring-1 ring-violet-300/30">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[14px] font-extrabold text-white">
              {copy.applyAllTitle} ·{' '}
              <span className="rounded-full bg-violet-400/15 px-2.5 py-0.5 text-[12px] text-violet-100 ring-1 ring-violet-300/40">
                {specialCount} {copy.specialLabel}
              </span>
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                suppressHydrationWarning
                type="button"
                onClick={() => setConfirmClear('day')}
                disabled={busy || specialCount === 0}
                className={`${btn} bg-white/[0.05] text-white ring-white/15 hover:bg-white/[0.09]`}
              >
                {copy.clearDayLabel}
              </button>
              <button
                suppressHydrationWarning
                type="button"
                onClick={() => setConfirmClear('all')}
                disabled={busy || specialCount === 0}
                className={`${btn} bg-gradient-to-b from-red to-[#a31212] px-5 text-white shadow-[0_8px_24px_rgba(220,38,38,0.45)] hover:scale-[1.02]`}
              >
                {copy.clearAllLabel}
              </button>
            </div>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-white/60">{copy.applyAllHint}</p>
          {confirmClear !== null && (
            <div className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl bg-black/30 p-3 ring-1 ring-red/30">
              <span className="text-xs font-bold text-amber-200">{confirmClear === 'day' ? copy.confirmDay : copy.confirmAll}</span>
              <button
                suppressHydrationWarning
                type="button"
                onClick={() => onClearScope(confirmClear)}
                disabled={busy}
                className={`${btn} bg-red px-5 text-white ring-red/40 hover:scale-[1.02]`}
              >
                {busy ? copy.savingLabel : confirmClear === 'day' ? copy.clearDayLabel : copy.clearAllLabel}
              </button>
              <button
                suppressHydrationWarning
                type="button"
                onClick={() => setConfirmClear(null)}
                disabled={busy}
                className={`${btn} text-white/70 ring-white/15 hover:bg-white/[0.05]`}
              >
                {copy.cancelLabel}
              </button>
            </div>
          )}
        </div>
      )}

      {failed && (
        <p role="alert" className="mt-4 rounded-2xl bg-red/10 px-4 py-3 text-sm font-bold text-red-200 ring-1 ring-red/40">
          {copy.failedLabel}{' '}
          <button suppressHydrationWarning type="button" onClick={retry} className="underline underline-offset-2">
            Retry
          </button>
        </p>
      )}

      {!failed && loading && courts === null && (
        <p className="mt-4 rounded-2xl bg-white/[0.03] px-4 py-3 text-sm font-bold text-white/60 ring-1 ring-white/10">
          {copy.loadingLabel}
        </p>
      )}

      {!failed && courts !== null && courts.every((c) => c.slots.length === 0) && (
        <p className="mt-4 rounded-2xl bg-white/[0.03] px-4 py-3 text-sm font-bold text-white/60 ring-1 ring-white/10">
          {disabledNote ? `${copy.closedLabel} ${disabledNote}` : copy.emptyLabel}
        </p>
      )}

      {!failed &&
        courts !== null &&
        courts.map((court) => (
          <div key={court.id} className="mt-5 rounded-2xl bg-white/[0.02] p-4 ring-1 ring-white/10">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-[15px] font-extrabold text-white">{court.name}</h3>
              <p className="text-xs font-bold text-white/50">
                {court.slots.length} × {court.slotLengthMinutes} min
              </p>
            </div>
            {court.slots.length > 0 && court.slots.every((s) => s.closed) && (
              <p className="mt-2 rounded-xl bg-slate-500/10 px-3 py-2 text-[12px] font-bold text-slate-200 ring-1 ring-slate-400/30">
                {copy.closedLabel}
                {court.slots[0]?.closedNote ? ` · ${court.slots[0]?.closedNote}` : ''}
              </p>
            )}
            {editable && (
              <div className="mt-3 rounded-2xl bg-slate-500/[0.07] p-3.5 ring-1 ring-slate-400/25">
                {shuts.filter((r) => r.court === court.id).length > 0 ? (
                  <div>
                    <p className="text-[12px] font-extrabold uppercase tracking-[0.12em] text-slate-300">{copy.closeListLabel}</p>
                    <ul className="mt-2 space-y-1.5">
                      {shuts
                        .filter((r) => r.court === court.id)
                        .map((r) => (
                          <li
                            key={r.id ?? `${r.start ?? 'full'}`}
                            className="rounded-xl bg-black/30 px-3 py-2 ring-1 ring-white/10"
                          >
                            <div className="flex items-center gap-2">
                            <p className="min-w-0 flex-1 truncate text-[13px] font-bold text-slate-200">
                              {r.start !== null ? `${r.start}–${r.end}` : copy.closeFullCourtLabel} · {r.note}
                            </p>
                            {r.dayCancel && (
                              <button
                                suppressHydrationWarning
                                type="button"
                                onClick={() => setExpandedRefund(expandedRefund === (r.id ?? `${court.id}-full`) ? null : (r.id ?? `${court.id}-full`))}
                                aria-expanded={expandedRefund === (r.id ?? `${court.id}-full`)}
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
                              className="flex min-h-[44px] shrink-0 items-center rounded-full px-4 text-[13px] font-bold text-white ring-1 ring-white/15 transition-all hover:bg-white/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-[0.99] disabled:opacity-60"
                            >
                              {copy.reopenLabel}
                            </button>
                            </div>
                            {r.dayCancel && expandedRefund === (r.id ?? `${court.id}-full`) && (
                              <RefundBox
                                date={date}
                                sport={sportSlug}
                                court={court.id}
                                start={r.start}
                                end={r.end}
                                copy={refundBoxCopy}
                              />
                            )}
                          </li>
                        ))}
                    </ul>
                  </div>
                ) : (
                  <p className="text-xs font-semibold text-white/45">{copy.closeEmptyLabel}</p>
                )}
                <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
                  <input
                    suppressHydrationWarning
                    value={panelNote}
                    onChange={(e) => {
                      setPanelNote(e.target.value)
                      setPanelBad(false)
                    }}
                    aria-invalid={panelBad}
                    placeholder={copy.closeNotePlaceholder}
                    aria-label={copy.closeNoteLabel}
                    className="min-h-[44px] flex-1 rounded-2xl bg-white/[0.04] px-4 text-[14px] font-semibold text-white placeholder:font-normal placeholder:text-white/30 ring-1 ring-white/10 transition-all focus:bg-white/[0.06] focus:outline-none focus:ring-2 focus:ring-red aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-red"
                  />
                  <button
                    suppressHydrationWarning
                    type="button"
                    onClick={() => onShutCourt(court.id)}
                    disabled={busy}
                    className={`${btn} bg-slate-400/15 text-slate-100 ring-slate-300/30 hover:bg-slate-400/25 sm:w-auto`}
                  >
                    {copy.closeCourtLabel}
                  </button>
                </div>
                {panelBad && (
                  <p role="alert" className="mt-1.5 text-[13px] font-bold text-red-200">
                    {copy.closeErrNoteLabel}
                  </p>
                )}
              </div>
            )}
            <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {court.slots.map((s) => {
                const special = s.override !== null
                const gone = editable === true && isElapsed(s)
                const shut = s.closed
                const ring = shut
                  ? 'bg-slate-500/10 ring-slate-400/30'
                  : special
                    ? 'bg-violet-400/10 ring-violet-300/40'
                    : s.peak
                      ? 'bg-amber-400/10 ring-amber-300/30'
                      : 'bg-white/[0.03] ring-white/10'
                const inner = (
                  <>
                    <p className="text-[13px] font-extrabold text-white">
                      {s.start}–{s.end}
                    </p>
                    {shut ? (
                      <p className="mt-0.5 text-[13px] font-bold text-slate-300">
                        <span className="text-[11px] font-extrabold uppercase tracking-wide">· {copy.closedLabel}</span>
                        {s.closedNote && <span className="mt-0.5 block truncate text-[11px] font-semibold text-slate-400">{s.closedNote}</span>}
                      </p>
                    ) : (
                      <p className="mt-0.5 text-[13px] font-bold text-white/70">
                        {inr(s.pricePaise)}
                        {special && (
                          <span className="ml-1.5 text-[11px] font-extrabold uppercase tracking-wide text-violet-200">
                            · {copy.specialLabel}
                          </span>
                        )}
                        {!special && s.peak && (
                          <span className="ml-1.5 text-[11px] font-extrabold uppercase tracking-wide text-amber-200">
                            · {copy.peakLabel}
                          </span>
                        )}
                      </p>
                    )}
                  </>
                )
                return editable && !gone ? (
                  <li key={s.start}>
                    <button
                      suppressHydrationWarning
                      type="button"
                      onClick={() => openEditor(court, s)}
                      aria-label={`${court.name} ${s.start}`}
                      className={`min-h-[60px] w-full rounded-xl px-3 py-2 text-left ring-1 transition-all hover:scale-[1.01] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-[0.99] ${ring}`}
                    >
                      {inner}
                    </button>
                  </li>
                ) : (
                  <li
                    key={s.start}
                    title={gone ? copy.elapsedLabel : undefined}
                    className={`rounded-xl px-3 py-2 ring-1 ${ring}${gone ? ' opacity-50' : ''}`}
                  >
                    {inner}
                  </li>
                )
              })}
            </ul>

            {editable && editing && editing.courtId === court.id && (
              <div className="mt-3 rounded-2xl bg-[#0a1735] p-4 ring-1 ring-white/15" role="dialog" aria-label={`${editing.courtName} ${editing.start}`}>
                <p className="text-[15px] font-extrabold text-white">
                  {editing.courtName} · {editing.start}–{editing.end}
                </p>
                {editing.shutNote !== null ? (
                  <>
                    <p className="mt-1 rounded-xl bg-slate-500/10 px-3 py-2 text-[13px] font-bold text-slate-200 ring-1 ring-slate-400/30">
                      {copy.closedLabel} · {editing.shutNote}
                    </p>
                    {(() => {
                      const row = shuts.find((r) => r.id === editing.shutId)
                      if (!row?.dayCancel) return null
                      return (
                        <RefundBox
                          date={date}
                          sport={sportSlug}
                          court={editing.courtId}
                          start={editing.start}
                          end={editing.end}
                          copy={refundBoxCopy}
                        />
                      )
                    })()}
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        suppressHydrationWarning
                        type="button"
                        onClick={() => onReopenEditor()}
                        disabled={busy}
                        className={`${btn} bg-white/[0.05] px-5 text-white ring-white/15 hover:bg-white/[0.09]`}
                      >
                        {copy.reopenLabel}
                      </button>
                      <button
                        suppressHydrationWarning
                        type="button"
                        onClick={closeEditor}
                        disabled={busy}
                        className={`${btn} text-white/70 ring-white/15 hover:bg-white/[0.05]`}
                      >
                        {copy.cancelLabel}
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                <p className="mt-1 text-xs font-bold text-white/60">
                  Current: <span className="text-white">{inr(editing.current)}</span>
                  {editing.hasOverride && <span className="text-violet-200"> · {copy.specialLabel}</span>}
                </p>
                <div className="mt-3">
                  <label className={label} htmlFor={`slot-price-${editing.start}`}>
                    {copy.priceLabel}
                  </label>
                  <input
                    suppressHydrationWarning
                    id={`slot-price-${editing.start}`}
                    inputMode="decimal"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    aria-invalid={priceBad}
                    className="min-h-[52px] w-full rounded-2xl bg-white/[0.04] px-4 text-[15px] font-semibold text-white ring-1 ring-white/10 transition-all focus:bg-white/[0.06] focus:outline-none focus:ring-2 focus:ring-red aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-red"
                  />
                  <p className="mt-1.5 text-xs text-white/45">{copy.priceHint}</p>
                </div>
                {(priceBad || blocked || elapsedMsg) && (
                  <p role="alert" className="mt-3 rounded-2xl bg-red/10 px-4 py-2.5 text-sm font-bold text-red-200 ring-1 ring-red/40">
                    {blocked ? copy.disabledLabel : elapsedMsg ? copy.elapsedLabel : copy.errPriceLabel}
                  </p>
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    suppressHydrationWarning
                    type="button"
                    onClick={onSave}
                    disabled={busy}
                    className={`${btn} bg-gradient-to-b from-red to-[#a31212] px-5 text-white shadow-[0_8px_24px_rgba(220,38,38,0.45)] hover:scale-[1.02]`}
                  >
                    {busy ? copy.savingLabel : copy.setLabel}
                  </button>
                  {editing.hasOverride && (
                    <button
                      suppressHydrationWarning
                      type="button"
                      onClick={onClear}
                      disabled={busy}
                      className={`${btn} bg-white/[0.05] text-white ring-white/15 hover:bg-white/[0.09]`}
                    >
                      {copy.clearLabel}
                    </button>
                  )}
                  <button
                    suppressHydrationWarning
                    type="button"
                    onClick={closeEditor}
                    disabled={busy}
                    className={`${btn} text-white/70 ring-white/15 hover:bg-white/[0.05]`}
                  >
                    {copy.cancelLabel}
                  </button>
                </div>
                <div className="mt-4 rounded-2xl bg-slate-500/[0.07] p-3.5 ring-1 ring-slate-400/25">
                  <label className={label} htmlFor={`shut-note-${editing.start}`}>
                    {copy.closeBlockLabel}
                  </label>
                  <input
                    suppressHydrationWarning
                    id={`shut-note-${editing.start}`}
                    value={shutNote}
                    onChange={(e) => {
                      setShutNote(e.target.value)
                      setShutBad(false)
                    }}
                    aria-invalid={shutBad}
                    placeholder={copy.closeNotePlaceholder}
                    className="min-h-[44px] w-full rounded-2xl bg-white/[0.04] px-4 text-[14px] font-semibold text-white placeholder:font-normal placeholder:text-white/30 ring-1 ring-white/10 transition-all focus:bg-white/[0.06] focus:outline-none focus:ring-2 focus:ring-red aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-red"
                  />
                  <p className="mt-1.5 text-xs text-white/45">{copy.closeNoteHint}</p>
                  {shutBad && <p role="alert" className="mt-1.5 text-[13px] font-bold text-red-200">{copy.closeErrNoteLabel}</p>}
                  <button
                    suppressHydrationWarning
                    type="button"
                    onClick={onShutBlock}
                    disabled={busy}
                    className={`${btn} mt-2.5 w-full bg-slate-400/15 text-slate-100 ring-slate-300/30 hover:bg-slate-400/25`}
                  >
                    {copy.closeBlockLabel}
                  </button>
                </div>
                  </>
                )}
              </div>
            )}
          </div>
        ))}
    </section>
  )
}
