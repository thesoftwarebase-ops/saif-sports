'use client'

/*
 * Staff whole-day controls: cancel the full day (every booking that
 * day becomes Refund done, the day shuts) or revert it back (bookings
 * return to Paid/Pending from their money, the day reopens). Two taps
 * each; the button knows which half the day is in. Past days offer
 * nothing — there is nothing to cancel behind you.
 */

import { useState } from 'react'
import { authedFetch } from '@/components/lib/authed-fetch'

export interface DayCancelCopy {
  cancelLabel: string
  cancelBody: string
  cancelYesLabel: string
  cancelledBanner: string
  cancelDoneTitle: string
  revertLabel: string
  revertBody: string
  revertYesLabel: string
  revertedTitle: string
  skippedLabel: string
  noLabel: string
  note: string
  elapsedLabel: string
  invalidLabel: string
  nothingLabel: string
  busyLabel: string
  retryLabel: string
}

function todayIso() {
  const n = new Date()
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`
}

export function DayCancelControls({
  date,
  dayCancelled,
  copy,
  onChanged,
}: {
  date: string
  dayCancelled: boolean
  copy: DayCancelCopy
  onChanged: (dayCancelled: boolean) => void
}) {
  const [armed, setArmed] = useState<'cancel' | 'revert' | null>(null)
  const [working, setWorking] = useState(false)
  const [failedCode, setFailedCode] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const [skipped, setSkipped] = useState(false)

  const failedMessage =
    failedCode === 'elapsed'
      ? copy.elapsedLabel
      : failedCode === 'invalid'
        ? armed === 'revert'
          ? copy.nothingLabel
          : copy.invalidLabel
        : failedCode === 'slow-down'
          ? copy.busyLabel
          : failedCode
            ? copy.retryLabel
            : null

  if (date < todayIso()) return null

  const run = async (kind: 'cancel' | 'revert') => {
    if (working) return
    setWorking(true)
    setFailedCode(null)
    setSkipped(false)
    try {
      const res = await authedFetch(`/api/super-admin/bookings/day-${kind}`, {
        method: 'POST',
        session: true,
        body: JSON.stringify(kind === 'cancel' ? { date, note: copy.note } : { date }),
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
      const data = (await res.json().catch(() => null)) as { skipped?: unknown } | null
      if (kind === 'revert' && Array.isArray(data?.skipped) && data.skipped.length > 0) {
        setSkipped(true)
      }
      setDone(kind === 'cancel' ? copy.cancelDoneTitle : copy.revertedTitle)
      setArmed(null)
      setWorking(false)
      onChanged(kind === 'cancel')
    } catch {
      setFailedCode('unknown')
      setWorking(false)
    }
  }

  // A cancelled day wears its banner; revert lives beneath it.
  // Fresh results sit on top so the staff sees what just happened.
  if (dayCancelled) {
    return (
      <div className="mt-3 rounded-2xl bg-teal-400/[0.07] px-4 py-3.5 ring-1 ring-teal-300/30" role="alert" aria-label={copy.cancelledBanner}>
        {done && (
          <p role="status" className="mb-2 text-[13px] font-bold text-teal-100/70">{done}</p>
        )}
        <p className="text-[13px] font-extrabold text-teal-100">{copy.cancelledBanner}</p>
        {armed === 'revert' ? (
          <>
            <p className="mt-1 text-[13px] font-bold leading-relaxed text-teal-100/80">{copy.revertBody}</p>
            {failedMessage && <p role="alert" className="mt-1.5 text-[12px] font-bold text-red-200">{failedMessage}</p>}
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                suppressHydrationWarning
                type="button"
                onClick={() => {
                  setArmed(null)
                  setFailedCode(null)
                }}
                className="flex min-h-[52px] items-center justify-center rounded-2xl bg-white/[0.06] px-4 text-[14px] font-extrabold text-white ring-1 ring-white/15 transition-all hover:bg-white/[0.1] active:scale-[0.99]"
              >
                {copy.noLabel}
              </button>
              <button
                suppressHydrationWarning
                type="button"
                onClick={() => run('revert')}
                disabled={working}
                aria-disabled={working}
                className="flex min-h-[52px] items-center justify-center rounded-2xl bg-teal-400 px-4 text-[14px] font-black text-[#06281f] transition-all hover:brightness-110 active:scale-[0.99] disabled:opacity-60"
              >
                {copy.revertYesLabel}
              </button>
            </div>
          </>
        ) : (
          <button
            suppressHydrationWarning
            type="button"
            onClick={() => {
              setArmed('revert')
              setDone(null)
            }}
            className="mt-2.5 flex min-h-[52px] w-full items-center justify-center rounded-2xl bg-teal-400/10 px-5 text-[14px] font-extrabold text-teal-100 ring-1 ring-teal-300/40 transition-all hover:bg-teal-400/20 active:scale-[0.99]"
          >
            {copy.revertLabel}
          </button>
        )}
      </div>
    )
  }

  if (armed === 'cancel') {
    return (
      <div className="mt-3 rounded-2xl bg-red/[0.07] px-4 py-3.5 ring-1 ring-red/40" role="alertdialog" aria-label={copy.cancelLabel}>
        <p className="text-[13px] font-bold leading-relaxed text-red-100/90">{copy.cancelBody}</p>
        {failedMessage && <p role="alert" className="mt-1.5 text-[12px] font-bold text-red-200">{failedMessage}</p>}
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            suppressHydrationWarning
            type="button"
            onClick={() => {
              setArmed(null)
              setFailedCode(null)
            }}
            className="flex min-h-[52px] items-center justify-center rounded-2xl bg-white/[0.06] px-4 text-[14px] font-extrabold text-white ring-1 ring-white/15 transition-all hover:bg-white/[0.1] active:scale-[0.99]"
          >
            {copy.noLabel}
          </button>
          <button
            suppressHydrationWarning
            type="button"
            onClick={() => run('cancel')}
            disabled={working}
            aria-disabled={working}
            className="flex min-h-[52px] items-center justify-center rounded-2xl bg-red px-4 text-[14px] font-black text-white transition-all hover:brightness-110 active:scale-[0.99] disabled:opacity-60"
          >
            {copy.cancelYesLabel}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="mt-3">
      {(done || skipped) && (
        <p role="status" className="mb-2 rounded-2xl bg-white/[0.03] px-4 py-2.5 text-[13px] font-bold text-white/60 ring-1 ring-white/10">
          {skipped ? copy.skippedLabel : done}
        </p>
      )}
      <button
        suppressHydrationWarning
        type="button"
        onClick={() => setArmed('cancel')}
        className="flex min-h-[52px] w-full items-center justify-center rounded-2xl bg-red/[0.08] px-5 text-[14px] font-extrabold text-red-200 ring-1 ring-red/40 transition-all hover:bg-red/15 active:scale-[0.99]"
      >
        {copy.cancelLabel}
      </button>
    </div>
  )
}
