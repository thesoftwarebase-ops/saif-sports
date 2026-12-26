'use client'

/*
 * Player booking screen: back header, date strip, then per-court
 * timelines in 3-hour rows with grid/list views and tap-to-pick.
 * Only free blocks pick; held/booked/past/closed sit dead with
 * their state. Picks gather in a sticky bar with the running total.
 * Every word arrives via props — nothing hardcoded.
 */

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Check, Loader2, X } from 'lucide-react'
import { authedFetch } from '@/components/lib/authed-fetch'
import {
  openRazorpayCheckout,
  reconcileRazorpayOrder,
  verifyRazorpayCheckout,
  type PaymentCheckoutConfig,
  type RazorpaySuccessResponse,
} from '@/components/lib/razorpay-checkout'
import { startRouteLoader, stopRouteLoader } from '@/components/nav/route-loader'
import { quoteForSlots } from '@/lib/pricing'
import { bookingLandingTarget } from '@/lib/booking-landing.js'
import { venueMinutes, venueToday } from '@/lib/venue-time.js'

export interface BookingDay {
  date: string
  closed: boolean
  note: string | null
}

export interface BookingScreenCopy {
  backLabel: string
  pickDateLabel: string
  pickSlotLabel: string
  peakLabel: string
  popupCloseLabel: string
  twilightLabel: string
  morningLabel: string
  noonLabel: string
  eveningLabel: string
  heldLabel: string
  bookedLabel: string
  pickedLabel: string
  clearLabel: string
  specialLabel: string
  noSlotsLabel: string
  nextDayLabel: string
  payOpenLabel: string
  payTitle: string
  payHelp: string
  payAdvanceLabel: string
  payAdvanceHint: string
  payFullLabel: string
  payFullHint: string
  payTotalLabel: string
  payNowLabel: string
  payCloseLabel: string
  payFailedLabel: string
  payOrderLabel: string
  payDoneLabel: string
  payTestLabel: string
  payMarkPaidLabel: string
  payMarkFailedLabel: string
  payPaidLabel: string
  payPaymentFailedLabel: string
  payTakenLabel: string
  payElapsedLabel: string
  payCancelLabel: string
  payCancellingLabel: string
  payCancelFailedLabel: string
  payProcessingLabel: string
  payTestModeHint: string
  payBalanceLabel: string
  payUnpaidTitle: string
  payHoldLeftPost: string
  payHoldExpiredTitle: string
  payHoldExpiredBody: string
  expiryMinutes: number
  loadFailedLabel: string
  retryLabel: string
  loadingLabel: string
  closedLabel: string
}

interface AvailSlot {
  start: string
  end: string
  pricePaise: number
  peak: boolean
  special: boolean
  status: 'free' | 'held' | 'booked' | 'past' | 'closed'
  note: string | null
  mine: boolean
  orderId: string | null
  holdExpiresAt: string | null
  holdMode: 'advance' | 'full' | null
}

interface AvailCourt {
  id: string
  name: string
  slotLengthMinutes: number
  advancePercent: number
  slots: AvailSlot[]
}

function fmtDay(iso: string) {
  const [y, m, d] = iso.split('-').map(Number)
  const dt = new Date(y!, m! - 1, d!)
  return {
    wd: dt.toLocaleDateString('en-GB', { weekday: 'short' }),
    day: String(dt.getDate()),
    mon: dt.toLocaleDateString('en-GB', { month: 'short' }),
  }
}

const nowMs = () => Date.now()

function toMin(t: string) {
  const [h, m] = t.split(':').map(Number)
  return h! * 60 + m!
}

function to12h(t: string) {
  const [h, m] = t.split(':').map(Number)
  const ap = h! >= 12 ? 'PM' : 'AM'
  const hh = h! % 12 === 0 ? 12 : h! % 12
  return `${hh} ${ap}`
}

function fmtT(t: string) {
  const [h, m] = t.split(':').map(Number)
  const ap = h! >= 12 ? 'PM' : 'AM'
  const hh = h! % 12 === 0 ? 12 : h! % 12
  return { text: `${hh}:${String(m).padStart(2, '0')}`, ap }
}

function fmtRange(start: string, end: string) {
  const a = fmtT(start)
  const b = fmtT(end)
  if (a.ap === b.ap) return `${a.text} – ${b.text} ${b.ap}`
  return `${a.text} ${a.ap} – ${b.text} ${b.ap}`
}

function nowLabel() {
  const mins = venueMinutes()
  return to12h(
    `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`,
  )
}

function isToday(iso: string) {
  return iso === venueToday()
}

export function BookingScreen({
  sport,
  days,
  copy,
  dev,
  payment,
  checkoutName,
  player,
}: {
  sport: { slug: string; name: string }
  days: BookingDay[]
  copy: BookingScreenCopy
  dev: boolean
  payment: PaymentCheckoutConfig
  checkoutName: string
  player?: { name?: string; phone?: string }
}) {
  const firstOpen = days.find((d) => !d.closed) ?? days[0]
  const [date, setDate] = useState(firstOpen?.date ?? '')
  const [courts, setCourts] = useState<AvailCourt[] | null>(null)
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const [picked, setPicked] = useState<string[]>([])
  const [part, setPart] = useState<'twilight' | 'morning' | 'noon' | 'evening' | null>(null)
  const [info, setInfo] = useState<{ courtName: string; start: string; end: string; price: number; status: string; note: string | null } | null>(null)
  const [payOpen, setPayOpen] = useState(false)
  const [payMode, setPayMode] = useState<'advance' | 'full' | null>(null)
  const [ordering, setOrdering] = useState(false)
  const [orderFailed, setOrderFailed] = useState(false)
  const [orderId, setOrderId] = useState<string | null>(null)
  const [orderTarget, setOrderTarget] = useState<string | null>(null)
  const [holdExpiry, setHoldExpiry] = useState<number | null>(null)
  const [nowTick, setNowTick] = useState(() => Date.now())
  const [payStatus, setPayStatus] = useState<'created' | 'captured' | 'failed' | null>(null)
  const [capturing, setCapturing] = useState(false)
  const [captureFailed, setCaptureFailed] = useState(false)
  const [taken, setTaken] = useState(false)
  const [checkoutBusy, setCheckoutBusy] = useState(false)
  const [checkoutFailed, setCheckoutFailed] = useState(false)
  const [pendingVerify, setPendingVerify] = useState<RazorpaySuccessResponse | null>(null)
  const [orderAmountPaise, setOrderAmountPaise] = useState<number | null>(null)
  const [orderCurrency, setOrderCurrency] = useState('INR')
  const [cancelling, setCancelling] = useState(false)
  const [cancelFailed, setCancelFailed] = useState(false)
  const [payProcessing, setPayProcessing] = useState(false)
  const [elapsed, setElapsed] = useState(false)

  // If Checkout disappears without firing ondismiss (back button, iframe
  // teardown), do not leave Cancel payment disabled forever.
  useEffect(() => {
    if (!checkoutBusy) return
    const timer = setInterval(() => {
      if (!document.querySelector('iframe[src*="razorpay"]')) setCheckoutBusy(false)
    }, 1000)
    return () => clearInterval(timer)
  }, [checkoutBusy])

  useEffect(() => {
    if (!orderId || payStatus === 'captured') return
    const t = setInterval(() => setNowTick(Date.now()), 1000)
    return () => clearInterval(t)
  }, [orderId, payStatus])

  const holdLeftMs = holdExpiry !== null && orderId !== null && payStatus !== 'captured' ? holdExpiry - nowTick : null
  const holdExpired = holdLeftMs !== null && holdLeftMs <= 0
  const holdUrgent = holdLeftMs !== null && holdLeftMs > 0 && holdLeftMs < 60000
  const fmtLeft = (ms: number) => {
    const s = Math.max(0, Math.ceil(ms / 1000))
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
  }
  const router = useRouter()
  const rails = useRef(new Map<string, HTMLDivElement | null>())
  const ticking = useRef(false)
  const checkoutAbort = useRef<AbortController | null>(null)
  const checkoutHandle = useRef<{ close: () => void } | null>(null)
  const cancellingRef = useRef(false)
  const expiredOrderRef = useRef<string | null>(null)

  const abortCheckout = () => {
    checkoutAbort.current?.abort()
    checkoutAbort.current = null
    try {
      checkoutHandle.current?.close()
    } catch {
      // The gateway may already be closed; nothing else to do.
    }
    checkoutHandle.current = null
    setCheckoutBusy(false)
  }

  useEffect(() => {
    return () => {
      checkoutAbort.current?.abort()
      try {
        checkoutHandle.current?.close()
      } catch {
        // Ignore teardown races.
      }
    }
  }, [])

  const PARTS = [
    { id: 'twilight', from: 0, to: 6 },
    { id: 'morning', from: 6, to: 12 },
    { id: 'noon', from: 12, to: 17 },
    { id: 'evening', from: 17, to: 24 },
  ] as const

  const partLabel: Record<string, string> = {
    twilight: copy.twilightLabel,
    morning: copy.morningLabel,
    noon: copy.noonLabel,
    evening: copy.eveningLabel,
  }

  const partOf = (startMin: number) =>
    PARTS.find((p) => startMin >= p.from * 60 && startMin < p.to * 60)?.id ?? 'evening'

  const presentParts = (() => {
    const seen: string[] = []
    for (const c of courts ?? []) {
      for (const s of c.slots) {
        const p = partOf(toMin(s.start))
        if (!seen.includes(p)) seen.push(p)
      }
    }
    return PARTS.map((p) => p.id).filter((id) => seen.includes(id as string))
  })()

  const activePart = (() => {
    if (part && presentParts.includes(part)) return part
    const n = venueMinutes()
    const nowP = partOf(n)
    return presentParts.includes(nowP) ? nowP : (presentParts[0] ?? 'evening')
  })()

  useEffect(() => {
    if (!date) return
    let live = true
    const run = async () => {
      setFailed(false)
      setLoading(true)
      try {
        const res = await authedFetch(
          `/api/availability?sport=${encodeURIComponent(sport.slug)}&date=${date}`,
          { session: true },
        )
        if (!live) return
        if (!res.ok) {
          setFailed(true)
          setCourts(null)
          setLoading(false)
          return
        }
        const data = await res.json()
        setCourts(data.courts ?? [])
        setLoading(false)
      } catch {
        if (!live) return
        setFailed(true)
        setCourts(null)
        setLoading(false)
      }
    }
    run()
    return () => {
      live = false
    }
  }, [sport.slug, date, reloadKey])

  // Slots age while the page stays open. Refresh the board once a minute
  // while the pay sheet is closed so a just-elapsed block stops looking free.
  useEffect(() => {
    if (!date || payOpen) return
    const t = setInterval(() => setReloadKey((k) => k + 1), 60000)
    return () => clearInterval(t)
  }, [date, payOpen])

  const inr = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN')}`

  const onRailScroll = (e: { currentTarget: HTMLDivElement }) => {
    if (ticking.current) return
    ticking.current = true
    requestAnimationFrame(() => {
      ticking.current = false
      try {
        const el = e.currentTarget
        const rail = el.getBoundingClientRect()
        const center = rail.left + rail.width / 2
        const kids = el.querySelectorAll('[data-bstart]')
        for (const k of Array.from(kids)) {
          const r = (k as HTMLElement).getBoundingClientRect()
          if (center >= r.left && center < r.right) {
            const bstart = (k as HTMLElement).dataset.bstart ?? '12:00'
            const p = partOf(toMin(bstart))
            setPart((prev) => (prev === p ? prev : (p as typeof part)))
            break
          }
        }
      } catch {
        // Spy is decoration; rails scroll by hand regardless.
      }
    })
  }

  const jumpToPart = (id: 'twilight' | 'morning' | 'noon' | 'evening') => {
    setPart(id)
    try {
      for (const el of rails.current.values()) {
        if (!el) continue
        const rail = el.getBoundingClientRect()
        const kids = el.querySelectorAll('[data-bstart]')
        for (const k of Array.from(kids)) {
          const h = k as HTMLElement
          if (partOf(toMin(h.dataset.bstart ?? '12:00')) === id) {
            const r = h.getBoundingClientRect()
            el.scrollTo({ left: el.scrollLeft + (r.left - rail.left) - 16, behavior: 'smooth' })
            break
          }
        }
      }
    } catch {
      // Chips still mark the part; rails scroll by hand regardless.
    }
  }

  const togglePick = (courtId: string, start: string) => {
    const key = `${courtId}|${start}`
    setPicked((p) => (p.includes(key) ? p.filter((k) => k !== key) : [...p, key]))
  }

  const pickedSlots = (courts ?? []).flatMap((c) =>
    c.slots
      .filter((s) => picked.includes(`${c.id}|${s.start}`))
      .map((s) => ({ ...s, courtId: c.id, courtName: c.name, advancePercent: c.advancePercent ?? 0 })),
  )
  const quote = quoteForSlots(pickedSlots.map((s) => ({ pricePaise: s.pricePaise, advancePercent: s.advancePercent })))
  const total = quote.totalPaise
  const advance = quote.advancePaise
  const dueNow = payMode === null ? 0 : payMode === 'advance' ? advance : total
  const dayFmt = date ? fmtDay(date) : null
  const rangeStr =
    pickedSlots.length > 0
      ? fmtRange(
          pickedSlots.map((s) => s.start).sort()[0]!,
          pickedSlots.map((s) => s.end).sort()[pickedSlots.length - 1]!,
        )
      : ''

  const openPay = () => {
    abortCheckout()
    setOrderFailed(false)
    setTaken(false)
    setPayMode(null)
    setOrderId(null)
    setOrderTarget(null)
    setHoldExpiry(null)
    setNowTick(nowMs())
    setOrdering(false)
    setPayStatus(null)
    setCaptureFailed(false)
    setCapturing(false)
    setCheckoutBusy(false)
    setCheckoutFailed(false)
    setPendingVerify(null)
    setOrderAmountPaise(null)
    setOrderCurrency('INR')
    setCancelling(false)
    setCancelFailed(false)
    setPayProcessing(false)
    setElapsed(false)
    setPayOpen(true)
  }

  const resumePay = (orderId: string) => {
    abortCheckout()
    // Your own hold survived the sheet closing - reopen payment on the
    // live order instead of minting a second reserve on the same slots.
    const keys: string[] = []
    const lines: Array<{ pricePaise: number; advancePercent: number }> = []
    let mode: 'advance' | 'full' = 'advance'
    let expiry: number | null = null
    for (const c of courts ?? []) {
      for (const s of c.slots) {
        if (s.orderId === orderId) {
          keys.push(`${c.id}|${s.start}`)
          lines.push({ pricePaise: s.pricePaise, advancePercent: c.advancePercent ?? 0 })
          if (s.holdMode) mode = s.holdMode
          if (s.holdExpiresAt) {
            const t = new Date(s.holdExpiresAt).getTime()
            if (Number.isFinite(t)) expiry = t
          }
        }
      }
    }
    if (keys.length === 0) return
    const resumed = quoteForSlots(lines)
    setPicked(keys)
    setPayMode(mode)
    setOrderFailed(false)
    setTaken(false)
    setOrderId(orderId)
    setOrderTarget(
      bookingLandingTarget({
        mode,
        totalPaise: resumed.totalPaise,
        advancePaise: resumed.advancePaise,
        orderId,
      }),
    )
    setOrderAmountPaise(mode === 'advance' ? resumed.advancePaise : resumed.totalPaise)
    setOrderCurrency('INR')
    setHoldExpiry(expiry)
    setPayStatus('created')
    setCaptureFailed(false)
    setCapturing(false)
    setCheckoutBusy(false)
    setCheckoutFailed(false)
    setPendingVerify(null)
    setCancelling(false)
    setCancelFailed(false)
    setPayProcessing(false)
    setElapsed(false)
    setOrdering(false)
    setPayOpen(true)
  }

  const cancelOrder = async (targetOrderId: string, opts: { silent?: boolean } = {}) => {
    if (!targetOrderId || cancellingRef.current) return
    cancellingRef.current = true
    abortCheckout()
    setCancelling(true)
    setCancelFailed(false)
    try {
      const res = await authedFetch('/api/payments/cancel', {
        method: 'POST',
        session: true,
        body: JSON.stringify({ orderId: targetOrderId }),
      })
      const data = await res.json().catch(() => null)
      if (data?.code === 'paid') {
        setPayStatus('captured')
        setReloadKey((k) => k + 1)
        return
      }
      if (data?.code === 'processing') {
        setPayProcessing(true)
        return
      }
      if (!res.ok) {
        if (!opts.silent) setCancelFailed(true)
        return
      }
      setPicked([])
      setTaken(false)
      setElapsed(false)
      setPayMode(null)
      setOrderId(null)
      setOrderTarget(null)
      setHoldExpiry(null)
      setPayStatus(null)
      setCheckoutBusy(false)
      setCheckoutFailed(false)
      setPendingVerify(null)
      setOrderFailed(false)
      setPayProcessing(false)
      setReloadKey((k) => k + 1)
      setPayOpen(false)
    } catch {
      if (!opts.silent) setCancelFailed(true)
    } finally {
      cancellingRef.current = false
      setCancelling(false)
    }
  }

  const cancelPayment = () => {
    if (!orderId) return
    void cancelOrder(orderId)
  }

  // The hold timer is also a cancellation deadline. Mark the intent
  // abandoned server-side so a late capture cannot book an expired slot.
  useEffect(() => {
    if (!orderId || payStatus !== 'created' || !holdExpired || payProcessing) return
    if (expiredOrderRef.current === orderId) return
    expiredOrderRef.current = orderId
    void cancelOrder(orderId, { silent: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- cancelOrder is stable for this order id
  }, [holdExpired, orderId, payStatus, payProcessing])

  const closePay = () => {
    abortCheckout()
    if (orderId !== null && payStatus === 'created') {
      void cancelPayment()
      return
    }
    if (orderId !== null || taken) {
      setPicked([])
      setTaken(false)
      setPayMode(null)
      setReloadKey((k) => k + 1)
    }
    setHoldExpiry(null)
    setCheckoutBusy(false)
    setCheckoutFailed(false)
    setPendingVerify(null)
    setPayOpen(false)
  }

  const capture = async (outcome: 'captured' | 'failed') => {
    if (capturing || !orderId || holdExpired) return
    setCapturing(true)
    setCaptureFailed(false)
    try {
      const res = await authedFetch('/api/payments/mock-capture', {
        method: 'POST',
        session: true,
        body: JSON.stringify({ orderId, outcome }),
      })
      if (!res.ok) {
        setCaptureFailed(true)
        setCapturing(false)
        return
      }
      setPayStatus(outcome)
      setReloadKey((k) => k + 1)
      setCapturing(false)
    } catch {
      setCaptureFailed(true)
      setCapturing(false)
    }
  }

  const verifyPayment = async (response: RazorpaySuccessResponse) => {
    setCapturing(true)
    setCaptureFailed(false)
    // The loader covers the real wait: server verification, then the landing.
    startRouteLoader()
    try {
      const result = await verifyRazorpayCheckout(response)
      if (!result.ok || result.code) {
        stopRouteLoader()
        if (result.ok) {
          // Money captured, but the slot was lost before confirmation.
          // The server audited a manual refund; never ask for a re-pay.
          setTaken(true)
          setPayStatus('failed')
          setReloadKey((k) => k + 1)
        } else {
          setPendingVerify(response)
          setCaptureFailed(true)
        }
        setCapturing(false)
        return
      }
      setPendingVerify(null)
      setPayStatus('captured')
      setReloadKey((k) => k + 1)
      setCapturing(false)
    } catch {
      stopRouteLoader()
      // A network drop after a successful payment must retry verification,
      // never open Checkout again.
      setPendingVerify(response)
      setCaptureFailed(true)
      setCapturing(false)
    }
  }

  const launchCheckout = async (order: { id: string; amount: number; currency: string }) => {
    if (checkoutBusy || !payment.keyId) {
      setCheckoutFailed(true)
      return
    }
    abortCheckout()
    const controller = new AbortController()
    checkoutAbort.current = controller
    setCheckoutBusy(true)
    setCheckoutFailed(false)
    try {
      const handle = await openRazorpayCheckout({
        keyId: payment.keyId,
        brandName: checkoutName,
        order,
        description: copy.payTitle,
        player,
        signal: controller.signal,
        onSuccess: (response) => {
          checkoutAbort.current = null
          checkoutHandle.current = null
          setCheckoutBusy(false)
          setPendingVerify(null)
          void verifyPayment(response)
        },
        onFailure: () => {
          setCheckoutBusy(false)
          setCheckoutFailed(true)
        },
        onDismiss: () => {
          checkoutAbort.current = null
          checkoutHandle.current = null
          setCheckoutBusy(false)
          // Closing Checkout is a cancel, not a pause. Release the hold
          // now; the server double-checks Razorpay and refuses if money
          // was already captured/authorised.
          void cancelOrder(order.id)
        },
      })
      if (controller.signal.aborted) {
        handle?.close()
        return
      }
      checkoutHandle.current = handle
    } catch {
      if (controller.signal.aborted) return
      setCheckoutBusy(false)
      setCheckoutFailed(true)
    }
  }

  const resumeCheckout = () => {
    if (pendingVerify) {
      void verifyPayment(pendingVerify)
      return
    }
    if (!orderId || orderAmountPaise === null) return
    void launchCheckout({ id: orderId, amount: orderAmountPaise, currency: orderCurrency })
  }

  const startOrder = async () => {
    if (ordering || payMode === null) return
    setOrdering(true)
    setOrderFailed(false)
    try {
      const res = await authedFetch('/api/bookings', {
        method: 'POST',
        session: true,
        body: JSON.stringify({
          sport: sport.slug,
          date,
          mode: payMode,
          slots: picked.map((key) => {
            const i = key.lastIndexOf('|')
            return { courtId: key.slice(0, i), slotStart: key.slice(i + 1) }
          }),
        }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => null)
        if (data?.code === 'taken') {
          setTaken(true)
        } else if (data?.code === 'elapsed') {
          setElapsed(true)
          setPicked([])
          setPayMode(null)
          setReloadKey((k) => k + 1)
        } else {
          setOrderFailed(true)
        }
        setOrdering(false)
        return
      }
      const data = await res.json()
      const id = typeof data.order?.id === 'string' ? data.order.id : null
      if (!id) {
        setOrderFailed(true)
        setOrdering(false)
        return
      }
      const amount = typeof data.order?.amount === 'number' && data.order.amount > 0 ? data.order.amount : dueNow
      const currency = typeof data.order?.currency === 'string' ? data.order.currency : 'INR'
      const landedMode = data.mode === 'advance' || data.mode === 'full' ? data.mode : payMode
      const landedTotal = typeof data.totalPaise === 'number' ? data.totalPaise : total
      const landedAdvance = typeof data.advancePaise === 'number' ? data.advancePaise : advance
      setOrderId(id)
      setOrderTarget(
        bookingLandingTarget({
          mode: landedMode,
          totalPaise: landedTotal,
          advancePaise: landedAdvance,
          orderId: id,
        }),
      )
      setOrderAmountPaise(amount)
      setOrderCurrency(currency)
      const fallback = nowMs() + copy.expiryMinutes * 60000
      const stamp = typeof data.holdExpiresAt === 'string' ? new Date(data.holdExpiresAt).getTime() : NaN
      setHoldExpiry(Number.isFinite(stamp) ? stamp : fallback)
      setNowTick(nowMs())
      setPayStatus('created')
      setOrdering(false)
      if (payment.provider === 'razorpay') void launchCheckout({ id, amount, currency })
    } catch {
      setOrderFailed(true)
      setOrdering(false)
    }
  }

  useEffect(() => {
    if (payStatus !== 'captured' || !orderId) return
    // Advance leaves money on the table — Pending is where it lives.
    // Full settles everything — land on the booking receipt.
    const target =
      orderTarget ??
      bookingLandingTarget({
        mode: payMode,
        totalPaise: total,
        advancePaise: advance,
        orderId,
      })
    // The server already confirmed the capture. Go now and show the
    // route loader until the new page is ready.
    startRouteLoader()
    try {
      router.push(target)
    } catch {
      // Stay on the sheet if navigation misfires.
    }
  }, [payStatus, orderTarget, payMode, total, advance, orderId, router])

  useEffect(() => {
    if (payment.provider !== 'razorpay' || !orderId || payStatus !== 'created') return
    let live = true
    let timer: ReturnType<typeof setTimeout> | null = null
    const tick = async () => {
      if (!live) return
      const outcome = await reconcileRazorpayOrder(orderId)
      if (!live) return
      if (outcome.ok && outcome.status === 'captured') {
        setPendingVerify(null)
        setPayStatus('captured')
        setReloadKey((k) => k + 1)
        return
      }
      if (outcome.ok && outcome.code) {
        setTaken(true)
        setPayStatus('failed')
        setReloadKey((k) => k + 1)
        return
      }
      const left = holdExpiry !== null ? holdExpiry - Date.now() : 0
      // An authorised payment may settle just after the hold timer; keep
      // polling until Razorpay reports captured or the player cancels.
      if (left <= 0 && !payProcessing) return
      timer = setTimeout(tick, 7000)
    }
    timer = setTimeout(tick, 5000)
    return () => {
      live = false
      if (timer) clearTimeout(timer)
    }
  }, [payment.provider, orderId, payStatus, holdExpiry, payProcessing])

  const todayMin = venueMinutes()

  const pctAcross = (firstStart: string, lastEnd: string) => {
    const span = toMin(lastEnd) - toMin(firstStart)
    if (span <= 0) return 0
    return Math.min(100, Math.max(0, ((todayMin - toMin(firstStart)) / span) * 100))
  }

  const timeSeg = (courtId: string, courtName: string, s: AvailSlot) => {
    const key = `${courtId}|${s.start}`
    const on = picked.includes(key)
    if (s.status === 'free') {
      return (
        <button
          key={s.start}
          data-bstart={s.start}
          suppressHydrationWarning
          type="button"
          onClick={() => togglePick(courtId, s.start)}
          aria-pressed={on}
          aria-label={`${s.start} ${inr(s.pricePaise)}${s.peak && !s.special ? ` ${copy.peakLabel}` : ''}${s.special ? ` ${copy.specialLabel}` : ''}`}
          className={`flex min-h-[62px] min-w-[76px] flex-1 flex-col items-center justify-center gap-0.5 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-red active:scale-[0.97] ${
            on
              ? 'bg-blue-600 text-white'
              : s.special
                ? 'slot-player-special text-white'
                : s.peak
                  ? 'slot-player-peak text-white'
                  : 'text-white hover:bg-blue-600/15'
          }`}
        >
          <span className="text-[13px] font-black">{s.start}</span>
          <span className={`text-[11px] font-bold ${on ? 'text-white/85' : s.special ? 'slot-ink-special text-fuchsia-200' : s.peak ? 'slot-ink-peak text-violet-200' : 'text-white/55'}`}>
            {inr(s.pricePaise)}
          </span>
          {s.special ? (
            <span className={`rounded-full px-1.5 text-[9px] font-black uppercase tracking-widest ${on ? 'bg-white/20 text-white' : 'slot-pill-special bg-fuchsia-400/20 text-fuchsia-200'}`}>{copy.specialLabel}</span>
          ) : (
            s.peak && (
              <span className={`rounded-full px-1.5 text-[9px] font-black uppercase tracking-widest ${on ? 'bg-white/20 text-white' : 'slot-pill-peak bg-violet-400/20 text-violet-200'}`}>{copy.peakLabel}</span>
            )
          )}
        </button>
      )
    }
    if (s.status === 'past') {
      return (
        <div
          key={s.start}
          data-bstart={s.start}
          aria-disabled="true"
          className="hatch-slot flex min-h-[62px] min-w-[76px] flex-1 flex-col items-center justify-center gap-0.5 text-white/30"
        >
          <span className="text-[13px] font-black">{s.start}</span>
        </div>
      )
    }
    const words = s.status === 'held' ? copy.heldLabel : s.status === 'booked' ? copy.bookedLabel : copy.closedLabel
    return (
      <button
        key={s.start}
        data-bstart={s.start}
        suppressHydrationWarning
        type="button"
        onClick={() =>
          s.status === 'held' && s.mine && s.orderId
            ? resumePay(s.orderId)
            : setInfo({ courtName, start: s.start, end: s.end, price: s.pricePaise, status: words, note: s.note })
        }
        aria-label={`${s.start} ${words}`}
        className={`flex min-h-[62px] min-w-[76px] flex-1 flex-col items-center justify-center gap-0.5 transition-all active:scale-[0.97] ${
          s.status === 'held'
            ? 'slot-player-held bg-sky-500/10 text-sky-200/80'
            : s.status === 'booked'
              ? 'slot-player-booked bg-emerald-500/[0.12] text-emerald-200/80'
              : s.status === 'closed'
                ? 'slot-player-closed bg-slate-500/10 text-slate-300/70'
                : 'bg-white/[0.03] text-white/45'
        }`}
      >
        <span className="text-[13px] font-black">{s.start}</span>
        <span className="text-[10px] font-bold uppercase tracking-widest">{words}</span>
      </button>
    )
  }

  return (
    <div className={picked.length > 0 && !payOpen ? 'pb-40 md:pb-28' : undefined}>
      <div className="flex items-center gap-3">
        <Link
          href="/dashboard"
          aria-label={copy.backLabel}
          className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-white/70 ring-1 ring-white/15 transition-all hover:bg-white/[0.05] hover:text-white active:scale-[0.99]"
        >
          <ArrowLeft aria-hidden className="h-5 w-5" />
        </Link>
        <h1 className="truncate text-2xl font-black tracking-tight text-white">{sport.name}</h1>
      </div>

      <p className="mt-5 text-[13px] font-extrabold uppercase tracking-[0.14em] text-white/55">{copy.pickDateLabel}</p>
      <div className="no-scrollbar mt-3 flex gap-2.5 overflow-x-auto px-0.5 py-1" role="listbox" aria-label={copy.pickDateLabel}>
        {days.map((d) => {
          const f = fmtDay(d.date)
          const selected = d.date === date
          return d.closed ? (
            <div
              key={d.date}
              role="option"
              aria-selected="false"
              aria-disabled="true"
              title={d.note ?? copy.closedLabel}
              className="hatch-day flex min-h-[86px] min-w-[72px] shrink-0 flex-col items-center justify-center rounded-2xl bg-white/[0.02] px-3 ring-1 ring-white/10 opacity-45"
            >
              <span className="text-[11px] font-extrabold uppercase tracking-widest text-white/40">{f.wd}</span>
              <span className="text-[26px] font-black leading-none text-white/40">{f.day}</span>
              <span className="text-[11px] font-bold text-white/40">{f.mon}</span>
            </div>
          ) : (
            <button
              key={d.date}
              suppressHydrationWarning
              type="button"
              role="option"
              aria-selected={selected}
              onClick={() => {
                setDate(d.date)
                setPicked([])
                setPart(null)
              }}
              className={`flex min-h-[86px] min-w-[72px] shrink-0 flex-col items-center justify-center rounded-2xl px-3 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-[0.97] ${
                selected
                  ? 'bg-red text-white'
                  : 'bg-white/[0.04] text-white ring-1 ring-white/10 hover:bg-white/[0.09] hover:ring-white/20'
              }`}
            >
              <span className={`text-[11px] font-extrabold uppercase tracking-widest ${selected ? 'text-white/80' : 'text-red-300/90'}`}>{f.wd}</span>
              <span className="text-[26px] font-black leading-none">{f.day}</span>
              <span className={`text-[11px] font-bold ${selected ? 'text-white/80' : 'text-white/55'}`}>{f.mon}</span>
            </button>
          )
        })}
      </div>

      <div className="mt-6 flex items-center justify-between gap-3">
        <h2 className="text-lg font-extrabold text-white">{copy.pickSlotLabel}</h2>
      </div>

      {loading && courts === null && !failed && (
        <p className="mt-4 rounded-2xl bg-white/[0.03] px-4 py-3 text-sm font-bold text-white/60 ring-1 ring-white/10">
          {copy.loadingLabel}
        </p>
      )}
      {failed && (
        <p role="alert" className="mt-4 rounded-2xl bg-red/10 px-4 py-3 text-sm font-bold text-red-200 ring-1 ring-red/40">
          {copy.loadFailedLabel}{' '}
          <button suppressHydrationWarning type="button" onClick={() => setReloadKey((k) => k + 1)} className="underline underline-offset-2">
            {copy.retryLabel}
          </button>
        </p>
      )}

      <div className="no-scrollbar mt-4 flex gap-2 overflow-x-auto px-0.5 py-1" role="tablist" aria-label={copy.pickSlotLabel}>
        {presentParts.map((id) => {
          const on = id === activePart
          return (
            <button
              key={id}
              suppressHydrationWarning
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => jumpToPart(id)}
              className={`flex min-h-[44px] shrink-0 items-center rounded-full px-5 text-[14px] font-extrabold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-[0.98] ${
                on ? 'bg-white/[0.1] text-white ring-1 ring-white/25' : 'text-white/45 hover:text-white'
              }`}
            >
              {partLabel[id] ?? id}
            </button>
          )
        })}
      </div>

      {!failed &&
        courts !== null &&
        courts
          .filter((court) => court.slots.length > 0)
          .map((court) => {
            const blocks = court.slots
            const first = blocks[0]!
            const lastEnd = blocks[blocks.length - 1]!.end
            const showNow = isToday(date) && todayMin >= toMin(first.start) && todayMin < toMin(lastEnd)
            const pct = showNow ? pctAcross(first.start, lastEnd) : 0
            return (
              <section key={court.id} aria-label={court.name} className="mt-6">
                <div className="flex flex-wrap items-baseline justify-between gap-2 px-0.5">
                  <h3 className="text-xl font-black tracking-tight text-white">{court.name}</h3>
                  <p className="text-xs font-bold text-white/45">{court.slotLengthMinutes} min</p>
                </div>
                <div
                  ref={(el) => {
                    rails.current.set(court.id, el)
                  }}
                  onScroll={onRailScroll}
                  className="no-scrollbar mt-2 overflow-x-auto pb-1"
                >
                  <div className="w-max min-w-full">
                    <div className="flex items-end justify-between gap-2 px-1">
                      <div className="flex min-w-0 flex-1">
                        {blocks.map((s) => (
                          <p key={s.start} className="min-w-[76px] flex-1 text-[12px] font-bold text-white/60">
                            {to12h(s.start).replace(' ', '')}
                          </p>
                        ))}
                        <p className="min-w-[44px] shrink-0 text-right text-[12px] font-bold text-white/60">
                          {to12h(blocks[blocks.length - 1]!.end).replace(' ', '')}
                        </p>
                      </div>
                      {showNow && (
                        <p className="ml-2 shrink-0 rounded-full bg-red px-2.5 py-0.5 text-[11px] font-black text-white">
                          {nowLabel()}
                        </p>
                      )}
                    </div>
                    <div className="relative mt-1">
                      {showNow && (
                        <span
                          aria-hidden
                          className="pointer-events-none absolute -top-1 bottom-0 z-10 w-[2px] rounded-full bg-red shadow-[0_0_10px_rgba(220,38,38,0.9)]"
                          style={{ left: `calc(${pct}% - 1px)` }}
                        />
                      )}
                      <div className="flex divide-x divide-blue-400/60 overflow-hidden rounded-full ring-1 ring-blue-400/60">
                        {blocks.map((s) => timeSeg(court.id, court.name, s))}
                      </div>
                    </div>
                  </div>
                </div>
              </section>
            )
          })}

      {!failed &&
        courts !== null &&
        courts.some((court) => court.slots.some((s) => s.status === 'free')) === false &&
        (() => {
          const next = days.find((d) => d.date > date && !d.closed) ?? null
          if (!next) return null
          return (
            <div className="mt-6 flex flex-col items-center rounded-[20px] border border-white/[0.08] bg-white/[0.015] px-4 py-5 text-center">
              <p className="text-[13px] font-bold text-white/60">{copy.noSlotsLabel}</p>
              <button
                suppressHydrationWarning
                type="button"
                onClick={() => {
                  setDate(next.date)
                  setPicked([])
                  setPart(null)
                }}
                className="mt-3 flex min-h-[48px] items-center rounded-full bg-red px-6 text-[14px] font-black text-white shadow-[0_8px_28px_rgba(220,38,38,0.45)] transition-all hover:brightness-110 active:scale-[0.98]"
              >
                {copy.nextDayLabel}
              </button>
            </div>
          )
        })()}

      {info !== null && (
        <div className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label={`${info.courtName} ${info.start}`}>
          <span aria-hidden className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setInfo(null)} />
          <div className="safe-bottom relative w-full max-w-sm rounded-t-[24px] bg-card p-5 ring-1 ring-white/15 sm:rounded-[24px]">
            <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-white/45">
              {info.courtName} · {info.start}–{info.end}
            </p>
            <p className="mt-1.5 text-2xl font-black tracking-tight text-white">
              {info.status} · {inr(info.price)}
            </p>
            {info.note && <p className="mt-1.5 text-[13px] font-semibold leading-relaxed text-white/60">{info.note}</p>}
            <button
              suppressHydrationWarning
              type="button"
              onClick={() => setInfo(null)}
              className="mt-4 flex min-h-[52px] w-full items-center justify-center rounded-2xl bg-white/[0.06] px-5 text-[15px] font-extrabold text-white ring-1 ring-white/15 transition-all hover:bg-white/[0.1] active:scale-[0.99]"
            >
              {copy.popupCloseLabel}
            </button>
          </div>
        </div>
      )}

      {picked.length > 0 && !payOpen && (
        <div className="fixed inset-x-4 bottom-24 z-40 md:bottom-6">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 rounded-[20px] bg-card/95 px-5 py-3.5 ring-1 ring-white/10 shadow-[0_18px_50px_rgba(0,0,0,0.55)] backdrop-blur">
            <div className="min-w-0">
              <p className="truncate text-[10px] font-extrabold uppercase tracking-[0.18em] text-white/45 tabular-nums">
                {dayFmt ? `${dayFmt.wd} ${dayFmt.day} ${dayFmt.mon} · ` : ''}
                {picked.length} {copy.pickedLabel} · {inr(total)}
              </p>
              <p className="mt-1 truncate text-[20px] font-black leading-none tracking-tight text-white tabular-nums">
                {rangeStr}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                suppressHydrationWarning
                type="button"
                onClick={() => setPicked([])}
                aria-label={copy.clearLabel}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full px-3 text-[13px] font-bold text-white/60 transition-all hover:bg-white/[0.06] hover:text-white"
              >
                {copy.clearLabel}
              </button>
              <button
                suppressHydrationWarning
                type="button"
                onClick={openPay}
                className="flex min-h-[48px] items-center rounded-full bg-red px-6 text-[14px] font-black tracking-tight text-white shadow-[0_8px_28px_rgba(220,38,38,0.45)] transition-all hover:brightness-110 active:scale-[0.98]"
              >
                {copy.payOpenLabel}
              </button>
            </div>
          </div>
        </div>
      )}

      {payOpen && (
        <div className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label={copy.payTitle}>
          <span aria-hidden className="veil-fade absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={closePay} />
          <div className="sheet-rise safe-bottom relative flex max-h-[88dvh] w-full max-w-md flex-col overflow-hidden rounded-t-[28px] bg-card ring-1 ring-white/15 sm:rounded-[28px]">
            <span aria-hidden className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-white/20" />
            <div className="flex shrink-0 items-start justify-between gap-3 px-5 pb-1 pt-2">
              <div className="min-w-0">
                <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-red-300/90">{copy.payTitle}</p>
                <p className="mt-1 text-[13px] font-semibold leading-relaxed text-white/60">{copy.payHelp}</p>
              </div>
              <button
                suppressHydrationWarning
                type="button"
                onClick={closePay}
                aria-label={copy.payCloseLabel}
                className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full text-white/60 ring-1 ring-white/10 transition-all hover:bg-white/[0.06] hover:text-white active:scale-[0.97]"
              >
                <X aria-hidden className="h-5 w-5" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-3">

            <div className="mt-3 overflow-hidden rounded-2xl bg-white/[0.03] ring-1 ring-white/10">
              <p className="truncate px-4 pb-1 pt-3 text-[10px] font-extrabold uppercase tracking-[0.18em] text-white/40 tabular-nums">
                {dayFmt ? `${dayFmt.wd} ${dayFmt.day} ${dayFmt.mon} · ` : ''}
                {picked.length} {copy.pickedLabel}
              </p>
              <ul className="divide-y divide-dashed divide-white/10 px-4">
                {pickedSlots.map((s) => (
                  <li key={`${s.courtId}|${s.start}`} className="flex items-center justify-between gap-3 py-3">
                    <span className="min-w-0">
                      <span className="block truncate text-[14px] font-extrabold text-white tabular-nums">
                        {fmtRange(s.start, s.end)}
                      </span>
                      <span className="mt-0.5 block truncate text-[12px] font-semibold text-white/50">{s.courtName}</span>
                    </span>
                    <span className="shrink-0 text-[14px] font-black text-white tabular-nums">{inr(s.pricePaise)}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-3 grid gap-2" role="radiogroup" aria-label={copy.payTitle}>
              <button
                suppressHydrationWarning
                type="button"
                role="radio"
                aria-checked={payMode === 'advance'}
                aria-disabled={orderId !== null}
                disabled={orderId !== null}
                onClick={() => setPayMode('advance')}
                className={`flex min-h-[64px] items-center gap-3 rounded-2xl px-4 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 ${
                  payMode === 'advance'
                    ? 'bg-red/[0.12] shadow-[0_0_0_1px_rgba(220,38,38,0.65),0_10px_30px_rgba(220,38,38,0.15)]'
                    : 'bg-white/[0.03] ring-1 ring-white/10 hover:ring-white/25'
                }`}
              >
                <span
                  aria-hidden
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full transition-all ${
                    payMode === 'advance' ? 'bg-red shadow-[0_0_12px_rgba(220,38,38,0.8)]' : 'ring-2 ring-white/25'
                  }`}
                >
                  {payMode === 'advance' && <Check aria-hidden className="h-3 w-3 text-white" strokeWidth={4} />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[14px] font-extrabold text-white">{copy.payAdvanceLabel}</span>
                  <span className="mt-0.5 block text-[12px] font-semibold text-white/55">{copy.payAdvanceHint}</span>
                </span>
                <span className="shrink-0 text-[16px] font-black text-white tabular-nums">{inr(advance)}</span>
              </button>
              <button
                suppressHydrationWarning
                type="button"
                role="radio"
                aria-checked={payMode === 'full'}
                aria-disabled={orderId !== null}
                disabled={orderId !== null}
                onClick={() => setPayMode('full')}
                className={`flex min-h-[64px] items-center gap-3 rounded-2xl px-4 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 ${
                  payMode === 'full'
                    ? 'bg-red/[0.12] shadow-[0_0_0_1px_rgba(220,38,38,0.65),0_10px_30px_rgba(220,38,38,0.15)]'
                    : 'bg-white/[0.03] ring-1 ring-white/10 hover:ring-white/25'
                }`}
              >
                <span
                  aria-hidden
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full transition-all ${
                    payMode === 'full' ? 'bg-red shadow-[0_0_12px_rgba(220,38,38,0.8)]' : 'ring-2 ring-white/25'
                  }`}
                >
                  {payMode === 'full' && <Check aria-hidden className="h-3 w-3 text-white" strokeWidth={4} />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[14px] font-extrabold text-white">{copy.payFullLabel}</span>
                  <span className="mt-0.5 block text-[12px] font-semibold text-white/55">{copy.payFullHint}</span>
                </span>
                <span className="shrink-0 text-[16px] font-black text-white tabular-nums">{inr(total)}</span>
              </button>
            </div>

            {payMode === null ? (
              <p className="mt-3 rounded-2xl bg-white/[0.03] px-4 py-3 text-center text-[12px] font-bold leading-relaxed text-white/45 ring-1 ring-white/10">
                {copy.payHelp}
              </p>
            ) : (
              <div className="mt-3 rounded-2xl bg-red/[0.08] px-4 py-4 text-center ring-1 ring-red/30">
                <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-white/50">
                  {payMode === 'advance' ? copy.payAdvanceLabel : copy.payFullLabel}
                </p>
                <p className="mt-1 text-4xl font-black tracking-tight text-white tabular-nums">{inr(dueNow)}</p>
                <p className="mt-2 flex items-center justify-center gap-2.5 text-[12px] font-bold text-white/50 tabular-nums">
                  <span>
                    {copy.payTotalLabel} {inr(total)}
                  </span>
                  {payMode === 'advance' && total - dueNow > 0 && (
                    <>
                      <span aria-hidden className="h-3 w-px bg-white/15" />
                      <span>
                        {copy.payBalanceLabel} {inr(total - dueNow)}
                      </span>
                    </>
                  )}
                </p>
              </div>
            )}

            {orderId !== null && payStatus !== 'captured' && holdLeftMs !== null && !holdExpired && (
              <p
                role="timer"
                aria-live="off"
                className={`mt-3 rounded-2xl px-4 py-2.5 text-center text-[13px] font-bold tabular-nums ring-1 transition-colors ${
                  holdUrgent
                    ? 'bg-red/10 text-red-200 ring-red/40 animate-pulse'
                    : 'bg-amber-400/10 text-amber-200 ring-amber-400/40'
                }`}
              >
                {copy.payUnpaidTitle} — <span className="text-xl font-black tracking-tight text-white">{fmtLeft(holdLeftMs)}</span>{' '}
                {copy.payHoldLeftPost}
              </p>
            )}
            {orderId !== null && payStatus !== 'captured' && holdExpired && (
              <p role="alert" className="mt-3 rounded-2xl bg-red/10 px-4 py-2.5 text-[13px] font-bold text-red-200 ring-1 ring-red/40">
                {copy.payHoldExpiredTitle} — {copy.payHoldExpiredBody}
              </p>
            )}
            {orderId !== null && (
              <>
                <p className="mt-3 rounded-2xl bg-white/[0.03] px-4 py-2.5 text-[13px] font-bold text-white/70 ring-1 ring-white/10">
                  {copy.payOrderLabel}: <span className="font-mono">{orderId}</span>
                </p>
                <p className="mt-2 text-[13px] font-semibold leading-relaxed text-white/60">{copy.payDoneLabel}</p>
              </>
            )}
            {payment.provider === 'razorpay' && payment.keyId.startsWith('rzp_test_') && (
              <p className="mt-2 rounded-2xl bg-amber-400/[0.06] px-4 py-2.5 text-[11px] font-semibold leading-relaxed text-amber-100/70 ring-1 ring-amber-300/20">
                {copy.payTestModeHint}
              </p>
            )}
            {payProcessing && (
              <p role="status" className="mt-3 rounded-2xl bg-sky-400/10 px-4 py-2.5 text-[13px] font-bold text-sky-100 ring-1 ring-sky-400/40">
                {copy.payProcessingLabel}
              </p>
            )}
            {orderId !== null && payStatus === 'created' && !payProcessing && (
              <button
                suppressHydrationWarning
                type="button"
                onClick={cancelPayment}
                disabled={cancelling || checkoutBusy || capturing}
                aria-disabled={cancelling || checkoutBusy || capturing}
                className="mt-3 flex min-h-[46px] w-full items-center justify-center rounded-2xl bg-white/[0.04] px-4 text-[13px] font-extrabold text-white/65 ring-1 ring-white/10 transition-all hover:bg-white/[0.07] hover:text-white active:scale-[0.99] disabled:opacity-50"
              >
                {cancelling ? copy.payCancellingLabel : copy.payCancelLabel}
              </button>
            )}
            {payment.provider === 'razorpay' && orderId !== null && payStatus === 'created' && !holdExpired && !taken && !payProcessing && (
              <button
                suppressHydrationWarning
                type="button"
                onClick={resumeCheckout}
                disabled={checkoutBusy || capturing}
                aria-disabled={checkoutBusy || capturing}
                aria-busy={checkoutBusy || capturing}
                className="mt-3 flex min-h-[54px] w-full items-center justify-center gap-3 rounded-2xl bg-red px-5 text-[15px] font-black tracking-tight text-white shadow-[0_10px_35px_rgba(220,38,38,0.5)] transition-all hover:brightness-110 active:scale-[0.99] disabled:opacity-60"
              >
                {(checkoutBusy || capturing) && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />}
                <span>{copy.payNowLabel}</span>
                <span className="tabular-nums">{inr(orderAmountPaise ?? dueNow)}</span>
              </button>
            )}
            {payment.provider === 'razorpay' && payStatus === 'created' && (checkoutFailed || captureFailed) && (
              <p role="alert" className="mt-3 rounded-2xl bg-red/10 px-4 py-2.5 text-[13px] font-bold text-red-200 ring-1 ring-red/40">
                {copy.payFailedLabel}{' '}
                <button
                  suppressHydrationWarning
                  type="button"
                  onClick={resumeCheckout}
                  className="underline underline-offset-2"
                >
                  {copy.retryLabel}
                </button>
              </p>
            )}
            {orderFailed && !taken && (
              <p role="alert" className="mt-3 rounded-2xl bg-red/10 px-4 py-2.5 text-[13px] font-bold text-red-200 ring-1 ring-red/40">
                {copy.payFailedLabel}{' '}
                <button suppressHydrationWarning type="button" onClick={startOrder} className="underline underline-offset-2">
                  {copy.retryLabel}
                </button>
              </p>
            )}
            {taken && (
              <p role="alert" className="mt-3 rounded-2xl bg-amber-400/10 px-4 py-2.5 text-[13px] font-bold text-amber-200 ring-1 ring-amber-400/40">
                {copy.payTakenLabel}
              </p>
            )}
            {elapsed && (
              <p role="alert" className="mt-3 rounded-2xl bg-amber-400/10 px-4 py-2.5 text-[13px] font-bold text-amber-200 ring-1 ring-amber-400/40">
                {copy.payElapsedLabel}
              </p>
            )}
            {cancelFailed && (
              <p role="alert" className="mt-3 rounded-2xl bg-red/10 px-4 py-2.5 text-[13px] font-bold text-red-200 ring-1 ring-red/40">
                {copy.payCancelFailedLabel}{' '}
                <button
                  suppressHydrationWarning
                  type="button"
                  onClick={cancelPayment}
                  className="underline underline-offset-2"
                >
                  {copy.retryLabel}
                </button>
              </p>
            )}
            {dev && payment.provider === 'mock' && payStatus === 'created' && (
              <div className="mt-3 rounded-2xl bg-white/[0.03] px-4 py-3 ring-1 ring-dashed ring-white/15">
                <p className="text-[12px] font-semibold text-white/55">{copy.payTestLabel}</p>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <button
                    suppressHydrationWarning
                    type="button"
                    onClick={() => capture('captured')}
                    disabled={capturing || holdExpired}
                    aria-disabled={capturing || holdExpired}
                    className="flex min-h-[48px] items-center justify-center rounded-2xl bg-emerald-500/15 px-4 text-[14px] font-extrabold text-emerald-200 ring-1 ring-emerald-400/40 transition-all hover:bg-emerald-500/25 active:scale-[0.99] disabled:opacity-60"
                  >
                    {copy.payMarkPaidLabel}
                  </button>
                  <button
                    suppressHydrationWarning
                    type="button"
                    onClick={() => capture('failed')}
                    disabled={capturing || holdExpired}
                    aria-disabled={capturing || holdExpired}
                    className="flex min-h-[48px] items-center justify-center rounded-2xl bg-red/10 px-4 text-[14px] font-extrabold text-red-200 ring-1 ring-red/40 transition-all hover:bg-red/20 active:scale-[0.99] disabled:opacity-60"
                  >
                    {copy.payMarkFailedLabel}
                  </button>
                </div>
                {captureFailed && (
                  <p role="alert" className="mt-2 text-[13px] font-bold text-red-200">
                    {copy.payFailedLabel}{' '}
                    <button suppressHydrationWarning type="button" onClick={() => capture('captured')} className="underline underline-offset-2">
                      {copy.retryLabel}
                    </button>
                  </p>
                )}
              </div>
            )}
            {payStatus === 'captured' && (
              <div className="mt-3 flex flex-col items-center rounded-2xl bg-emerald-500/10 px-4 py-5 text-center ring-1 ring-emerald-400/40">
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-400/20 ring-1 ring-emerald-300/50">
                  <Check aria-hidden className="h-5 w-5 text-emerald-200" strokeWidth={3} />
                </span>
                <p className="mt-2 text-lg font-black tracking-tight text-emerald-100 tabular-nums">
                  {copy.payPaidLabel} · {inr(orderAmountPaise ?? dueNow)}
                </p>
              </div>
            )}
            {payStatus === 'failed' && !taken && (
              <p className="mt-3 rounded-2xl bg-red/10 px-4 py-2.5 text-[13px] font-bold text-red-200 ring-1 ring-red/40">
                {copy.payPaymentFailedLabel}
              </p>
            )}
            </div>
            {orderId === null && !taken && (
              <div className="shrink-0 border-t border-white/10 bg-card px-5 pb-5 pt-3">
                <button
                  suppressHydrationWarning
                  type="button"
                  onClick={startOrder}
                  disabled={ordering || payMode === null}
                  aria-disabled={ordering || payMode === null}
                  className="flex min-h-[54px] w-full items-center justify-center gap-3 rounded-2xl bg-red px-5 text-[15px] font-black tracking-tight text-white shadow-[0_10px_35px_rgba(220,38,38,0.5)] transition-all hover:brightness-110 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <span>{copy.payNowLabel}</span>
                  {payMode !== null && <span className="tabular-nums">{inr(dueNow)}</span>}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
