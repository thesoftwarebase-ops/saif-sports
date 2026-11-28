'use client'

/*
 * Staff restore-order button: brings a cancelled SALE back in one tap.
 * Every cancelled slot of the order is re-checked on its own (someone
 * may have taken it, the day may be shut, the hour may be gone): the
 * slots that are still free come back, the ones that are gone are
 * skipped and named. Two taps, then the route does the work.
 */

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { authedFetch } from '@/components/lib/authed-fetch'

export interface RestoreOrderCopy {
  restoreLabel: string
  confirmBody: string
  yesLabel: string
  noLabel: string
  doneTitle: string
  takenLabel: string
  closedLabel: string
  elapsedLabel: string
  goneLabel: string
}

export function RestoreOrderButton({
  orderId,
  count,
  copy,
}: {
  orderId: string
  count: number
  copy: RestoreOrderCopy
}) {
  const router = useRouter()
  const [armed, setArmed] = useState(false)
  const [working, setWorking] = useState(false)
  const [failedCode, setFailedCode] = useState<string | null>(null)
  const [done, setDone] = useState(false)

  const failedMessage =
    failedCode === 'taken'
      ? copy.takenLabel
      : failedCode === 'closed'
        ? copy.closedLabel
        : failedCode === 'elapsed'
          ? copy.elapsedLabel
          : failedCode
            ? copy.goneLabel
            : null

  const restore = async () => {
    if (working) return
    setWorking(true)
    setFailedCode(null)
    try {
      const res = await authedFetch('/api/super-admin/bookings/restore-order', {
        method: 'POST',
        session: true,
        body: JSON.stringify({ orderId }),
      })
      if (!res.ok) {
        let code: string | null = null
        try {
          const data = (await res.json()) as { code?: unknown }
          if (typeof data?.code === 'string') code = data.code
        } catch {
          code = null
        }
        setFailedCode(code ?? 'unknown')
        setWorking(false)
        return
      }
      setDone(true)
      setWorking(false)
      router.refresh()
    } catch {
      setFailedCode('unknown')
      setWorking(false)
    }
  }

  if (done) {
    return (
      <p role="status" className="mt-2 rounded-xl bg-emerald-400/[0.08] px-3 py-2 text-[12px] font-bold text-emerald-100 ring-1 ring-emerald-400/25">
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
        className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-white/[0.04] px-4 text-[13px] font-extrabold text-teal-100 ring-1 ring-teal-300/30 transition-all hover:bg-teal-400/10 active:scale-[0.99]"
      >
        {copy.restoreLabel} <span className="tabular-nums">· {count}</span>
      </button>
    )
  }

  return (
    <div className="mt-2 rounded-xl bg-white/[0.03] px-3 py-3 ring-1 ring-teal-300/25" role="alertdialog" aria-label={copy.restoreLabel}>
      <p className="text-[12px] font-bold leading-relaxed text-white/70">{copy.confirmBody}</p>
      {failedMessage && (
        <p role="alert" className="mt-1.5 text-[12px] font-bold text-red-200">
          {failedMessage}
        </p>
      )}
      <div className="mt-2.5 grid grid-cols-2 gap-2">
        <button
          suppressHydrationWarning
          type="button"
          onClick={() => {
            setArmed(false)
            setFailedCode(null)
          }}
          className="flex min-h-[44px] items-center justify-center rounded-xl bg-white/[0.06] px-4 text-[13px] font-extrabold text-white ring-1 ring-white/15 transition-all hover:bg-white/[0.1] active:scale-[0.98]"
        >
          {copy.noLabel}
        </button>
        <button
          suppressHydrationWarning
          type="button"
          onClick={restore}
          disabled={working}
          aria-disabled={working}
          className="flex min-h-[44px] items-center justify-center rounded-xl bg-teal-500/20 px-4 text-[13px] font-black text-teal-100 ring-1 ring-teal-300/40 transition-all hover:bg-teal-500/30 active:scale-[0.98] disabled:opacity-60"
        >
          {copy.yesLabel}
        </button>
      </div>
    </div>
  )
}
