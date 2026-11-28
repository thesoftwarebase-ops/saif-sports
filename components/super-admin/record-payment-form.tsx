'use client'

/*
 * Cash/GPay received at the counter for a booking's slot balance: the
 * recorded amount (₹ in, paise out, capped at the balance) + the hand
 * (cash/GPay). One tap writes the captured payment row and bumps the
 * booking's paid figure; the room refreshes with the new totals. Shown
 * only while a balance is owed on a live, unshut booking — the page
 * decides, this form just records.
 */

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { authedFetch } from '@/components/lib/authed-fetch'

export interface RecordPaymentCopy {
  openLabel: string
  amountLabel: string
  amountHint: string
  currentLabel: string
  modeLabel: string
  cashLabel: string
  gpayLabel: string
  confirmLabel: string
  cancelLabel: string
  doneTitle: string
  errLabel: string
  errAmountLabel: string
}

export function RecordPaymentForm({
  bookingId,
  orderId,
  balancePaise,
  copy,
}: {
  bookingId: string
  /** Set for a payment against the WHOLE order (one form for the sale). */
  orderId?: string
  balancePaise: number
  copy: RecordPaymentCopy
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [rupees, setRupees] = useState('')
  const [mode, setMode] = useState<'cash' | 'gpay'>('cash')
  const [fieldError, setFieldError] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const inr = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN')}`

  const start = () => {
    setRupees(String(balancePaise / 100))
    setMode('cash')
    setFieldError(null)
    setFailed(false)
    setSaved(false)
    setOpen(true)
  }

  const close = () => {
    setOpen(false)
    setRupees('')
    setFieldError(null)
  }

  const save = async () => {
    if (saving) return
    const paise = Math.round(Number(rupees) * 100)
    if (!rupees || !Number.isFinite(Number(rupees)) || !Number.isInteger(paise) || paise < 1 || paise > balancePaise) {
      setFieldError('amount')
      return
    }
    setFieldError(null)
    setFailed(false)
    setSaving(true)
    try {
      const res = await authedFetch(
        orderId ? '/api/super-admin/bookings/order/record-payment' : '/api/super-admin/bookings/record-payment',
        {
          session: true,
          method: 'POST',
          body: JSON.stringify(orderId ? { orderId, amountPaise: paise, method: mode } : { bookingId, amountPaise: paise, method: mode }),
        },
      )
      if (!res.ok) {
        const data = await res.json().catch(() => null)
        setFieldError(data?.field === 'amountPaise' ? 'amount' : null)
        setFailed(true)
        setSaving(false)
        return
      }
      setSaved(true)
      setSaving(false)
      setOpen(false)
      router.refresh()
    } catch {
      setFailed(true)
      setSaving(false)
    }
  }

  if (!open) {
    return (
      <div>
        <button
          suppressHydrationWarning
          type="button"
          onClick={start}
          className="flex min-h-[52px] w-full items-center justify-between gap-3 rounded-2xl bg-red px-5 text-[14px] font-extrabold text-white transition-all hover:brightness-110 active:scale-[0.99]"
        >
          <span>{copy.openLabel}</span>
          <span className="tabular-nums">{inr(balancePaise)}</span>
        </button>
        {saved && (
          <p role="status" className="mt-2 rounded-xl bg-emerald-500/10 px-3 py-2 text-[12px] font-bold text-emerald-200 ring-1 ring-emerald-400/40">
            {copy.doneTitle}
          </p>
        )}
        {failed && !saved && (
          <p role="alert" className="mt-2 rounded-xl bg-red/10 px-3 py-2 text-[12px] font-bold text-red-200 ring-1 ring-red/40">
            {copy.errLabel}
          </p>
        )}
      </div>
    )
  }

  return (
    <div className="rounded-2xl bg-white/[0.03] px-4 py-3.5 ring-1 ring-white/10">
      <p className="text-[14px] font-extrabold text-white">
        {copy.openLabel} <span className="text-white/40 tabular-nums">· {copy.currentLabel} {inr(balancePaise)}</span>
      </p>
      <label htmlFor="rp-amount" className="mt-3 block text-[12px] font-extrabold text-white/70">
        {copy.amountLabel}
      </label>
      <input
        id="rp-amount"
        suppressHydrationWarning
        value={rupees}
        onChange={(e) => {
          setRupees(e.target.value)
          setFieldError(null)
        }}
        placeholder={String(balancePaise / 100)}
        inputMode="decimal"
        aria-invalid={fieldError === 'amount'}
        className="mt-1.5 flex min-h-[52px] w-full items-center rounded-2xl bg-white/[0.04] px-4 text-[15px] font-bold text-white tabular-nums placeholder:text-white/30 ring-1 ring-white/10 transition-all focus:bg-white/[0.06] focus:outline-none focus-visible:ring-2 focus-visible:ring-red aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-red"
      />
      <p className="mt-1.5 text-xs text-white/45 tabular-nums">
        {copy.amountHint} {inr(balancePaise)}
      </p>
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

      {failed && (
        <p role="alert" className="mt-2.5 rounded-xl bg-red/10 px-3 py-2 text-[12px] font-bold text-red-200 ring-1 ring-red/40">
          {copy.errLabel}
        </p>
      )}

      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          suppressHydrationWarning
          type="button"
          onClick={close}
          disabled={saving}
          className="flex min-h-[52px] items-center justify-center rounded-2xl bg-white/[0.06] px-4 text-[14px] font-extrabold text-white ring-1 ring-white/15 transition-all hover:bg-white/[0.1] active:scale-[0.99] disabled:opacity-60"
        >
          {copy.cancelLabel}
        </button>
        <button
          suppressHydrationWarning
          type="button"
          onClick={save}
          disabled={saving}
          aria-disabled={saving}
          className="flex min-h-[52px] items-center justify-center rounded-2xl bg-red px-4 text-[14px] font-extrabold text-white transition-all hover:brightness-110 active:scale-[0.99] disabled:opacity-60"
        >
          {copy.confirmLabel}
        </button>
      </div>
    </div>
  )
}
