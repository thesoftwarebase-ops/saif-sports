'use client'

/*
 * Refund recorder for the staff booking room: amount returned (₹ in,
 * paise out, capped at what the player paid) + hand (cash/GPay) +
 * optional note, add or edit in place. One row per booking — a second
 * record is refused, edits fix the first. Failures name the exact
 * field and red-ring it. Saves refresh the room server-side.
 */

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { authedFetch } from '@/components/lib/authed-fetch'

export interface RefundRow {
  id: string
  amountPaise: number
  method: string
  note: string
  recordedBy: string
  createdAt: string
}

export interface RefundCopy {
  recordLabel: string
  amountLabel: string
  amountHint: string
  modeLabel: string
  cashLabel: string
  gpayLabel: string
  noteLabel: string
  notePlaceholder: string
  saveLabel: string
  editLabel: string
  savedTitle: string
  errLabel: string
  errAmountLabel: string
}

export function RefundForm({
  bookingId,
  paidPaise,
  refund,
  scope,
  copy,
  onSaved,
}: {
  bookingId: string
  paidPaise: number
  refund: RefundRow | null
  scope: { sport: string | null; court: string | null; start: string | null; end: string | null } | null
  copy: RefundCopy
  onSaved?: () => void
}) {
  const router = useRouter()
  const [rupees, setRupees] = useState('')
  const [mode, setMode] = useState<'cash' | 'gpay'>('cash')
  const [note, setNote] = useState('')
  const [fieldError, setFieldError] = useState<'amount' | null>(null)
  const [failed, setFailed] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [editing, setEditing] = useState(false)
  const inr = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN')}`

  const startEdit = () => {
    if (!refund) return
    setRupees(String(refund.amountPaise / 100))
    setMode(refund.method === 'gpay' ? 'gpay' : 'cash')
    setNote(refund.note ?? '')
    setFieldError(null)
    setFailed(false)
    setSaved(false)
    setEditing(true)
  }

  const reset = () => {
    setRupees('')
    setMode('cash')
    setNote('')
    setFieldError(null)
    setEditing(false)
  }

  const save = async () => {
    if (saving) return
    const paise = Math.round(Number(rupees) * 100)
    if (!rupees || !Number.isFinite(Number(rupees)) || !Number.isInteger(paise) || paise <= 0 || paise > paidPaise) {
      setFieldError('amount')
      return
    }
    setFieldError(null)
    setFailed(false)
    setSaving(true)
    try {
      const res = await authedFetch('/api/super-admin/refunds', {
        session: true,
        method: refund ? 'PATCH' : 'POST',
        body: JSON.stringify(
          refund
            ? { id: refund.id, amountPaise: paise, method: mode, note: note.trim() }
            : {
                bookingId,
                amountPaise: paise,
                method: mode,
                note: note.trim(),
                sport: scope?.sport ?? null,
                court: scope?.court ?? null,
                start: scope?.start ?? null,
                end: scope?.end ?? null,
              },
        ),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => null)
        setFieldError(data?.field === 'amountPaise' ? 'amount' : null)
        setFailed(true)
        setSaving(false)
        return
      }
      reset()
      setSaved(true)
      setSaving(false)
      onSaved?.()
      router.refresh()
    } catch {
      setFailed(true)
      setSaving(false)
    }
  }

  if (refund && !editing) {
    return (
      <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl bg-teal-400/[0.07] px-4 py-3 ring-1 ring-teal-300/40">
        <div className="min-w-0">
          <p className="text-[14px] font-black text-teal-100 tabular-nums">
            {inr(refund.amountPaise)} · {refund.method === 'gpay' ? copy.gpayLabel : copy.cashLabel}
          </p>
          <p className="mt-0.5 truncate text-[11px] font-semibold text-teal-100/60">
            {refund.recordedBy}
            {refund.note ? ` · ${refund.note}` : ''}
          </p>
        </div>
        <button
          suppressHydrationWarning
          type="button"
          onClick={startEdit}
          className="flex min-h-[44px] shrink-0 items-center rounded-full px-4 text-[12px] font-extrabold text-white/70 ring-1 ring-white/15 transition-all hover:bg-white/[0.05] hover:text-white"
        >
          {copy.editLabel}
        </button>
      </div>
    )
  }

  return (
    <div className="mt-3 rounded-2xl bg-white/[0.03] px-4 py-3.5 ring-1 ring-white/10">
      <p className="text-[14px] font-extrabold text-white">
        {editing ? `${copy.editLabel}` : copy.recordLabel}
      </p>

      <label htmlFor="rf-amount" className="mt-3 block text-[12px] font-extrabold text-white/70">
        {copy.amountLabel}
      </label>
      <div
        className={`mt-1.5 flex min-h-[52px] items-center rounded-2xl bg-white/[0.04] px-4 ring-1 focus-within:ring-2 focus-within:ring-red ${
          fieldError === 'amount' ? 'ring-2 ring-red' : 'ring-white/10'
        }`}
      >
        <span aria-hidden className="text-[14px] font-black text-white/45">
          ₹
        </span>
        <input
          id="rf-amount"
          suppressHydrationWarning
          value={rupees}
          onChange={(e) => {
            setRupees(e.target.value.replace(/[^0-9.]/g, ''))
            setFieldError(null)
          }}
          placeholder={String(paidPaise / 100)}
          inputMode="decimal"
          aria-invalid={fieldError === 'amount'}
          className="w-full bg-transparent px-2 text-[15px] font-black text-white tabular-nums placeholder:text-white/30 focus:outline-none"
        />
      </div>
      <p className="mt-1.5 text-xs text-white/45">{copy.amountHint}</p>
      {fieldError === 'amount' && (
        <p role="alert" className="mt-1.5 text-[12px] font-bold text-red-200">
          {copy.errAmountLabel}
        </p>
      )}

      <p className="mt-3 text-[12px] font-extrabold text-white/70">{copy.modeLabel}</p>
      <div className="mt-1.5 grid grid-cols-2 gap-1.5" role="radiogroup" aria-label={copy.modeLabel}>
        {(
          [
            { id: 'cash', label: copy.cashLabel },
            { id: 'gpay', label: copy.gpayLabel },
          ] as const
        ).map((m) => {
          const on = mode === m.id
          return (
            <button
              key={m.id}
              suppressHydrationWarning
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => setMode(m.id)}
              className={`flex min-h-[52px] items-center justify-center rounded-xl px-2 text-center text-[12px] font-extrabold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-[0.98] ${
                on ? 'bg-red/15 text-white ring-1 ring-red/60' : 'bg-white/[0.03] text-white/55 ring-1 ring-white/10 hover:text-white'
              }`}
            >
              {m.label}
            </button>
          )
        })}
      </div>

      <label htmlFor="rf-note" className="mt-3 block text-[12px] font-extrabold text-white/70">
        {copy.noteLabel}
      </label>
      <input
        id="rf-note"
        suppressHydrationWarning
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder={copy.notePlaceholder}
        maxLength={200}
        className="mt-1.5 flex min-h-[52px] w-full items-center rounded-2xl bg-white/[0.04] px-4 text-[14px] font-bold text-white placeholder:text-white/30 ring-1 ring-white/10 transition-all focus:bg-white/[0.06] focus:outline-none focus-visible:ring-2 focus-visible:ring-red"
      />

      {(failed || saved) && (
        <p
          role={failed ? 'alert' : 'status'}
          className={`mt-2.5 rounded-xl px-3 py-2 text-[12px] font-bold ${
            failed ? 'bg-red/10 text-red-200 ring-1 ring-red/40' : 'bg-emerald-500/10 text-emerald-200 ring-1 ring-emerald-400/40'
          }`}
        >
          {failed ? copy.errLabel : copy.savedTitle}
        </p>
      )}

      <div className="mt-3 flex gap-2">
        <button
          suppressHydrationWarning
          type="button"
          onClick={save}
          disabled={saving}
          aria-disabled={saving}
          className="flex min-h-[52px] flex-1 items-center justify-center rounded-2xl bg-red px-5 text-[14px] font-extrabold text-white transition-all hover:brightness-110 active:scale-[0.99] disabled:opacity-60"
        >
          {copy.saveLabel}
          {rupees && Number.isFinite(Number(rupees)) && Number(rupees) > 0 ? (
            <span className="tabular-nums"> · {inr(Math.round(Number(rupees) * 100))}</span>
          ) : null}
        </button>
        {editing && (
          <button
            suppressHydrationWarning
            type="button"
            onClick={reset}
            className="flex min-h-[52px] items-center rounded-2xl bg-white/[0.06] px-5 text-[14px] font-extrabold text-white ring-1 ring-white/15 transition-all hover:bg-white/[0.1] active:scale-[0.99]"
          >
            ×
          </button>
        )}
      </div>
    </div>
  )
}
