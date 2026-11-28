'use client'

/*
 * Extra-charge editor for the staff booking room: free-entered label +
 * amount (₹ in, paise out) + settlement mode, add or edit in place.
 * Every input carries label + helper + live Current; failures name the
 * exact field and red-ring it. Saves refresh the room server-side.
 */

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { authedFetch } from '@/components/lib/authed-fetch'

export interface ChargeRow {
  id: string
  label: string
  amountPaise: number
  recordedBy: string
  paymentMode: string
  status: string
  /** The slot or order is closed, so a pending charge is not collectable. */
  closed?: boolean
}

export interface ChargeCopy {
  addTitle: string
  labelLabel: string
  labelPlaceholder: string
  amountLabel: string
  modeLabel: string
  modePendingLabel: string
  modeCashLabel: string
  modeOnlineLabel: string
  saveLabel: string
  editLabel: string
  savedTitle: string
  errLabel: string
  errAmountLabel: string
  cancelLabel: string
  cancelConfirmBody: string
  keepLabel: string
  recordedByLabel: string
  closedLabel: string
}

export function ExtraChargeForm({
  bookingId,
  orderId,
  charges,
  copy,
}: {
  bookingId: string
  /** Set for a charge raised on the WHOLE order (one section, not one per slot). */
  orderId?: string
  charges: ChargeRow[]
  copy: ChargeCopy
}) {
  const router = useRouter()
  const [editing, setEditing] = useState<ChargeRow | null>(null)
  const [label, setLabel] = useState('')
  const [rupees, setRupees] = useState('')
  const [mode, setMode] = useState<'pending' | 'cash' | 'online'>('pending')
  const [fieldError, setFieldError] = useState<'label' | 'amount' | null>(null)
  const [failed, setFailed] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [cancelling, setCancelling] = useState(false)
  const inr = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN')}`

  const startEdit = (c: ChargeRow) => {
    setEditing(c)
    setLabel(c.label)
    setRupees(String(c.amountPaise / 100))
    setMode(c.paymentMode === 'cash' || c.paymentMode === 'online' ? c.paymentMode : 'pending')
    setFieldError(null)
    setFailed(false)
    setSaved(false)
  }

  const reset = () => {
    setEditing(null)
    setLabel('')
    setRupees('')
    setMode('pending')
    setFieldError(null)
  }

  const cancelCharge = async (id: string) => {
    if (cancelling) return
    setCancelling(true)
    try {
      const res = await authedFetch('/api/super-admin/extra-charges', {
        session: true,
        method: 'DELETE',
        body: JSON.stringify({ id }),
      })
      if (!res.ok) {
        setFailed(true)
        setCancelling(false)
        return
      }
      setConfirmId(null)
      setCancelling(false)
      router.refresh()
    } catch {
      setFailed(true)
      setCancelling(false)
    }
  }

  const save = async () => {
    if (saving) return
    const cleanLabel = label.trim()
    if (!cleanLabel) {
      setFieldError('label')
      return
    }
    const paise = Math.round(Number(rupees) * 100)
    if (!rupees || !Number.isFinite(Number(rupees)) || !Number.isInteger(paise) || paise <= 0) {
      setFieldError('amount')
      return
    }
    setFieldError(null)
    setFailed(false)
    setSaving(true)
    try {
      const res = await authedFetch('/api/super-admin/extra-charges', {
        session: true,
        method: editing ? 'PATCH' : 'POST',
        body: JSON.stringify(
          editing
            ? { id: editing.id, label: cleanLabel, amountPaise: paise, paymentMode: mode }
            : orderId
              ? { orderId, label: cleanLabel, amountPaise: paise, paymentMode: mode }
              : { bookingId, label: cleanLabel, amountPaise: paise, paymentMode: mode },
        ),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => null)
        setFieldError(data?.field === 'amountPaise' ? 'amount' : data?.field === 'label' ? 'label' : null)
        setFailed(true)
        setSaving(false)
        return
      }
      reset()
      setSaved(true)
      setSaving(false)
      router.refresh()
    } catch {
      setFailed(true)
      setSaving(false)
    }
  }

  return (
    <div className="mt-3 rounded-2xl bg-white/[0.03] px-4 py-3.5 ring-1 ring-white/10">
      <p className="text-[14px] font-extrabold text-white">
        {editing ? `${copy.editLabel}: ${editing.label}` : copy.addTitle}
      </p>

      <label htmlFor="xc-label" className="mt-3 block text-[12px] font-extrabold text-white/70">
        {copy.labelLabel}
      </label>
      <input
        id="xc-label"
        suppressHydrationWarning
        value={label}
        onChange={(e) => {
          setLabel(e.target.value)
          setFieldError(null)
        }}
        placeholder={copy.labelPlaceholder}
        aria-invalid={fieldError === 'label'}
        className={`mt-1.5 flex min-h-[52px] w-full items-center rounded-2xl bg-white/[0.04] px-4 text-[14px] font-bold text-white placeholder:text-white/30 focus:outline-none focus-visible:ring-2 focus-visible:ring-red ${
          fieldError === 'label' ? 'ring-2 ring-red' : 'ring-1 ring-white/10'
        }`}
      />

      <label htmlFor="xc-amount" className="mt-3 block text-[12px] font-extrabold text-white/70">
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
          id="xc-amount"
          suppressHydrationWarning
          value={rupees}
          onChange={(e) => {
            setRupees(e.target.value.replace(/[^0-9.]/g, ''))
            setFieldError(null)
          }}
          placeholder="0"
          inputMode="decimal"
          aria-invalid={fieldError === 'amount'}
          className="w-full bg-transparent px-2 text-[15px] font-black text-white tabular-nums placeholder:text-white/30 focus:outline-none"
        />
      </div>
      {fieldError === 'amount' && (
        <p role="alert" className="mt-1.5 text-[12px] font-bold text-red-200">
          {copy.errAmountLabel}
        </p>
      )}
      {fieldError === 'label' && (
        <p role="alert" className="mt-1.5 text-[12px] font-bold text-red-200">
          {copy.errLabel}
        </p>
      )}

      <p className="mt-3 text-[12px] font-extrabold text-white/70">{copy.modeLabel}</p>
      <div className="mt-1.5 grid grid-cols-3 gap-1.5" role="radiogroup" aria-label={copy.modeLabel}>
        {(
          [
            { id: 'pending', label: copy.modePendingLabel },
            { id: 'cash', label: copy.modeCashLabel },
            { id: 'online', label: copy.modeOnlineLabel },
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

      {charges.length > 0 && (
        <ul className="mt-3 space-y-2 border-t border-dashed border-white/10 pt-3">
          {charges.map((c) => (
            <li key={c.id}>
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-bold text-white/80">{c.label}</p>
                  <p className="text-[11px] font-semibold text-white/40 tabular-nums">
                    {inr(c.amountPaise)} ·{' '}
                    {c.closed && c.status !== 'paid' ? (
                      copy.closedLabel
                    ) : (
                      <>
                        {c.paymentMode === 'cash'
                          ? copy.modeCashLabel
                          : c.paymentMode === 'online'
                            ? copy.modeOnlineLabel
                            : copy.modePendingLabel}{' '}
                        · {c.status}
                      </>
                    )}
                  </p>
                  {c.recordedBy.length > 0 && (
                    <p className="mt-0.5 truncate text-[10px] font-bold uppercase tracking-[0.14em] text-white/35">
                      {copy.recordedByLabel} {c.recordedBy}
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {c.status === 'pending' && (
                    <button
                      suppressHydrationWarning
                      type="button"
                      onClick={() => setConfirmId(confirmId === c.id ? null : c.id)}
                      aria-expanded={confirmId === c.id}
                      className="flex min-h-[44px] items-center rounded-full px-3 text-[12px] font-extrabold text-red-200/80 transition-all hover:bg-red/10 hover:text-red-200"
                    >
                      {copy.cancelLabel}
                    </button>
                  )}
                  <button
                    suppressHydrationWarning
                    type="button"
                    onClick={() => startEdit(c)}
                    className="flex min-h-[44px] shrink-0 items-center rounded-full px-4 text-[12px] font-extrabold text-white/70 ring-1 ring-white/15 transition-all hover:bg-white/[0.05] hover:text-white"
                  >
                    {copy.editLabel}
                  </button>
                </div>
              </div>
              {confirmId === c.id && (
                <div className="mt-2 rounded-xl bg-red/[0.07] px-3 py-2.5 ring-1 ring-red/40" role="alertdialog" aria-label={copy.cancelLabel}>
                  <p className="text-[12px] font-bold leading-relaxed text-red-100/90">{copy.cancelConfirmBody}</p>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <button
                      suppressHydrationWarning
                      type="button"
                      onClick={() => setConfirmId(null)}
                      className="flex min-h-[44px] items-center justify-center rounded-xl bg-white/[0.06] px-3 text-[13px] font-extrabold text-white ring-1 ring-white/15"
                    >
                      {copy.keepLabel}
                    </button>
                    <button
                      suppressHydrationWarning
                      type="button"
                      onClick={() => cancelCharge(c.id)}
                      disabled={cancelling}
                      aria-disabled={cancelling}
                      className="flex min-h-[44px] items-center justify-center rounded-xl bg-red px-3 text-[13px] font-black text-white disabled:opacity-60"
                    >
                      {copy.cancelLabel}
                    </button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
