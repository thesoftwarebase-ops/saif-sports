'use client'

/*
 * Staff cancel button: two taps — arm, then confirm. Paid money stays
 * (no refunds, ever); the pending balance dies with the booking. Only
 * rendered for bookings holding player money; the route enforces the
 * same rule server-side.
 */

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { authedFetch } from '@/components/lib/authed-fetch'

export interface CancelCopy {
  cancelLabel: string
  confirmBody: string
  yesLabel: string
  noLabel: string
  doneTitle: string
  failedLabel: string
  reasonLabel: string
  reasonPlaceholder: string
}

export function CancelBookingButton({
  bookingId,
  copy,
}: {
  bookingId: string
  copy: CancelCopy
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
      const res = await authedFetch('/api/super-admin/bookings/cancel', {
        method: 'POST',
        session: true,
        body: JSON.stringify({ bookingId, reason: reason.trim() }),
      })
      if (!res.ok) {
        setFailed(true)
        setWorking(false)
        return
      }
      setDone(true)
      setWorking(false)
      router.refresh()
    } catch {
      setFailed(true)
      setWorking(false)
    }
  }

  if (done) {
    return (
      <p role="status" className="mt-3 rounded-2xl bg-white/[0.03] px-4 py-2.5 text-[13px] font-bold text-white/60 ring-1 ring-white/10">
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
        className="mt-3 flex min-h-[52px] w-full items-center justify-center rounded-2xl bg-white/[0.04] px-5 text-[14px] font-extrabold text-red-200 ring-1 ring-red/40 transition-all hover:bg-red/10 active:scale-[0.99]"
      >
        {copy.cancelLabel}
      </button>
    )
  }

  return (
    <div className="mt-3 rounded-2xl bg-red/[0.07] px-4 py-3.5 ring-1 ring-red/40" role="alertdialog" aria-label={copy.cancelLabel}>
      <p className="text-[13px] font-bold leading-relaxed text-red-100/90">{copy.confirmBody}</p>
      <label htmlFor={`cancel-reason-${bookingId}`} className="mt-2.5 block text-[12px] font-extrabold text-white/70">
        {copy.reasonLabel}
      </label>
      <textarea
        id={`cancel-reason-${bookingId}`}
        suppressHydrationWarning
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder={copy.reasonPlaceholder}
        rows={2}
        maxLength={500}
        className="mt-1.5 w-full resize-none rounded-2xl bg-white/[0.04] px-4 py-3 text-[14px] font-semibold text-white placeholder:text-white/30 focus:outline-none focus-visible:ring-2 focus-visible:ring-red ring-1 ring-white/10"
      />
      {failed && <p role="alert" className="mt-1.5 text-[12px] font-bold text-red-200">{copy.failedLabel}</p>}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          suppressHydrationWarning
          type="button"
          onClick={() => {
            setArmed(false)
            setFailed(false)
          }}
          className="flex min-h-[52px] items-center justify-center rounded-2xl bg-white/[0.06] px-4 text-[14px] font-extrabold text-white ring-1 ring-white/15 transition-all hover:bg-white/[0.1] active:scale-[0.99]"
        >
          {copy.noLabel}
        </button>
        <button
          suppressHydrationWarning
          type="button"
          onClick={cancel}
          disabled={working}
          aria-disabled={working}
          className="flex min-h-[52px] items-center justify-center rounded-2xl bg-red px-4 text-[14px] font-black text-white transition-all hover:brightness-110 active:scale-[0.99] disabled:opacity-60"
        >
          {copy.yesLabel}
        </button>
      </div>
    </div>
  )
}
