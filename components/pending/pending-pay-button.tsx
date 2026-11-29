'use client'

/*
 * Pending pay button: settles one booking's remaining balance.
 * One tap mints a balance order; in dev the same tap settles it through
 * mock-capture (same applyCapture path as the sheet). Outside dev the
 * order waits for the gateway webhook. No new copy — every word is a
 * reused dashboard string passed in from the server page.
 */

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { authedFetch } from '@/components/lib/authed-fetch'

interface PendingPayCopy {
  payNowLabel: string
  payOrderLabel: string
  payDoneLabel: string
  payFailedLabel: string
  retryLabel: string
  payPaymentFailedLabel: string
}

export function PendingPayButton({
  bookingId,
  orderId,
  amountPaise,
  dev,
  copy,
}: {
  bookingId?: string
  orderId?: string
  amountPaise: number
  dev: boolean
  copy: PendingPayCopy
}) {
  const router = useRouter()
  const [state, setState] = useState<'idle' | 'working' | 'ordered' | 'failed' | 'payfailed'>('idle')
  const [createdOrderId, setCreatedOrderId] = useState<string | null>(null)
  const inr = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN')}`

  const pay = async () => {
    if (state === 'working') return
    setState('working')
    try {
      const res = await authedFetch('/api/payments/balance', {
        method: 'POST',
        session: true,
        body: JSON.stringify(orderId ? { orderId } : { bookingId }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.order?.id) {
        setState('failed')
        return
      }
      const id = data.order.id as string
      setCreatedOrderId(id)
      if (!dev) {
        setState('ordered')
        return
      }
      const cap = await authedFetch('/api/payments/mock-capture', {
        method: 'POST',
        session: true,
        body: JSON.stringify({ orderId: id, outcome: 'captured' }),
      })
      if (!cap.ok) {
        setState('payfailed')
        return
      }
      router.refresh()
    } catch {
      setState('failed')
    }
  }

  if (state === 'ordered') {
    return (
      <>
        <p className="mt-3 rounded-2xl bg-white/[0.03] px-4 py-2.5 text-[13px] font-bold text-white/70 ring-1 ring-white/10">
          {copy.payOrderLabel}: <span className="font-mono">{createdOrderId}</span>
        </p>
        <p className="mt-2 text-[13px] font-semibold leading-relaxed text-white/60">{copy.payDoneLabel}</p>
      </>
    )
  }

  return (
    <>
      {(state === 'failed' || state === 'payfailed') && (
        <p role="alert" className="mt-3 rounded-2xl bg-red/10 px-4 py-2.5 text-[13px] font-bold text-red-200 ring-1 ring-red/40">
          {state === 'payfailed' ? copy.payPaymentFailedLabel : copy.payFailedLabel}{' '}
          <button
            suppressHydrationWarning
            type="button"
            onClick={() => setState('idle')}
            className="underline underline-offset-2"
          >
            {copy.retryLabel}
          </button>
        </p>
      )}
      {state !== 'payfailed' && (
        <button
          suppressHydrationWarning
          type="button"
          onClick={pay}
          disabled={state === 'working'}
          aria-disabled={state === 'working'}
          aria-busy={state === 'working'}
          className="mt-3 flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-2xl bg-red px-5 text-[15px] font-black tracking-tight text-white shadow-[0_10px_35px_rgba(220,38,38,0.5)] transition-all hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 active:scale-[0.99] disabled:opacity-70"
        >
          {state === 'working' && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />}
          <span>{copy.payNowLabel}</span>
          <span className="tabular-nums">{inr(amountPaise)}</span>
        </button>
      )}
    </>
  )
}
