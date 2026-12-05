'use client'

/*
 * Razorpay Checkout loader + success verifier (browser only).
 *
 * The script is fetched once and reused. The success callback returns the
 * three signed fields; they go straight to /api/payments/verify, which
 * proves the payment with the server-side key secret. Nothing secret is
 * ever put in this file or in the client props — only the public key id.
 */

import { authedFetch } from '@/components/lib/authed-fetch'

export interface PaymentCheckoutConfig {
  provider: 'mock' | 'razorpay'
  keyId: string
}

export interface RazorpayCheckoutOrder {
  id: string
  amount: number
  currency: string
}

export interface RazorpaySuccessResponse {
  razorpay_order_id: string
  razorpay_payment_id: string
  razorpay_signature: string
}

interface RazorpayFailureResponse {
  error?: {
    code?: string
    description?: string
    reason?: string
    metadata?: { order_id?: string; payment_id?: string }
  }
}

interface RazorpayOptions {
  key: string
  amount: number
  currency: string
  name: string
  description?: string
  order_id: string
  callback_url?: string
  handler: (response: RazorpaySuccessResponse) => void
  prefill?: { name?: string; contact?: string; email?: string }
  notes?: Record<string, string>
  theme?: { color?: string }
  config?: {
    display: {
      hide?: Array<{ method: string; flows?: string[] }>
    }
  }
  modal?: { ondismiss?: () => void; escape?: boolean; backdropclose?: boolean }
}

interface RazorpayInstance {
  open: () => void
  close: () => void
  on: (event: 'payment.failed', handler: (response: RazorpayFailureResponse) => void) => void
}

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => RazorpayInstance
  }
}

const SCRIPT_SRC = 'https://checkout.razorpay.com/v1/checkout.js'
let scriptPromise: Promise<void> | null = null

export function loadRazorpayCheckout(): Promise<void> {
  if (typeof window === 'undefined') return Promise.reject(new Error('browser-only'))
  if (window.Razorpay) return Promise.resolve()
  if (scriptPromise) return scriptPromise

  scriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-razorpay-checkout]')
    const script = existing ?? document.createElement('script')
    let timer = 0

    const cleanup = () => {
      script.removeEventListener('load', onLoad)
      script.removeEventListener('error', onError)
      window.clearTimeout(timer)
    }
    const onLoad = () => {
      cleanup()
      if (window.Razorpay) {
        resolve()
        return
      }
      scriptPromise = null
      reject(new Error('checkout-unavailable'))
    }
    const onError = () => {
      cleanup()
      scriptPromise = null
      reject(new Error('checkout-load-failed'))
    }

    script.addEventListener('load', onLoad)
    script.addEventListener('error', onError)
    timer = window.setTimeout(() => {
      cleanup()
      scriptPromise = null
      reject(new Error('checkout-timeout'))
    }, 15000)

    if (!existing) {
      script.src = SCRIPT_SRC
      script.async = true
      script.dataset.razorpayCheckout = 'true'
      document.body.appendChild(script)
    }
  })

  return scriptPromise
}

export async function openRazorpayCheckout({
  keyId,
  brandName,
  order,
  description,
  player,
  signal,
  onSuccess,
  onFailure,
  onDismiss,
}: {
  keyId: string
  brandName: string
  order: RazorpayCheckoutOrder
  description?: string
  player?: { name?: string; phone?: string }
  signal?: AbortSignal
  onSuccess: (response: RazorpaySuccessResponse) => void
  onFailure?: (response: RazorpayFailureResponse) => void
  onDismiss?: () => void
}): Promise<{ close: () => void } | null> {
  if (!keyId) throw new Error('missing-key')
  await loadRazorpayCheckout()
  if (signal?.aborted) return null
  const Razorpay = window.Razorpay
  if (!Razorpay) throw new Error('checkout-unavailable')

  // Razorpay may fire dismiss after a successful handler. Keep the success
  // terminal so a late dismiss can never overwrite the paid state.
  let settled = false
  const checkout = new Razorpay({
    key: keyId,
    amount: order.amount,
    currency: order.currency,
    name: brandName,
    description,
    order_id: order.id,
    callback_url: `${window.location.origin}/api/payments/callback`,
    handler: (response) => {
      settled = true
      onSuccess(response)
    },
    prefill: {
      ...(player?.name ? { name: player.name } : {}),
      ...(player?.phone ? { contact: player.phone } : {}),
    },
    notes: { orderId: order.id },
    theme: { color: '#dc2626' },
    // Razorpay test-mode QR encodes a sandbox VPA that real UPI apps reject.
    // Hide only the QR flow for test keys; live keys keep the real UPI QR.
    ...(keyId.startsWith('rzp_test_')
      ? { config: { display: { hide: [{ method: 'upi', flows: ['qr'] }] } } }
      : {}),
    modal: {
      ondismiss: () => {
        if (!settled) onDismiss?.()
      },
    },
  })

  checkout.on('payment.failed', (response) => {
    if (!settled) onFailure?.(response)
  })
  if (signal?.aborted) return null
  checkout.open()
  return { close: () => checkout.close() }
}

/**
 * Pull fallback. Safe to call repeatedly: the server asks Razorpay for the
 * order's payments and only applies an already-captured one, idempotently.
 */
export async function reconcileRazorpayOrder(orderId: string): Promise<{
  ok: boolean
  status: 'captured' | 'pending' | 'none'
  code?: string
  applied?: number
}> {
  try {
    const res = await authedFetch('/api/payments/reconcile', {
      method: 'POST',
      session: true,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderId }),
    })
    const data = (await res.json().catch(() => null)) as
      | { ok?: boolean; status?: string; code?: string; applied?: number }
      | null
    if (res.ok && data?.ok === true && (data.status === 'captured' || data.status === 'pending')) {
      return {
        ok: true,
        status: data.status,
        applied: typeof data.applied === 'number' ? data.applied : undefined,
      }
    }
    return {
      ok: false,
      status: 'none',
      code: typeof data?.code === 'string' ? data.code : undefined,
    }
  } catch {
    return { ok: false, status: 'none' }
  }
}

export async function verifyRazorpayCheckout(response: RazorpaySuccessResponse): Promise<{
  ok: boolean
  status: number
  code?: string
  applied?: number
}> {
  const res = await authedFetch('/api/payments/verify', {
    method: 'POST',
    session: true,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(response),
  })
  const data = (await res.json().catch(() => null)) as
    | { ok?: boolean; code?: string; applied?: number; status?: string }
    | null
  return {
    ok: res.ok,
    status: res.status,
    code: typeof data?.code === 'string' ? data.code : undefined,
    applied: typeof data?.applied === 'number' ? data.applied : undefined,
  }
}
