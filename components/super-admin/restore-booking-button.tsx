'use client'

/*
 * Staff restore button: brings a cancelled booking back, but only
 * while its slot is still free (someone else may have taken it, the
 * day may be shut, the hour may be gone). Two taps; the route refuses
 * with the exact reason when the slot is gone.
 */

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { authedFetch } from '@/components/lib/authed-fetch'

export interface RestoreCopy {
  restoreLabel: string
  confirmBody: string
  yesLabel: string
  noLabel: string
  doneTitle: string
  failedLabel: string
}

export function RestoreBookingButton({
  bookingId,
  copy,
}: {
  bookingId: string
  copy: RestoreCopy
}) {
  const router = useRouter()
  const [armed, setArmed] = useState(false)
  const [working, setWorking] = useState(false)
  const [failed, setFailed] = useState(false)
  const [done, setDone] = useState(false)

  const restore = async () => {
    if (working) return
    setWorking(true)
    setFailed(false)
    try {
      const res = await authedFetch('/api/super-admin/bookings/restore', {
        method: 'POST',
        session: true,
        body: JSON.stringify({ bookingId }),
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
        className="mt-3 flex min-h-[52px] w-full items-center justify-center rounded-2xl bg-emerald-500/10 px-5 text-[14px] font-extrabold text-emerald-200 ring-1 ring-emerald-400/40 transition-all hover:bg-emerald-500/20 active:scale-[0.99]"
      >
        {copy.restoreLabel}
      </button>
    )
  }

  return (
    <div className="mt-3 rounded-2xl bg-emerald-500/[0.07] px-4 py-3.5 ring-1 ring-emerald-400/40" role="alertdialog" aria-label={copy.restoreLabel}>
      <p className="text-[13px] font-bold leading-relaxed text-emerald-100/90">{copy.confirmBody}</p>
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
          onClick={restore}
          disabled={working}
          aria-disabled={working}
          className="flex min-h-[52px] items-center justify-center rounded-2xl bg-emerald-500 px-4 text-[14px] font-black text-white transition-all hover:brightness-110 active:scale-[0.99] disabled:opacity-60"
        >
          {copy.yesLabel}
        </button>
      </div>
    </div>
  )
}
