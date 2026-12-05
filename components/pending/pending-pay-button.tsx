'use client'

/*
 * Pending pay button: settles one order's remaining balance.
 * One tap mints a balance order. Mock mode settles it through
 * mock-capture in dev; Razorpay mode opens Checkout and verifies the
 * signed handoff. A network drop after payment retries verification,
 * never a second charge.
 */

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { authedFetch } from '@/components/lib/authed-fetch'
import {
  openRazorpayCheckout,
  reconcileRazorpayOrder,
  verifyRazorpayCheckout,
  type PaymentCheckoutConfig,
  type RazorpaySuccessResponse,
} from '@/components/lib/razorpay-checkout'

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
  payment,
  checkoutName,
  player,
  copy,
}: {
  bookingId?: string
  orderId?: string
  amountPaise: number
  dev: boolean
  payment: PaymentCheckoutConfig
  checkoutName: string
  player?: { name?: string; phone?: string }
  copy: PendingPayCopy
}) {
  const router = useRouter()
  const [state, setState] = useState<'idle' | 'working' | 'ordered' | 'failed' | 'payfailed'>('idle')
  const [createdOrderId, setCreatedOrderId] = useState<string | null>(null)
  const [pendingVerify, setPendingVerify] = useState<RazorpaySuccessResponse | null>(null)
  const inr = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN')}`

  useEffect(() => {
    if (payment.provider !== 'razorpay' || !createdOrderId) return
    let live = true
    let timer: ReturnType<typeof setTimeout> | null = null
    const deadline = Date.now() + 5 * 60 * 1000
    const tick = async () => {
      if (!live) return
      const outcome = await reconcileRazorpayOrder(createdOrderId)
      if (!live) return
      if (outcome.ok && outcome.status === 'captured') {
        setPendingVerify(null)
        router.refresh()
        return
      }
      if (outcome.ok && outcome.code) {
        setState('failed')
        return
      }
      if (Date.now() >= deadline) return
      timer = setTimeout(tick, 7000)
    }
    timer = setTimeout(tick, 5000)
    return () => {
      live = false
      if (timer) clearTimeout(timer)
    }
  }, [payment.provider, createdOrderId, router])

  const verify = async (response: RazorpaySuccessResponse) => {
    setState('working')
    try {
      const result = await verifyRazorpayCheckout(response)
      if (!result.ok || result.code) {
        // A coded success means money was captured but the order could not
        // be confirmed; keep verification, never re-open Checkout.
        setPendingVerify(response)
        setState('failed')
        return
      }
      setPendingVerify(null)
      router.refresh()
    } catch {
      setPendingVerify(response)
      setState('failed')
    }
  }

  const launch = async (order: { id: string; amount: number; currency: string }) => {
    setState('working')
    try {
      await openRazorpayCheckout({
        keyId: payment.keyId,
        brandName: checkoutName,
        order,
        description: copy.payNowLabel,
        player,
        onSuccess: (response) => {
          void verify(response)
        },
        onFailure: () => {
          setState('idle')
        },
        onDismiss: () => {
          setState('idle')
        },
      })
    } catch {
      setState('failed')
    }
  }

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
      if (payment.provider === 'razorpay') {
        const amount =
          typeof data.order.amount === 'number'
            ? data.order.amount
            : typeof data.due === 'number'
              ? data.due
              : amountPaise
        const currency = typeof data.order.currency === 'string' ? data.order.currency : 'INR'
        await launch({ id, amount, currency })
        return
      }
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

  const retry = () => {
    if (pendingVerify) {
      void verify(pendingVerify)
      return
    }
    setState('idle')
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
            onClick={retry}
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
          onClick={pendingVerify ? retry : pay}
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
