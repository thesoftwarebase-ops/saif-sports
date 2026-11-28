'use client'

/*
 * Order cancel button: two taps, then the whole order retires at once.
 * Same rules as the single cancel, applied per booking: paid money
 * stays (no refunds, ever); pending balances die with their bookings.
 * Already closed or unpaid bookings are skipped, never failed. Only
 * rendered where at least one booking of the order holds money.
 */

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { authedFetch } from '@/components/lib/authed-fetch'

export interface CancelOrderCopy {
  cancelLabel: string
  confirmBody: string
  yesLabel: string
  noLabel: string
  doneTitle: string
  failedLabel: string
  reasonLabel: string
  reasonPlaceholder: string
}

export function CancelOrderButton({
  orderId,
  count,
  onDone,
  copy,
}: {
  orderId: string
  count: number
  onDone?: () => void
  copy: CancelOrderCopy
}) {
  const router = useRouter()
  const [armed, setArmed] = useState(false)
  const [working, setWorking] = useState(false)
  const [failed, setFailed] = useState(false)
  const [done, setDone] = useState(false)
  const [reason, setReason] = useState('')

  const cancel = async () => {
    if (working) return
    setWorking(true)
    setFailed(false)
    try {
      const res = await authedFetch('/api/super-admin/bookings/cancel-order', {
        method: 'POST',
        session: true,
        body: JSON.stringify({ orderId, reason: reason.trim() }),
      })
      if (!res.ok) {
        setFailed(true)
        setWorking(false)
        return
      }
      setDone(true)
      setWorking(false)
      // The order changed on the server — repaint whatever list or
      // receipt this button sits on.
      onDone?.()
      router.refresh()
    } catch {
      setFailed(true)
      setWorking(false)
    }
  }

  if (done) {
    return (
      <p role="status" className="mt-2.5 rounded-xl bg-white/[0.03] px-3 py-2 text-[12px] font-bold text-white/60 ring-1 ring-white/10">
        {copy.doneTitle}
      </p>
    )
  }

  if (!armed) {
    return (
      <button
        suppressHydrationWarning
        type="button"
        onClick={() => setArmed(true)}
        className="mt-2.5 flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-red/[0.08] px-4 text-[13px] font-extrabold text-red-200 ring-1 ring-red/40 transition-all hover:bg-red/15 active:scale-[0.99]"
      >
        {copy.cancelLabel} <span className="tabular-nums">· {count}</span>
      </button>
    )
  }

  return (
    <div className="mt-2.5 rounded-xl bg-red/[0.07] px-3 py-3 ring-1 ring-red/40" role="alertdialog" aria-label={copy.cancelLabel}>
      <p className="text-[12px] font-bold leading-relaxed text-red-100/90">{copy.confirmBody}</p>
      <label htmlFor={`cancel-order-reason-${orderId}`} className="mt-2 block text-[11px] font-extrabold text-white/70">
        {copy.reasonLabel}
      </label>
      <textarea
        id={`cancel-order-reason-${orderId}`}
        suppressHydrationWarning
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder={copy.reasonPlaceholder}
        rows={2}
        maxLength={500}
        className="mt-1 w-full resize-none rounded-xl bg-white/[0.04] px-3 py-2.5 text-[13px] font-semibold text-white placeholder:text-white/30 focus:outline-none focus-visible:ring-2 focus-visible:ring-red ring-1 ring-white/10"
      />
      {failed && <p role="alert" className="mt-1.5 text-[12px] font-bold text-red-200">{copy.failedLabel}</p>}
      <div className="mt-2.5 grid grid-cols-2 gap-2">
        <button
          suppressHydrationWarning
          type="button"
          onClick={() => {
            setArmed(false)
            setFailed(false)
          }}
          className="flex min-h-[44px] items-center justify-center rounded-xl bg-white/[0.06] px-4 text-[13px] font-extrabold text-white ring-1 ring-white/15 transition-all hover:bg-white/[0.1] active:scale-[0.98]"
        >
          {copy.noLabel}
        </button>
        <button
          suppressHydrationWarning
          type="button"
          onClick={cancel}
          disabled={working}
          aria-disabled={working}
          className="flex min-h-[44px] items-center justify-center rounded-xl bg-red px-4 text-[13px] font-black text-white transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-60"
        >
          {copy.yesLabel}
        </button>
      </div>
    </div>
  )
}
