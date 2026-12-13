'use client'

/*
 * Slots of one sport for one day: date picker plus one block per court
 * with every time piece and its live price. All numbers come from
 * GET /api/super-admin/slots — nothing is stored here and nothing is
 * hardcoded. On the court page (`editable`) each block opens a price
 * editor (save / clear back) and an Apply-to-all bar clears every
 * special price of the court.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { Plus, X } from 'lucide-react'
import { authedFetch } from '@/components/lib/authed-fetch'
import { toast } from '@/components/ui/toaster'
import { RefundBox, RefundExpander } from '@/components/super-admin/refund-box'
import { slotDisplayState } from '@/lib/slot-state.js'
import { addDays, isSlotElapsed, venueToday } from '@/lib/venue-time.js'

type ExtraMode = 'pending' | 'cash' | 'online'
type PlayerLookup = 'idle' | 'checking' | 'player' | 'walkin' | 'error'

interface ManualExtra {
  id: string
  label: string
  rupees: string
  mode: ExtraMode
  labelBad?: boolean
  amountBad?: boolean
}

export interface SlotsGridCopy {
  titleLabel: string
  bodyLabel: string
  dateLabel: string
  dateHint: string
  emptyLabel: string
  closedLabel: string
  failedLabel: string
  peakLabel: string
  specialLabel: string
  priceLabel: string
  priceHint: string
  setLabel: string
  clearLabel: string
  applyAllLabel: string
  applyAllTitle: string
  clearDayLabel: string
  clearAllLabel: string
  confirmDay: string
  confirmAll: string
  applyAllHint: string
  savedTitle: string
  clearedTitle: string
  appliedTitle: string
  errPriceLabel: string
  disabledLabel: string
  elapsedLabel: string
  loadingLabel: string
  bookedOrderTitle: string
  bookedOrderLoadingLabel: string
  bookedOrderFailedLabel: string
  bookedOrderEmptyLabel: string
  bookedOrderOrderLabel: string
  bookedOrderPlayerLabel: string
  bookedOrderPhoneLabel: string
  bookedOrderStatusLabel: string
  bookedOrderSlotsLabel: string
  bookedOrderTotalLabel: string
  bookedOrderPaidLabel: string
  bookedOrderDueLabel: string
  bookedOrderChargesLabel: string
  bookedOrderModeLabel: string
  bookedOrderAdvanceLabel: string
  bookedOrderFullLabel: string
  bookedOrderSourceLabel: string
  bookedOrderCounterLabel: string
  bookedOrderAppLabel: string
  bookedOrderCreatedLabel: string
  bookedOrderUnpaidLabel: string
  bookedOrderSettledLabel: string
  bookedOrderReceiptLabel: string
  bookedOrderCloseLabel: string
  slotClosedLabel: string
  slotBookedLabel: string
  slotHeldLabel: string
  slotPassedLabel: string
  cancelLabel: string
  savingLabel: string
  reopenLabel: string
  closeNoteLabel: string
  closeNotePlaceholder: string
  closeNoteHint: string
  closeErrNoteLabel: string
  closeBlockLabel: string
  closeCourtLabel: string
  closeListLabel: string
  closeFullCourtLabel: string
  closeFullSportLabel: string
  closeSportHeading: string
  closeSportBody: string
  closeSportLabel: string
  closeEmptyLabel: string
  closeSavedTitle: string
  closeRemovedTitle: string
  refundDoneLabel: string
  withBookingsTitle: string
  withBookingsLine: string
  withBookingsYes: string
  dayElapsedLabel: string
  dayInvalidLabel: string
  dayBusyLabel: string
  dayRetryLabel: string
  refundRecordLabel: string
  refundAmountLabel: string
  refundAmountHint: string
  refundModeLabel: string
  refundCashLabel: string
  refundGPayLabel: string
  refundNoteLabel: string
  refundNotePlaceholder: string
  refundSaveLabel: string
  refundEditLabel: string
  refundSavedTitle: string
  refundErrLabel: string

  refundsTitleLabel: string
  refundsEmptyLabel: string
  refundsLoadingLabel: string
  refundsPrevLabel: string
  refundsNextLabel: string
  refundsPaidRowLabel: string
  manualLabel: string
  manualHint: string
  manualNameLabel: string
  manualNameHint: string
  manualNameRegisteredHint: string
  manualNameWalkinHint: string
  manualNameErr: string
  manualPhoneLabel: string
  manualPhoneErr: string
  manualTotalLabel: string
  manualConfirmLabel: string
  manualDoneTitle: string
  manualReceiptLabel: string
  manualNewSaleLabel: string
  manualSlotsLabel: string
  manualFailedLabel: string
  manualTakenLabel: string
  manualEmptyLabel: string
  manualFreeLabel: string
  manualBookedLabel: string
  manualHeldLabel: string
  manualRemoveLabel: string
  manualPayModeLabel: string
  manualExtrasTitle: string
  manualExtraLabel: string
  manualExtraLabelPlaceholder: string
  manualExtraAmountLabel: string
  manualExtraAmountHint: string
  manualExtraAmountErr: string
  manualExtraLabelErr: string
  manualExtraModeLabel: string
  manualExtraPendingLabel: string
  manualExtraCashLabel: string
  manualExtraOnlineLabel: string
  manualExtraRemoveLabel: string
  manualExtraAddLabel: string
  manualExtrasPaidLabel: string
  manualExtrasPendingLabel: string
  manualCollectNowLabel: string
  manualRegisteredLabel: string
  manualWalkinLabel: string
  manualLookupCheckingLabel: string
  manualLookupFailedLabel: string
  manualNoAccountHint: string
  manualExtrasPhoneHint: string
  manualPendingHint: string
  manualExtrasMethodErr: string
}

interface SlotBlock {
  start: string
  end: string
  pricePaise: number
  peak: boolean
  override: number | null
  closed: boolean
  closedNote: string | null
  closedId: string | null
  taken: boolean
  held: boolean
}

interface CourtSlots {
  id: string
  name: string
  slotLengthMinutes: number
  slots: SlotBlock[]
}

interface Editing {
  courtId: string
  courtName: string
  start: string
  end: string
  current: number
  hasOverride: boolean
  shutNote: string | null
  shutId: string | null
}

// The staff order row behind one booked slot (see /api/super-admin/bookings/slot).
// Only the fields the popup reads are declared.
interface SlotOrderView {
  orderId: string | null
  playerName: string
  userPhone: string
  sportName: string
  date: string
  status: string
  mode: string
  method: string | null
  source: string
  createdAt: string
  total: number
  paid: number
  due: number
  charges: number
  slotTimes: string[]
  slots: number
}

interface SlotOrderPanel {
  courtName: string
  start: string
  end: string
  loading: boolean
  failed: boolean
  order: SlotOrderView | null
}

interface ShutRow {
  id: string | null
  sport: string | null
  court: string | null
  start: string | null
  end: string | null
  note: string
  dayCancel?: string | null
}

// One colour per slot case on the staff grid. The tile fill stays soft so
// the time and price are easy to read. A solid bar on the left edge carries
// the case, and the word under the price names it — so colour is never the
// only signal. Same table feeds the tiles and the legend.
type SlotToneKey = 'free' | 'peak' | 'special' | 'booked' | 'held' | 'closed' | 'passed' | 'picked'
const slotTone: Record<SlotToneKey, { tile: string; bar: string; ink: string }> = {
  free: { tile: 'bg-emerald-400/[0.05] ring-emerald-300/20', bar: 'bg-emerald-400/50', ink: 'text-emerald-200' },
  peak: { tile: 'bg-fuchsia-500/[0.14] ring-fuchsia-300/40', bar: 'bg-fuchsia-400', ink: 'text-fuchsia-200' },
  special: { tile: 'bg-violet-400/[0.08] ring-violet-300/30', bar: 'bg-violet-400/80', ink: 'text-violet-200' },
  booked: { tile: 'bg-amber-400/[0.10] ring-amber-300/35', bar: 'bg-amber-300', ink: 'text-amber-200' },
  held: { tile: 'bg-sky-400/[0.09] ring-sky-300/30', bar: 'bg-sky-300', ink: 'text-sky-200' },
  closed: { tile: 'bg-slate-500/[0.14] ring-slate-400/25', bar: 'bg-slate-400', ink: 'text-slate-300' },
  passed: { tile: 'bg-white/[0.02] ring-white/[0.07]', bar: 'bg-white/20', ink: 'text-white/40' },
  picked: { tile: 'bg-red/[0.14] ring-red/55', bar: 'bg-red', ink: 'text-red-200' },
}

const label = 'mb-1.5 block text-[13px] font-extrabold uppercase tracking-[0.14em] text-white/55'
const field =
  'min-h-[44px] w-full rounded-2xl bg-white/[0.04] px-4 text-[15px] font-semibold text-white ring-1 ring-white/10 transition-all focus:bg-white/[0.06] focus:outline-none focus:ring-2 focus:ring-red'
const btn =
  'flex min-h-[44px] items-center justify-center gap-1.5 rounded-full px-4 text-[13px] font-bold ring-1 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-[0.99] disabled:opacity-60'

export function SlotsGrid({
  sportSlug,
  courtId,
  editable,
  sportClosable,
  manualBooking,
  copy,
}: {
  sportSlug: string
  courtId?: string
  editable?: boolean
  sportClosable?: boolean
  // Counter booking (sport page only): tap free slots across courts in one
  // go and record the cash/GPay payment. Off everywhere else — the editor,
  // shut, and refund flows below never see this flag.
  manualBooking?: boolean
  copy: SlotsGridCopy
}) {
  const [date, setDate] = useState(venueToday)
  const [courts, setCourts] = useState<CourtSlots[] | null>(null)
  const [disabledNote, setDisabledNote] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  // A booked block opens this panel: the order behind the slot.
  const [orderPanel, setOrderPanel] = useState<SlotOrderPanel | null>(null)
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState<Editing | null>(null)
  const [price, setPrice] = useState('')
  const [priceBad, setPriceBad] = useState(false)
  const [blocked, setBlocked] = useState(false)
  const [elapsedMsg, setElapsedMsg] = useState(false)
  const [busy, setBusy] = useState(false)
  const [confirmClear, setConfirmClear] = useState<'day' | 'all' | null>(null)
  const [shutConfirm, setShutConfirm] = useState<{ kind: 'sport' | 'court' | 'block'; courtId?: string; start?: string; end?: string; live: number; note: string; sample: Array<{ playerName: string; slotStart: string; courtName: string; paidLabel: string }> } | null>(null)
  const [expandedRefund, setExpandedRefund] = useState<string | null>(null)
  const [blockRefundsFor, setBlockRefundsFor] = useState<string | null>(null)

  // Counter booking (sport page only): pick free slots across courts in
  // one go and record the cash/GPay payment. Shut, taken, held, and
  // elapsed slots are never pickable — the grid states them, this mode
  // only reads them.
  interface ManualPick { courtId: string; courtName: string; start: string; end: string; price: number }
  const [manualOn, setManualOn] = useState(false)
  const [picks, setPicks] = useState<ManualPick[]>([])
  const [custName, setCustName] = useState('')
  const [custPhone, setCustPhone] = useState('')
  const [payMode, setPayMode] = useState<'cash' | 'gpay'>('cash')
  const [nameBad, setNameBad] = useState(false)
  const [phoneBad, setPhoneBad] = useState(false)
  const [manualFailed, setManualFailed] = useState(false)
  const [manualError, setManualError] = useState('')
  const [cartOpen, setCartOpen] = useState(true)
  const [doneOrder, setDoneOrder] = useState<{ orderId: string; total: number; pending: number; count: number } | null>(null)
  const [extras, setExtras] = useState<ManualExtra[]>([])
  const [lookup, setLookup] = useState<PlayerLookup>('idle')
  const [playerName, setPlayerName] = useState('')
  const lookupSeq = useRef(0)
  // Synchronous double-tap guard: state updates only land after a
  // re-render, so two taps inside one frame would both see busy=false.
  // A ref flips instantly — the second tap of the same cart never fires.
  const confirming = useRef(false)
  // Idempotency key for the open cart. Same cart retried (timeout, flaky
  // net) reuses the key so the server replays the stored order instead
  // of minting a second one. Reset whenever the cart empties after a
  // finished sale so the next sale mints a fresh key.
  const cartKey = useRef<string | null>(null)

  const saleExtraMode: ExtraMode = payMode === 'cash' ? 'cash' : 'online'
  const effectiveExtraMode = (x: ManualExtra): ExtraMode => (lookup === 'player' ? x.mode : saleExtraMode)
  const extraPaise = (x: ManualExtra) => {
    const n = Number(x.rupees)
    return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : 0
  }
  const slotsTotal = picks.reduce((n, p) => n + p.price, 0)
  const paidExtrasPaise = extras.filter((x) => effectiveExtraMode(x) !== 'pending').reduce((n, x) => n + extraPaise(x), 0)
  const pendingExtrasPaise = extras.filter((x) => effectiveExtraMode(x) === 'pending').reduce((n, x) => n + extraPaise(x), 0)
  const extrasTotalPaise = paidExtrasPaise + pendingExtrasPaise
  const collectNowPaise = slotsTotal + paidExtrasPaise

  // Does this phone belong to a player who can pay a pending extra in the
  // app? Staff-only lookup, debounced. Any failure is treated as a
  // walk-in: collect now, never leave an unpayable debt. State is set by
  // the event/async callback, never synchronously in the effect (the lint
  // forbids the cascading-render pattern).
  useEffect(() => {
    if (!manualOn || custPhone.length !== 10) return
    const seq = ++lookupSeq.current
    const timer = setTimeout(async () => {
      try {
        const res = await authedFetch(`/api/super-admin/bookings/manual?phone=${custPhone}`, { session: true })
        if (lookupSeq.current !== seq) return
        if (!res.ok) {
          setLookup('error')
          setPlayerName('')
          return
        }
        const data = await res.json().catch(() => null)
        if (lookupSeq.current !== seq) return
        if (data?.registered) {
          setLookup('player')
          setPlayerName(typeof data.name === 'string' ? data.name : '')
          // The account name wins; the typed name is ignored for a player.
          setCustName('')
          setNameBad(false)
        } else {
          setLookup('walkin')
          setPlayerName('')
        }
      } catch {
        if (lookupSeq.current === seq) {
          setLookup('error')
          setPlayerName('')
        }
      }
    }, 350)
    return () => {
      clearTimeout(timer)
      lookupSeq.current += 1
    }
  }, [custPhone, manualOn])

  // Walk-in / unknown / checking: every extra is collected now with the
  // slot hand. A verified player may switch any line to "pay in app".
  const forcePaidExtras = (mode: 'cash' | 'gpay') => {
    const want: ExtraMode = mode === 'cash' ? 'cash' : 'online'
    setExtras((prev) => (prev.every((x) => x.mode === want) ? prev : prev.map((x) => ({ ...x, mode: want }))))
  }

  const onPhoneChange = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 10)
    setCustPhone(digits)
    setPhoneBad(false)
    setNameBad(false)
    setPlayerName('')
    setLookup(digits.length === 10 ? 'checking' : 'idle')
    setManualFailed(false)
    setManualError('')
    forcePaidExtras(payMode)
  }

  const choosePayMode = (next: 'cash' | 'gpay') => {
    setPayMode(next)
    setManualFailed(false)
    setManualError('')
    if (lookup !== 'player') forcePaidExtras(next)
  }

  const addExtra = () => {
    if (extras.length >= 20) return
    setExtras((prev) => [
      ...prev,
      { id: crypto.randomUUID(), label: '', rupees: '', mode: payMode === 'cash' ? 'cash' : 'online' },
    ])
    setManualFailed(false)
    setManualError('')
  }

  const patchExtra = (id: string, patch: Partial<ManualExtra>) => {
    setExtras((prev) => prev.map((x) => (x.id === id ? { ...x, ...patch } : x)))
    setManualFailed(false)
    setManualError('')
  }

  const removeExtra = (id: string) => {
    setExtras((prev) => prev.filter((x) => x.id !== id))
    setManualFailed(false)
    setManualError('')
  }

  const toggleManual = () => {
    if (busy) return
    const turningOn = !manualOn
    setManualOn((v) => !v)
    setPicks([])
    setExtras([])
    setNameBad(false)
    setPhoneBad(false)
    setManualFailed(false)
    setManualError('')
    setDoneOrder(null)
    if (turningOn) {
      setPlayerName('')
      setLookup(custPhone.length === 10 ? 'checking' : 'idle')
    }
  }

  const advanceDay = useCallback(() => {
    setDate(addDays(date, 1))
  }, [date])

  const togglePick = (court: CourtSlots, s: SlotBlock) => {
    if (s.closed || s.taken || s.held || isElapsed(s)) return
    setDoneOrder(null)
    setPicks((prev) => {
      const at = prev.findIndex((p) => p.courtId === court.id && p.start === s.start)
      if (at >= 0) return prev.filter((_, i) => i !== at)
      return [...prev, { courtId: court.id, courtName: court.name, start: s.start, end: s.end, price: s.pricePaise }]
    })
  }

  const onManualConfirm = async () => {
    if (busy || confirming.current) return
    const playerMode = lookup === 'player'
    const name = playerMode ? playerName.trim() : custName.trim()
    const digits = custPhone.replace(/\D/g, '')
    const nameOk = lookup !== 'walkin' || (name.length >= 1 && name.length <= 100)
    const phoneOk = /^[6-9]\d{9}$/.test(digits)
    const markedExtras = extras.map((x) => ({
      ...x,
      labelBad: x.label.trim().length === 0,
      amountBad: !x.rupees || !Number.isFinite(Number(x.rupees)) || extraPaise(x) <= 0,
    }))
    const extrasOk = markedExtras.every((x) => !x.labelBad && !x.amountBad)
    setNameBad(!nameOk)
    setPhoneBad(!phoneOk)
    setExtras(markedExtras)
    setManualFailed(false)
    setManualError('')
    if (!nameOk || !phoneOk || picks.length === 0 || !extrasOk) return
    confirming.current = true
    setBusy(true)
    try {
      if (!cartKey.current) cartKey.current = crypto.randomUUID()
      const body = {
        customerName: playerMode ? '' : name,
        phone: digits,
        sport: sportSlug,
        date,
        method: payMode,
        slots: picks.map((p) => ({ courtId: p.courtId, slotStart: p.start })),
        extras: markedExtras.map((x) => ({
          label: x.label.trim(),
          amountPaise: extraPaise(x),
          paymentMode: effectiveExtraMode(x),
        })),
      }
      // A key answers only the cart it was minted for. If the server says
      // the saved key belongs to a different cart (a stale key after a
      // failed attempt), take a fresh key and submit the cart on screen —
      // the staff always get the sale they see, never an older one.
      let res = await authedFetch('/api/super-admin/bookings/manual', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...body, key: cartKey.current }),
        session: true,
      })
      if (res.status === 409) {
        const pre = await res.clone().json().catch(() => null)
        if (pre?.code === 'key-mismatch') {
          cartKey.current = crypto.randomUUID()
          res = await authedFetch('/api/super-admin/bookings/manual', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...body, key: cartKey.current }),
            session: true,
          })
        }
      }
      if (!res.ok) {
        const data = await res.json().catch(() => null)
        if (data?.code === 'taken') {
          toast.show({ title: copy.manualTakenLabel, body: '', tone: 'error' })
          setPicks([])
          cartKey.current = null
        } else {
          if (data?.code === 'no-account') setManualError(copy.manualNoAccountHint)
          else if (data?.code === 'extras-method') setManualError(copy.manualExtrasMethodErr)
          if (data?.field === 'customerName') setNameBad(true)
          setManualFailed(true)
        }
        refresh()
        return
      }
      toast.show({ title: copy.manualDoneTitle, body: '', tone: 'success' })
      const done = await res.json().catch(() => null)
      const doneOrderId = typeof done?.orderId === 'string' ? done.orderId : ''
      const doneIds = Array.isArray(done?.bookingIds) ? done.bookingIds : []
      const doneTotal = typeof done?.paidNow === 'number' ? done.paidNow : collectNowPaise
      const donePending = typeof done?.pendingTotal === 'number' ? done.pendingTotal : pendingExtrasPaise
      if (doneOrderId) {
        setDoneOrder({
          orderId: doneOrderId,
          total: doneTotal,
          pending: donePending,
          count: doneIds.length > 0 ? doneIds.length : picks.length,
        })
      }
      setPicks([])
      setExtras([])
      setCustName('')
      setCustPhone('')
      setLookup('idle')
      setPlayerName('')
      cartKey.current = null
      refresh()
    } finally {
      confirming.current = false
      setBusy(false)
    }
  }

  const refundBoxCopy = {
    recordLabel: copy.refundRecordLabel,
    amountLabel: copy.refundAmountLabel,
    amountHint: copy.refundAmountHint,
    modeLabel: copy.refundModeLabel,
    cashLabel: copy.refundCashLabel,
    gpayLabel: copy.refundGPayLabel,
    noteLabel: copy.refundNoteLabel,
    notePlaceholder: copy.refundNotePlaceholder,
    saveLabel: copy.refundSaveLabel,
    editLabel: copy.refundEditLabel,
    savedTitle: copy.refundSavedTitle,
    errLabel: copy.refundErrLabel,
    paidRowLabel: copy.refundsPaidRowLabel,
    titleLabel: copy.refundsTitleLabel,
    emptyLabel: copy.refundsEmptyLabel,
    loadingLabel: copy.refundsLoadingLabel,
    prevLabel: copy.refundsPrevLabel,
    nextLabel: copy.refundsNextLabel,
  }
  const [shuts, setShuts] = useState<ShutRow[]>([])
  const [shutNote, setShutNote] = useState('')
  const [shutBad, setShutBad] = useState(false)
  const [panelNote, setPanelNote] = useState('')
  const [panelBad, setPanelBad] = useState(false)

  // Single-court grid (court page) opens the slot dialog, which carries its
  // own Refunds menu for shut blocks — those rows skip the per-row menu so
  // it is not shown twice. Whole-court rows keep theirs: no dialog covers
  // the full-court scope.
  const rowRefunds = !(editable && courtId)

  const inr = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN')}`
  const bookedAtLabel = (iso: string) => {
    const d = new Date(iso)
    if (!Number.isFinite(d.getTime())) return iso
    return d.toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
  }

  // One badge per tile. The state order lives in lib/slot-state.js so the
  // grid never has to decide which claim wins; this only picks the words.
  // Shut blocks carry their own line, so they never reach this.
  const stateBadge = (state: string) =>
    state === 'booked'
      ? copy.slotBookedLabel
      : state === 'held'
        ? copy.slotHeldLabel
        : state === 'passed'
          ? copy.slotPassedLabel
          : null

  // Elapsed blocks are history: past dates, or today's blocks already
  // started. The clock is the venue's (Asia/Kolkata), so the server render
  // and the browser agree — never the device timezone.
  const todayStr = venueToday()
  const isElapsed = useCallback(
    (s: SlotBlock) => date < venueToday() || isSlotElapsed(date, s.start),
    [date],
  )

  // Counter mode needs something to sell: if every slot of the picked
  // day already started, step to the next day instead of showing a dead
  // grid. Viewing (mode off) never jumps.
  useEffect(() => {
    if (!manualOn || !courts || date !== venueToday()) return
    const all = courts.flatMap((c) => c.slots)
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time date step when the day is fully elapsed, same mount-sync class as the drawer close
    if (all.length > 0 && all.every((s) => isElapsed(s))) advanceDay()
  }, [manualOn, courts, date, advanceDay, isElapsed])

  useEffect(() => {
    let live = true
    const run = async () => {
      setFailed(false)
      setLoading(true)
      const url =
        `/api/super-admin/slots?sport=${encodeURIComponent(sportSlug)}&date=${date}` +
        (courtId ? `&court=${encodeURIComponent(courtId)}` : '')
      try {
        const res = await authedFetch(url, {
          session: true,
        })
        if (!live) return
        if (!res.ok) {
          setFailed(true)
          setCourts(null)
          setLoading(false)
          return
        }
        const data = await res.json()
        setCourts(data.courts ?? [])
        setDisabledNote(typeof data.disabledNote === 'string' ? data.disabledNote : null)
        setLoading(false)
        if (editable || sportClosable) {
          try {
            const shutRes = await authedFetch(`/api/super-admin/closures?date=${date}`, { session: true })
            if (!live) return
            if (shutRes.ok) {
              const shutData = await shutRes.json()
              setShuts(Array.isArray(shutData.closures) ? shutData.closures : [])
            }
          } catch {
            // Shut list is decoration; the grid already priced from it.
          }
        }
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
  }, [sportSlug, date, reloadKey, courtId, editable, sportClosable])

  useEffect(() => {
    const bump = () => {
      setReloadKey((k) => k + 1)
    }
    try {
      window.addEventListener('saif-catalog-changed', bump)
    } catch {
      // Non-browser render: no catalog events.
    }
    return () => {
      try {
        window.removeEventListener('saif-catalog-changed', bump)
      } catch {
        // Already gone.
      }
    }
  }, [])

  const retry = () => {
    setReloadKey((k) => k + 1)
  }

  // Read-only: the order of one booked block, for the details popup.
  const openOrder = async (court: CourtSlots, s: SlotBlock) => {
    setOrderPanel({ courtName: court.name, start: s.start, end: s.end, loading: true, failed: false, order: null })
    const mine = (prev: SlotOrderPanel | null) => prev !== null && prev.courtName === court.name && prev.start === s.start
    try {
      const res = await authedFetch(
        `/api/super-admin/bookings/slot?date=${encodeURIComponent(date)}&court=${encodeURIComponent(court.id)}&start=${encodeURIComponent(s.start)}`,
        { session: true },
      )
      if (!res.ok) {
        setOrderPanel((prev) => (mine(prev) ? { ...prev!, loading: false, failed: true } : prev))
        return
      }
      const data = await res.json().catch(() => null)
      const order = (data?.order ?? null) as SlotOrderView | null
      setOrderPanel((prev) => (mine(prev) ? { ...prev!, loading: false, failed: false, order } : prev))
    } catch {
      setOrderPanel((prev) => (mine(prev) ? { ...prev!, loading: false, failed: true } : prev))
    }
  }

  const openEditor = (court: CourtSlots, s: SlotBlock) => {
    setEditing({ courtId: court.id, courtName: court.name, start: s.start, end: s.end, current: s.pricePaise, hasOverride: s.override !== null, shutNote: s.closedNote, shutId: s.closedId })
    setBlockRefundsFor(null)
    setShutConfirm(null)
    setPrice((s.pricePaise / 100).toString())
    setPriceBad(false)
    setBlocked(false)
    setElapsedMsg(false)
    setShutNote('')
    setShutBad(false)
  }

  const closeEditor = () => {
    if (busy) return
    setEditing(null)
    setBlockRefundsFor(null)
    setShutConfirm(null)
    setPriceBad(false)
    setBlocked(false)
    setElapsedMsg(false)
    setShutNote('')
    setShutBad(false)
  }

  const refresh = () => {
    setReloadKey((k) => k + 1)
  }

  const onShutBlock = async () => {
    if (!editing || busy) return
    if (shutNote.trim().length < 1 || shutNote.trim().length > 300) {
      setShutBad(true)
      return
    }
    setBusy(true)
    setShutBad(false)
    try {
      // A shut block with live bookings names them first so the tap
      // stays deliberate.
      const counts = await probeCounts(editing.courtId, editing.start, editing.end)
      if (counts && counts.live > 0) {
        setShutConfirm({
          kind: 'block',
          courtId: editing.courtId,
          start: editing.start,
          end: editing.end,
          live: counts.live,
          note: shutNote.trim(),
          sample: counts.sample,
        })
        return
      }
      const res = await authedFetch('/api/super-admin/closures', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date,
          note: shutNote.trim(),
          sport: sportSlug,
          court: editing.courtId,
          start: editing.start,
          end: editing.end,
        }),
        session: true,
      })
      if (!res.ok) return
      toast.show({ title: copy.closeSavedTitle, body: '', tone: 'success' })
      setEditing(null)
      setShutNote('')
      refresh()
    } finally {
      setBusy(false)
    }
  }

  const onReopenEditor = async () => {
    if (!editing || !editing.shutId || busy) return
    await onReopen(editing.shutId)
  }

  const onReopen = async (id: string | null) => {
    if (!id || busy) return
    setBusy(true)
    try {
      const res = await authedFetch('/api/super-admin/closures', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
        session: true,
      })
      if (!res.ok) return
      toast.show({ title: copy.closeRemovedTitle, body: '', tone: 'success' })
      setEditing(null)
      setShutNote('')
      setShutConfirm(null)
      refresh()
    } finally {
      setBusy(false)
    }
  }

  const reasonMessage = (code: string | null) =>
    code === 'elapsed'
      ? copy.dayElapsedLabel
      : code === 'invalid'
        ? copy.dayInvalidLabel
        : code === 'slow-down'
          ? copy.dayBusyLabel
          : code
            ? copy.dayRetryLabel
            : copy.failedLabel

  const probeCounts = async (courtId?: string, start?: string, end?: string) => {
    let q = `/api/super-admin/bookings/day-cancel?date=${date}&sport=${encodeURIComponent(sportSlug)}`
    if (courtId) q += `&court=${encodeURIComponent(courtId)}`
    if (start && end) q += `&start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`
    const res = await authedFetch(q, { session: true })
    if (!res.ok) return null
    const data = await res.json().catch(() => null)
    if (typeof data?.live !== 'number' || !Array.isArray(data?.sample)) return null
    return data as { live: number; sample: Array<{ playerName: string; slotStart: string; courtName: string; paidLabel: string }> }
  }

  const onShutCourt = async (id: string) => {
    if (busy) return
    if (panelNote.trim().length < 1 || panelNote.trim().length > 300) {
      setPanelBad(true)
      return
    }
    setBusy(true)
    setPanelBad(false)
    try {
      // A shut court with live bookings names them first so the tap
      // stays deliberate. Shutting only ever blocks.
      const counts = await probeCounts(id)
      if (counts && counts.live > 0) {
        setShutConfirm({ kind: 'court', courtId: id, live: counts.live, note: panelNote.trim(), sample: counts.sample })
        return
      }
      const res = await authedFetch('/api/super-admin/closures', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date, note: panelNote.trim(), sport: sportSlug, court: id, start: null, end: null }),
        session: true,
      })
      if (!res.ok) return
      toast.show({ title: copy.closeSavedTitle, body: '', tone: 'success' })
      setPanelNote('')
      refresh()
    } finally {
      setBusy(false)
    }
  }

  const onShutConfirm = async () => {
    if (!shutConfirm || busy) return
    setBusy(true)
    try {
      // Shutting only ever blocks — bookings are refunded one by one
      // from the list below. The count just names the workload.
      const res = await authedFetch('/api/super-admin/closures', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date,
          note: shutConfirm.note,
          sport: sportSlug,
          court: shutConfirm.courtId ?? null,
          start: shutConfirm.start ?? null,
          end: shutConfirm.end ?? null,
        }),
        session: true,
      })
      if (!res.ok) {
        const data = await res.json().catch(() => null)
        toast.show({ title: reasonMessage(typeof data?.code === 'string' ? data.code : null), body: '', tone: 'error' })
        setShutConfirm(null)
        return
      }
      const created = (await res.json().catch(() => null)) as { id?: unknown } | null
      toast.show({ title: copy.closeSavedTitle, body: '', tone: 'success' })
      if (shutConfirm.kind === 'block') {
        setEditing(null)
        setShutNote('')
      } else {
        setPanelNote('')
      }
      // The new row opens its own refunds — the staff lands straight on
      // the handover checklist. A beat for the list to repaint first.
      const newId = typeof created?.id === 'string' ? created.id : null
      setShutConfirm(null)
      refresh()
      if (newId) {
        setExpandedRefund(newId)
        window.setTimeout(() => {
          try {
            document.getElementById(`shut-${newId}`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
          } catch {
            // Scroll is decoration; the list already opened.
          }
        }, 600)
      }
    } finally {
      setBusy(false)
    }
  }

  const onShutSport = async () => {
    if (busy) return
    if (panelNote.trim().length < 1 || panelNote.trim().length > 300) {
      setPanelBad(true)
      return
    }
    setBusy(true)
    setPanelBad(false)
    try {
      const counts = await probeCounts()
      if (counts && counts.live > 0) {
        setShutConfirm({ kind: 'sport', live: counts.live, note: panelNote.trim(), sample: counts.sample })
        return
      }
      const res = await authedFetch('/api/super-admin/closures', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date, note: panelNote.trim(), sport: sportSlug, court: null, start: null, end: null }),
        session: true,
      })
      if (!res.ok) return
      toast.show({ title: copy.closeSavedTitle, body: '', tone: 'success' })
      setPanelNote('')
      refresh()
    } finally {
      setBusy(false)
    }
  }

  const onSave = async () => {
    if (!editing || busy) return
    const n = Number(price)
    if (!Number.isFinite(n) || n < 0) {
      setPriceBad(true)
      setBlocked(false)
      return
    }
    setBusy(true)
    setPriceBad(false)
    setBlocked(false)
    setElapsedMsg(false)
    try {
      const res = await authedFetch('/api/super-admin/slot-prices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courtId: editing.courtId,
          date,
          slotStart: editing.start,
          pricePaise: Math.round(n * 100),
        }),
        session: true,
      })
      if (!res.ok) {
        const data = await res.json().catch(() => null)
        if (data?.code === 'disabled') setBlocked(true)
        else if (data?.code === 'elapsed') setElapsedMsg(true)
        else setPriceBad(true)
        return
      }
      toast.show({ title: copy.savedTitle, body: '', tone: 'success' })
      setEditing(null)
      refresh()
    } finally {
      setBusy(false)
    }
  }

  const onClear = async () => {
    if (!editing || busy) return
    setBusy(true)
    setPriceBad(false)
    setBlocked(false)
    setElapsedMsg(false)
    try {
      const res = await authedFetch('/api/super-admin/slot-prices', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ courtId: editing.courtId, date, slotStart: editing.start }),
        session: true,
      })
      if (!res.ok) {
        const data = await res.json().catch(() => null)
        if (data?.code === 'disabled') setBlocked(true)
        else if (data?.code === 'elapsed') setElapsedMsg(true)
        else setPriceBad(true)
        return
      }
      toast.show({ title: copy.clearedTitle, body: '', tone: 'success' })
      setEditing(null)
      refresh()
    } finally {
      setBusy(false)
    }
  }

  const onClearScope = async (scope: 'day' | 'all') => {
    if (busy || !courtId) return
    setBusy(true)
    try {
      const res = await authedFetch('/api/super-admin/slot-prices', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(scope === 'all' ? { courtId, date, applyToAll: true } : { courtId, date, scope }),
        session: true,
      })
      if (!res.ok) return
      const data = await res.json().catch(() => null)
      const n = typeof data?.cleared === 'number' ? data.cleared : 0
      toast.show({ title: copy.appliedTitle, body: `${n}`, tone: 'success' })
      setConfirmClear(null)
      refresh()
    } finally {
      setBusy(false)
    }
  }

  const specialCount = courts?.reduce((n, c) => n + c.slots.filter((s) => s.override !== null).length, 0) ?? 0

  // Count-confirm for a shut with live bookings. Sport/court confirms sit
  // at the top next to their panels; a block confirm lives inside the slot
  // dialog right under "Close this block" so the staff never has to scroll
  // up to find it.
  const shutConfirmBox =
    shutConfirm === null ? null : (
      <div className="mt-4 rounded-2xl bg-red/[0.07] px-4 py-3.5 ring-1 ring-red/40" role="alertdialog" aria-label={copy.withBookingsTitle}>
        <p className="text-[13px] font-extrabold text-red-100">
          {copy.withBookingsTitle} · {date}
        </p>
        <p className="mt-0.5 text-[13px] font-bold text-red-100/80 tabular-nums">
          <span className="text-base font-black text-white">{shutConfirm.live}</span> {copy.withBookingsLine}
        </p>
        <ul className="mt-2 space-y-1">
          {shutConfirm.sample.map((b, i) => (
            <li key={`${b.playerName}-${b.courtName}-${b.slotStart}-${i}`} className="flex items-center justify-between gap-3 rounded-xl bg-black/30 px-3 py-2 text-[12px] font-bold text-white/85 ring-1 ring-white/10 tabular-nums">
              <span className="truncate">{b.playerName} · {b.courtName} · {b.slotStart}</span>
              <span className="shrink-0 text-white/60">{b.paidLabel}</span>
            </li>
          ))}
        </ul>
        {shutConfirm.live > shutConfirm.sample.length && (
          <p className="mt-1.5 text-[11px] font-bold text-white/45 tabular-nums">
            +{shutConfirm.live - shutConfirm.sample.length} more — the full list opens after shutting.
          </p>
        )}
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            suppressHydrationWarning
            type="button"
            onClick={() => setShutConfirm(null)}
            disabled={busy}
            className="flex min-h-[52px] items-center justify-center rounded-2xl bg-white/[0.06] px-4 text-[14px] font-extrabold text-white ring-1 ring-white/15 transition-all hover:bg-white/[0.1] active:scale-[0.99]"
          >
            {copy.cancelLabel}
          </button>
          <button
            suppressHydrationWarning
            type="button"
            onClick={onShutConfirm}
            disabled={busy}
            aria-disabled={busy}
            className="flex min-h-[52px] items-center justify-center rounded-2xl bg-red px-4 text-[14px] font-black text-white transition-all hover:brightness-110 active:scale-[0.99] disabled:opacity-60"
          >
            {copy.withBookingsYes}
          </button>
        </div>
      </div>
    )

  return (
    <section aria-label={copy.titleLabel} className="mt-6 rounded-3xl bg-white/[0.02] p-5 ring-1 ring-white/10">
      <h2 className="text-lg font-extrabold text-white">{copy.titleLabel}</h2>
      <p className="mt-1 text-[13px] leading-relaxed text-white/55">{copy.bodyLabel}</p>
      {/* One colour per slot case, drawn from the same table as the tiles.
          Always visible so the grid reads the same way in every mode. */}
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {(
          [
            ['free', copy.manualFreeLabel],
            ['peak', copy.peakLabel],
            ['special', copy.specialLabel],
            ['booked', copy.slotBookedLabel],
            ['held', copy.slotHeldLabel],
            ['passed', copy.slotPassedLabel],
            ['closed', copy.slotClosedLabel],
          ] as Array<[SlotToneKey, string]>
        ).map(([key, text]) => (
          <span
            key={key}
            className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.03] px-2.5 py-1 text-[11px] font-extrabold text-white/60 ring-1 ring-white/10"
          >
            <span
              aria-hidden
              className={`relative inline-block h-3 w-3 shrink-0 overflow-hidden rounded-[3px] ring-1 ${slotTone[key].tile}`}
            >
              <span className={`absolute inset-y-0 left-0 w-1 ${slotTone[key].bar}`} />
            </span>
            {text}
          </span>
        ))}
      </div>
      {manualBooking && (
        <div className="mt-3 rounded-2xl bg-white/[0.02] p-3.5 ring-1 ring-white/10">
          <button
            suppressHydrationWarning
            type="button"
            onClick={toggleManual}
            disabled={busy}
            aria-expanded={manualOn}
            className={`flex min-h-[52px] w-full items-center justify-between gap-3 rounded-2xl px-4 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-[0.99] disabled:opacity-60 ${
              manualOn ? 'bg-red/15 ring-1 ring-red/50' : 'bg-white/[0.03] ring-1 ring-white/10 hover:bg-white/[0.06]'
            }`}
          >
            <span>
              <span className={`block text-[14px] font-extrabold ${manualOn ? 'text-white' : 'text-white/85'}`}>{copy.manualLabel}</span>
              <span className="mt-0.5 block text-[12px] font-semibold leading-snug text-white/50">{copy.manualHint}</span>
            </span>
            <span
              aria-hidden
              className={`relative h-7 w-12 shrink-0 rounded-full transition-all ${manualOn ? 'bg-red' : 'bg-white/10'}`}
            >
              <span
                className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-all ${manualOn ? 'left-6' : 'left-1'}`}
              />
            </span>
          </button>
        </div>
      )}
      <div className="mt-4 max-w-xs">
        <label className={label} htmlFor="slots-date">
          {copy.dateLabel}
        </label>
        <input
          suppressHydrationWarning
          id="slots-date"
          type="date"
          value={date}
          min={todayStr}
          onChange={(e) => setDate(e.target.value)}
          className={field}
        />
        <p className="mt-1.5 text-xs text-white/45">{copy.dateHint}</p>
        <p className="mt-1 text-xs font-bold text-white/70">
          Current: <span className="text-white">{date}</span>
        </p>
      </div>

      {shutConfirm !== null && shutConfirm.kind !== 'block' && shutConfirmBox}

      {sportClosable && courts !== null && (
        <div className="mt-4 rounded-2xl bg-slate-500/[0.07] p-4 ring-1 ring-slate-400/25">
          <p className="text-[14px] font-extrabold text-white">{copy.closeSportHeading}</p>
          <p className="mt-1 text-xs leading-relaxed text-white/60">{copy.closeSportBody}</p>
          {shuts.filter((r) => r.sport === sportSlug && r.court === null).length > 0 ? (
            <ul className="mt-2.5 space-y-1.5">
              {shuts
                .filter((r) => r.sport === sportSlug && r.court === null)
                .map((r) => (
                  <li
                    key={r.id ?? `${r.start ?? 'full'}`}
                    id={r.id ? `shut-${r.id}` : undefined}
                    className="rounded-xl bg-black/30 px-3 py-2 ring-1 ring-white/10"
                  >
                    <div className="flex items-center gap-2">
                    <p className="min-w-0 flex-1 truncate text-[13px] font-bold text-slate-200">
                      {r.start !== null ? `${r.start}–${r.end}` : copy.closeFullSportLabel} · {r.note}
                    </p>
                    <button
                      suppressHydrationWarning
                      type="button"
                      onClick={() => onReopen(r.id)}
                      disabled={busy}
                      className="flex min-h-[44px] shrink-0 items-center rounded-full px-4 text-[13px] font-bold text-white ring-1 ring-white/15 transition-all hover:bg-white/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-[0.99] disabled:opacity-60"
                    >
                      {copy.reopenLabel}
                    </button>
                    </div>
                    <RefundExpander
                      open={expandedRefund === (r.id ?? 'sport')}
                      onToggle={() => setExpandedRefund(expandedRefund === (r.id ?? 'sport') ? null : (r.id ?? 'sport'))}
                      label={copy.refundsTitleLabel}
                    >
                      <RefundBox
                        date={date}
                        sport={sportSlug}
                        court={null}
                        start={r.start}
                        end={r.end}
                        copy={refundBoxCopy}
                      />
                    </RefundExpander>
                  </li>
                ))}
            </ul>
          ) : (
            <p className="mt-2 text-xs font-semibold text-white/45">{copy.closeEmptyLabel}</p>
          )}
          <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
            <input
              suppressHydrationWarning
              value={panelNote}
              onChange={(e) => {
                setPanelNote(e.target.value)
                setPanelBad(false)
              }}
              aria-invalid={panelBad}
              placeholder={copy.closeNotePlaceholder}
              aria-label={copy.closeNoteLabel}
              className="min-h-[44px] flex-1 rounded-2xl bg-white/[0.04] px-4 text-[14px] font-semibold text-white placeholder:font-normal placeholder:text-white/30 ring-1 ring-white/10 transition-all focus:bg-white/[0.06] focus:outline-none focus:ring-2 focus:ring-red aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-red"
            />
            <button
              suppressHydrationWarning
              type="button"
              onClick={onShutSport}
              disabled={busy}
              className={`${btn} bg-slate-400/15 text-slate-100 ring-slate-300/30 hover:bg-slate-400/25 sm:w-auto`}
            >
              {copy.closeSportLabel}
            </button>
          </div>
          {panelBad && (
            <p role="alert" className="mt-1.5 text-[13px] font-bold text-red-200">
              {copy.closeErrNoteLabel}
            </p>
          )}
        </div>
      )}

      {editable && courts !== null && (
        <div className="mt-4 rounded-2xl bg-violet-400/[0.07] p-4 ring-1 ring-violet-300/30">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[14px] font-extrabold text-white">
              {copy.applyAllTitle} ·{' '}
              <span className="rounded-full bg-violet-400/15 px-2.5 py-0.5 text-[12px] text-violet-100 ring-1 ring-violet-300/40">
                {specialCount} {copy.specialLabel}
              </span>
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                suppressHydrationWarning
                type="button"
                onClick={() => setConfirmClear('day')}
                disabled={busy || specialCount === 0}
                className={`${btn} bg-white/[0.05] text-white ring-white/15 hover:bg-white/[0.09]`}
              >
                {copy.clearDayLabel}
              </button>
              <button
                suppressHydrationWarning
                type="button"
                onClick={() => setConfirmClear('all')}
                disabled={busy || specialCount === 0}
                className={`${btn} bg-gradient-to-b from-red to-[#a31212] px-5 text-white shadow-[0_8px_24px_rgba(220,38,38,0.45)] hover:scale-[1.02]`}
              >
                {copy.clearAllLabel}
              </button>
            </div>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-white/60">{copy.applyAllHint}</p>
          {confirmClear !== null && (
            <div className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl bg-black/30 p-3 ring-1 ring-red/30">
              <span className="text-xs font-bold text-amber-200">{confirmClear === 'day' ? copy.confirmDay : copy.confirmAll}</span>
              <button
                suppressHydrationWarning
                type="button"
                onClick={() => onClearScope(confirmClear)}
                disabled={busy}
                className={`${btn} bg-red px-5 text-white ring-red/40 hover:scale-[1.02]`}
              >
                {busy ? copy.savingLabel : confirmClear === 'day' ? copy.clearDayLabel : copy.clearAllLabel}
              </button>
              <button
                suppressHydrationWarning
                type="button"
                onClick={() => setConfirmClear(null)}
                disabled={busy}
                className={`${btn} text-white/70 ring-white/15 hover:bg-white/[0.05]`}
              >
                {copy.cancelLabel}
              </button>
            </div>
          )}
        </div>
      )}

      {failed && (
        <p role="alert" className="mt-4 rounded-2xl bg-red/10 px-4 py-3 text-sm font-bold text-red-200 ring-1 ring-red/40">
          {copy.failedLabel}{' '}
          <button suppressHydrationWarning type="button" onClick={retry} className="underline underline-offset-2">
            Retry
          </button>
        </p>
      )}

      {!failed && loading && courts === null && (
        <p className="mt-4 rounded-2xl bg-white/[0.03] px-4 py-3 text-sm font-bold text-white/60 ring-1 ring-white/10">
          {copy.loadingLabel}
        </p>
      )}

      {!failed && courts !== null && courts.every((c) => c.slots.length === 0) && (
        <p className="mt-4 rounded-2xl bg-white/[0.03] px-4 py-3 text-sm font-bold text-white/60 ring-1 ring-white/10">
          {disabledNote ? `${copy.closedLabel} ${disabledNote}` : copy.emptyLabel}
        </p>
      )}

      {!failed &&
        courts !== null &&
        courts.map((court) => (
          <div key={court.id} className="mt-5 rounded-2xl bg-white/[0.02] p-4 ring-1 ring-white/10">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="min-w-0 flex-1 truncate text-[15px] font-extrabold text-white">
                <Link
                  href={`/super-admin/sports/${sportSlug}/${court.id}`}
                  className="transition-colors hover:text-white hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red"
                >
                  {court.name} <span aria-hidden>›</span>
                </Link>
              </h3>
              <p className="text-xs font-bold text-white/50">
                {court.slots.length} × {court.slotLengthMinutes} min
              </p>
            </div>
            {court.slots.length > 0 && court.slots.every((s) => s.closed) && (
              <p className="mt-2 rounded-xl bg-slate-500/10 px-3 py-2 text-[12px] font-bold text-slate-200 ring-1 ring-slate-400/30">
                {copy.closedLabel}
                {court.slots[0]?.closedNote ? ` · ${court.slots[0]?.closedNote}` : ''}
              </p>
            )}
            {editable && (
              <div className="mt-3 rounded-2xl bg-slate-500/[0.07] p-3.5 ring-1 ring-slate-400/25">
                {shuts.filter((r) => r.court === court.id).length > 0 ? (
                  <div>
                    <p className="text-[12px] font-extrabold uppercase tracking-[0.12em] text-slate-300">{copy.closeListLabel}</p>
                    <ul className="mt-2 space-y-1.5">
                      {shuts
                        .filter((r) => r.court === court.id)
                        .map((r) => (
                          <li
                            key={r.id ?? `${r.start ?? 'full'}`}
                            id={r.id ? `shut-${r.id}` : undefined}
                            className="rounded-xl bg-black/30 px-3 py-2 ring-1 ring-white/10"
                          >
                            <div className="flex items-center gap-2">
                            <p className="min-w-0 flex-1 truncate text-[13px] font-bold text-slate-200">
                              {r.start !== null ? `${r.start}–${r.end}` : copy.closeFullCourtLabel} · {r.note}
                            </p>
                            <button
                              suppressHydrationWarning
                              type="button"
                              onClick={() => onReopen(r.id)}
                              disabled={busy}
                              className="flex min-h-[44px] shrink-0 items-center rounded-full px-4 text-[13px] font-bold text-white ring-1 ring-white/15 transition-all hover:bg-white/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-[0.99] disabled:opacity-60"
                            >
                              {copy.reopenLabel}
                            </button>
                            </div>
                            {rowRefunds || r.start === null ? (
                              <RefundExpander
                                open={expandedRefund === (r.id ?? `${court.id}-full`)}
                                onToggle={() => setExpandedRefund(expandedRefund === (r.id ?? `${court.id}-full`) ? null : (r.id ?? `${court.id}-full`))}
                                label={copy.refundsTitleLabel}
                              >
                                <RefundBox
                                  date={date}
                                  sport={sportSlug}
                                  court={court.id}
                                  start={r.start}
                                  end={r.end}
                                  copy={refundBoxCopy}
                                />
                              </RefundExpander>
                            ) : null}
                          </li>
                        ))}
                    </ul>
                  </div>
                ) : (
                  <p className="text-xs font-semibold text-white/45">{copy.closeEmptyLabel}</p>
                )}
                <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
                  <input
                    suppressHydrationWarning
                    value={panelNote}
                    onChange={(e) => {
                      setPanelNote(e.target.value)
                      setPanelBad(false)
                    }}
                    aria-invalid={panelBad}
                    placeholder={copy.closeNotePlaceholder}
                    aria-label={copy.closeNoteLabel}
                    className="min-h-[44px] flex-1 rounded-2xl bg-white/[0.04] px-4 text-[14px] font-semibold text-white placeholder:font-normal placeholder:text-white/30 ring-1 ring-white/10 transition-all focus:bg-white/[0.06] focus:outline-none focus:ring-2 focus:ring-red aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-red"
                  />
                  <button
                    suppressHydrationWarning
                    type="button"
                    onClick={() => onShutCourt(court.id)}
                    disabled={busy}
                    className={`${btn} bg-slate-400/15 text-slate-100 ring-slate-300/30 hover:bg-slate-400/25 sm:w-auto`}
                  >
                    {copy.closeCourtLabel}
                  </button>
                </div>
                {panelBad && (
                  <p role="alert" className="mt-1.5 text-[13px] font-bold text-red-200">
                    {copy.closeErrNoteLabel}
                  </p>
                )}
              </div>
            )}
            <ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {court.slots.map((s) => {
                const special = s.override !== null
                const elapsed = isElapsed(s)
                const gone = editable === true && elapsed
                const shut = s.closed
                const free = !shut && !s.taken && !s.held && !elapsed
                const picked = manualOn && picks.some((p) => p.courtId === court.id && p.start === s.start)
                // State first, price last: a sold or shut block must never
                // read like a free one.
                // The counter pick wins its own tile; otherwise the shared
                // state order (closed > booked > held > passed) picks the
                // colour, and a free tile then shows its price case.
                const state = slotDisplayState({ closed: shut, taken: s.taken, held: s.held, elapsed })
                const tone = picked
                  ? slotTone.picked
                  : state === 'free'
                    ? special
                      ? slotTone.special
                      : s.peak
                        ? slotTone.peak
                        : slotTone.free
                    : slotTone[state as 'booked' | 'held' | 'closed' | 'passed']
                const badge = stateBadge(state)
                const titleText = shut ? (s.closedNote ?? copy.slotClosedLabel) : elapsed ? copy.elapsedLabel : undefined
                const inner = (
                  <>
                    <span aria-hidden className={`absolute inset-y-0 left-0 w-1 rounded-l-[inherit] ${tone.bar}`} />
                    <p className="text-[13px] font-extrabold text-white">
                      {s.start}–{s.end}
                    </p>
                    {shut ? (
                      <p className="mt-0.5 text-[13px] font-bold text-slate-300">
                        <span className="text-[11px] font-extrabold uppercase tracking-wide">· {copy.slotClosedLabel}</span>
                        {s.closedNote && <span className="mt-0.5 block truncate text-[11px] font-semibold text-slate-400">{s.closedNote}</span>}
                      </p>
                    ) : (
                      <>
                        <p className="mt-0.5 text-[13px] font-bold text-white/70">
                          {inr(s.pricePaise)}
                          {special && (
                            <span className="ml-1.5 text-[11px] font-extrabold uppercase tracking-wide text-violet-200">
                              · {copy.specialLabel}
                            </span>
                          )}
                          {!special && s.peak && (
                            <span className="ml-1.5 text-[11px] font-extrabold uppercase tracking-wide text-fuchsia-200">
                              · {copy.peakLabel}
                            </span>
                          )}
                        </p>
                        {badge && (
                          <p className={`mt-0.5 text-[10px] font-extrabold uppercase tracking-[0.14em] ${tone.ink}`}>
                            {badge}
                          </p>
                        )}
                      </>
                    )}
                  </>
                )
                // A booked block opens its order — the same popup on the
                // sport page and the court page, in every mode.
                if (s.taken) {
                  return (
                    <li key={s.start}>
                      <button
                        suppressHydrationWarning
                        type="button"
                        onClick={() => void openOrder(court, s)}
                        aria-label={`${court.name} ${s.start} ${copy.slotBookedLabel}`}
                        className={`relative min-h-[60px] w-full rounded-xl py-2 pl-3.5 pr-3 text-left ring-1 transition-all hover:scale-[1.01] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-[0.99] ${tone.tile}`}
                      >
                        {inner}
                      </button>
                    </li>
                  )
                }
                if (manualOn) {
                  const pickIndex = picks.findIndex((p) => p.courtId === court.id && p.start === s.start)
                  const pickedNow = pickIndex >= 0
                  return free ? (
                    <li key={s.start}>
                      <button
                        suppressHydrationWarning
                        type="button"
                        onClick={() => togglePick(court, s)}
                        aria-label={`${court.name} ${s.start}`}
                        aria-pressed={picked}
                        className={`relative min-h-[68px] w-full rounded-2xl py-2 pl-3.5 pr-3 text-left ring-1 transition-all hover:scale-[1.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-[0.99] ${tone.tile}`}
                      >
                        {picked && (
                          <span
                            aria-hidden
                            className="absolute -right-1.5 -top-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-red text-[13px] font-black text-white shadow-[0_6px_18px_rgba(220,38,38,0.6)] ring-2 ring-[#0a1428]"
                          >
                            {pickIndex + 1}
                          </span>
                        )}
                        {inner}
                      </button>
                    </li>
                  ) : (
                    <li
                      key={s.start}
                      title={titleText}
                      className={`relative rounded-xl py-2 pl-3.5 pr-3 ring-1 ${tone.tile} opacity-70`}
                    >
                      {inner}
                    </li>
                  )
                }
                return editable && !gone ? (
                  <li key={s.start}>
                    <button
                      suppressHydrationWarning
                      type="button"
                      onClick={() => openEditor(court, s)}
                      aria-label={`${court.name} ${s.start}`}
                      className={`relative min-h-[60px] w-full rounded-xl py-2 pl-3.5 pr-3 text-left ring-1 transition-all hover:scale-[1.01] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-[0.99] ${tone.tile}`}
                    >
                      {inner}
                    </button>
                  </li>
                ) : (
                  <li
                    key={s.start}
                    title={titleText}
                    className={`relative rounded-xl py-2 pl-3.5 pr-3 ring-1 ${tone.tile}`}
                  >
                    {inner}
                  </li>
                )
              })}
            </ul>

            {editable && editing && editing.courtId === court.id && (
              <div className="mt-3 rounded-2xl bg-[#0a1735] p-4 ring-1 ring-white/15" role="dialog" aria-label={`${editing.courtName} ${editing.start}`}>
                <p className="text-[15px] font-extrabold text-white">
                  {editing.courtName} · {editing.start}–{editing.end}
                </p>
                {editing.shutNote !== null ? (
                  <>
                    <p className="mt-1 rounded-xl bg-slate-500/10 px-3 py-2 text-[13px] font-bold text-slate-200 ring-1 ring-slate-400/30">
                      {copy.closedLabel} · {editing.shutNote}
                    </p>
                    {(() => {
                      const row = shuts.find((r) => r.id === editing.shutId)
                      if (!row) return null
                      const key = `${editing.courtId}:${editing.start}`
                      return (
                        <RefundExpander
                          open={blockRefundsFor === key}
                          onToggle={() => setBlockRefundsFor(blockRefundsFor === key ? null : key)}
                          label={copy.refundsTitleLabel}
                        >
                          <RefundBox
                            date={date}
                            sport={sportSlug}
                            court={editing.courtId}
                            start={editing.start}
                            end={editing.end}
                            copy={refundBoxCopy}
                          />
                        </RefundExpander>
                      )
                    })()}
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        suppressHydrationWarning
                        type="button"
                        onClick={() => onReopenEditor()}
                        disabled={busy}
                        className={`${btn} bg-white/[0.05] px-5 text-white ring-white/15 hover:bg-white/[0.09]`}
                      >
                        {copy.reopenLabel}
                      </button>
                      <button
                        suppressHydrationWarning
                        type="button"
                        onClick={closeEditor}
                        disabled={busy}
                        className={`${btn} text-white/70 ring-white/15 hover:bg-white/[0.05]`}
                      >
                        {copy.cancelLabel}
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                <p className="mt-1 text-xs font-bold text-white/60">
                  Current: <span className="text-white">{inr(editing.current)}</span>
                  {editing.hasOverride && <span className="text-violet-200"> · {copy.specialLabel}</span>}
                </p>
                <div className="mt-3">
                  <label className={label} htmlFor={`slot-price-${editing.start}`}>
                    {copy.priceLabel}
                  </label>
                  <input
                    suppressHydrationWarning
                    id={`slot-price-${editing.start}`}
                    inputMode="decimal"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    aria-invalid={priceBad}
                    className="min-h-[52px] w-full rounded-2xl bg-white/[0.04] px-4 text-[15px] font-semibold text-white ring-1 ring-white/10 transition-all focus:bg-white/[0.06] focus:outline-none focus:ring-2 focus:ring-red aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-red"
                  />
                  <p className="mt-1.5 text-xs text-white/45">{copy.priceHint}</p>
                </div>
                {(priceBad || blocked || elapsedMsg) && (
                  <p role="alert" className="mt-3 rounded-2xl bg-red/10 px-4 py-2.5 text-sm font-bold text-red-200 ring-1 ring-red/40">
                    {blocked ? copy.disabledLabel : elapsedMsg ? copy.elapsedLabel : copy.errPriceLabel}
                  </p>
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    suppressHydrationWarning
                    type="button"
                    onClick={onSave}
                    disabled={busy}
                    className={`${btn} bg-gradient-to-b from-red to-[#a31212] px-5 text-white shadow-[0_8px_24px_rgba(220,38,38,0.45)] hover:scale-[1.02]`}
                  >
                    {busy ? copy.savingLabel : copy.setLabel}
                  </button>
                  {editing.hasOverride && (
                    <button
                      suppressHydrationWarning
                      type="button"
                      onClick={onClear}
                      disabled={busy}
                      className={`${btn} bg-white/[0.05] text-white ring-white/15 hover:bg-white/[0.09]`}
                    >
                      {copy.clearLabel}
                    </button>
                  )}
                  <button
                    suppressHydrationWarning
                    type="button"
                    onClick={closeEditor}
                    disabled={busy}
                    className={`${btn} text-white/70 ring-white/15 hover:bg-white/[0.05]`}
                  >
                    {copy.cancelLabel}
                  </button>
                </div>
                <div className="mt-4 rounded-2xl bg-slate-500/[0.07] p-3.5 ring-1 ring-slate-400/25">
                  <label className={label} htmlFor={`shut-note-${editing.start}`}>
                    {copy.closeBlockLabel}
                  </label>
                  <input
                    suppressHydrationWarning
                    id={`shut-note-${editing.start}`}
                    value={shutNote}
                    onChange={(e) => {
                      setShutNote(e.target.value)
                      setShutBad(false)
                    }}
                    aria-invalid={shutBad}
                    placeholder={copy.closeNotePlaceholder}
                    className="min-h-[44px] w-full rounded-2xl bg-white/[0.04] px-4 text-[14px] font-semibold text-white placeholder:font-normal placeholder:text-white/30 ring-1 ring-white/10 transition-all focus:bg-white/[0.06] focus:outline-none focus:ring-2 focus:ring-red aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-red"
                  />
                  <p className="mt-1.5 text-xs text-white/45">{copy.closeNoteHint}</p>
                  {shutBad && <p role="alert" className="mt-1.5 text-[13px] font-bold text-red-200">{copy.closeErrNoteLabel}</p>}
                  <button
                    suppressHydrationWarning
                    type="button"
                    onClick={onShutBlock}
                    disabled={busy}
                    className={`${btn} mt-2.5 w-full bg-slate-400/15 text-slate-100 ring-slate-300/30 hover:bg-slate-400/25`}
                  >
                    {copy.closeBlockLabel}
                  </button>
                  {shutConfirm !== null && shutConfirm.kind === 'block' && shutConfirmBox}
                </div>
                  </>
                )}
              </div>
            )}
          </div>
        ))}
      {manualOn && (
        <div className="sticky bottom-4 z-30 mt-4 overflow-hidden rounded-3xl bg-[#0a1428]/95 shadow-[0_24px_70px_rgba(0,0,0,0.65)] ring-1 ring-red/40 backdrop-blur-xl">
          <button
            suppressHydrationWarning
            type="button"
            onClick={() => setCartOpen((v) => !v)}
            aria-expanded={cartOpen}
            aria-label={copy.manualLabel}
            className="block w-full border-b border-white/10 bg-gradient-to-r from-red/[0.12] via-transparent to-transparent px-4 py-2.5 text-left transition-all hover:bg-white/[0.02] active:scale-[0.999]"
          >
            <span className="flex items-center justify-between gap-3">
              <span className="text-[12px] font-extrabold uppercase tracking-[0.16em] text-white/60 tabular-nums">
                {copy.manualLabel} · {picks.length}
              </span>
              <span className="flex items-center gap-2">
                {picks.length > 0 && (
                  <span className="text-lg font-black tracking-tight text-white tabular-nums">{inr(picks.reduce((n, p) => n + p.price, 0))}</span>
                )}
                <span aria-hidden className={`flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.06] text-sm font-black text-white/80 ring-1 ring-white/15 transition-transform duration-200 ${cartOpen ? 'rotate-180' : ''}`}>
                  ▾
                </span>
              </span>
            </span>
            {picks.length === 0 && <span className="mt-1 block text-[13px] font-semibold text-white/45">{copy.manualEmptyLabel}</span>}
          </button>
          {cartOpen && picks.length > 0 && (
            <div className="max-h-36 space-y-2 overflow-y-auto px-4 py-2">
              {[...new Map(picks.map((p) => [p.courtId, p.courtName])).entries()].map(([courtId, courtName]) => {
                const rows = picks.filter((p) => p.courtId === courtId)
                return (
                  <div key={courtId} className="overflow-hidden rounded-2xl bg-white/[0.02] ring-1 ring-white/10">
                    <div className="flex items-center justify-between gap-2 border-b border-dashed border-white/10 px-3 py-2">
                      <span className="truncate text-[12px] font-extrabold text-white">{courtName}</span>
                      <span className="shrink-0 text-[12px] font-black text-white/70 tabular-nums">
                        {inr(rows.reduce((n, p) => n + p.price, 0))}
                      </span>
                    </div>
                    <ul className="divide-y divide-white/[0.06]">
                      {rows.map((p) => {
                        const n = picks.findIndex((x) => x.courtId === p.courtId && x.start === p.start)
                        return (
                          <li key={`${p.courtId}-${p.start}`} className="flex items-center justify-between gap-2 px-3 py-2 text-[13px] font-bold text-white/85 tabular-nums">
                            <span className="flex min-w-0 items-center gap-2">
                              <span aria-hidden className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-red/20 text-[10px] font-black text-red-200 ring-1 ring-red/50">
                                {n + 1}
                              </span>
                              <span className="truncate">{p.start}–{p.end}</span>
                            </span>
                            <span className="flex shrink-0 items-center gap-2">
                              <span className="text-white">{inr(p.price)}</span>
                              <button
                                suppressHydrationWarning
                                type="button"
                                onClick={() => setPicks((prev) => prev.filter((x) => !(x.courtId === p.courtId && x.start === p.start)))}
                                aria-label={`${copy.manualRemoveLabel} ${p.courtName} ${p.start}`}
                                className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-full text-white/50 ring-1 ring-white/10 transition-all hover:bg-white/[0.06] hover:text-white"
                              >
                                ×
                              </button>
                            </span>
                          </li>
                        )
                      })}
                    </ul>
                  </div>
                )
              })}
            </div>
          )}
          {cartOpen && picks.length > 0 && (
            <div className="border-t border-white/10 px-4 py-3">
              <div className="space-y-1 text-[12px] font-bold text-white/55 tabular-nums">
                <p className="flex items-center justify-between">
                  <span>{copy.manualTotalLabel}</span>
                  <span className="text-white">{inr(slotsTotal)}</span>
                </p>
                {extras.length > 0 && (
                  <>
                    <p className="flex items-center justify-between">
                      <span>{copy.manualExtrasTitle}</span>
                      <span className="text-white">{inr(extrasTotalPaise)}</span>
                    </p>
                    {pendingExtrasPaise > 0 && (
                      <p className="flex items-center justify-between text-teal-200/80">
                        <span>{copy.manualExtrasPendingLabel}</span>
                        <span>{inr(pendingExtrasPaise)}</span>
                      </p>
                    )}
                    <p className="flex items-center justify-between pt-0.5 text-[16px] font-black text-white">
                      <span>{copy.manualCollectNowLabel}</span>
                      <span>{inr(collectNowPaise)}</span>
                    </p>
                  </>
                )}
              </div>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                <div>
                  <label className={label} htmlFor="manual-name">
                    {copy.manualNameLabel}
                  </label>
                  <input
                    suppressHydrationWarning
                    id="manual-name"
                    value={lookup === 'player' ? playerName : custName}
                    onChange={(e) => { setCustName(e.target.value); setNameBad(false) }}
                    disabled={lookup === 'player'}
                    aria-invalid={nameBad}
                    maxLength={100}
                    autoComplete="off"
                    className="mt-1 min-h-[52px] w-full rounded-2xl bg-white/[0.04] px-4 text-[15px] font-semibold text-white ring-1 ring-white/10 transition-all focus:bg-white/[0.06] focus:outline-none focus:ring-2 focus:ring-red aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-red disabled:cursor-not-allowed disabled:opacity-70"
                  />
                  <p className="mt-1 text-[11px] font-semibold leading-snug text-white/35">
                    {lookup === 'player'
                      ? copy.manualNameRegisteredHint
                      : lookup === 'walkin'
                        ? copy.manualNameWalkinHint
                        : copy.manualNameHint}
                  </p>
                  {nameBad && <p role="alert" className="mt-1 text-[12px] font-bold text-red-200">{copy.manualNameErr}</p>}
                </div>
                <div>
                  <label className={label} htmlFor="manual-phone">
                    {copy.manualPhoneLabel}
                  </label>
                  <input
                    suppressHydrationWarning
                    id="manual-phone"
                    value={custPhone}
                    onChange={(e) => onPhoneChange(e.target.value)}
                    aria-invalid={phoneBad}
                    inputMode="numeric"
                    pattern="[0-9]{10}"
                    maxLength={10}
                    autoComplete="off"
                    className="mt-1 min-h-[52px] w-full rounded-2xl bg-white/[0.04] px-4 text-[15px] font-semibold text-white tabular-nums ring-1 ring-white/10 transition-all focus:bg-white/[0.06] focus:outline-none focus:ring-2 focus:ring-red aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-red"
                  />
                  <p className={`mt-1 text-[11px] font-bold tabular-nums ${custPhone.length === 10 ? 'text-emerald-200/80' : 'text-white/35'}`}>
                    {custPhone.length}/10
                  </p>
                  {custPhone.length === 10 && (
                    <p
                      className={`mt-1 flex items-center gap-1.5 text-[11px] font-bold ${
                        lookup === 'player'
                          ? 'text-emerald-200/80'
                          : lookup === 'error'
                            ? 'text-amber-200/80'
                            : lookup === 'walkin'
                              ? 'text-white/45'
                              : 'text-white/35'
                      }`}
                    >
                      <span
                        aria-hidden
                        className={`h-1.5 w-1.5 rounded-full ${
                          lookup === 'player'
                            ? 'bg-emerald-400'
                            : lookup === 'error'
                              ? 'bg-amber-300'
                              : lookup === 'walkin'
                                ? 'bg-white/30'
                                : 'bg-white/20'
                        }`}
                      />
                      {lookup === 'player'
                        ? `${copy.manualRegisteredLabel}${playerName ? ` · ${playerName}` : ''}`
                        : lookup === 'error'
                          ? copy.manualLookupFailedLabel
                          : lookup === 'walkin'
                            ? copy.manualWalkinLabel
                            : copy.manualLookupCheckingLabel}
                    </p>
                  )}
                  {phoneBad && <p role="alert" className="mt-1 text-[12px] font-bold text-red-200">{copy.manualPhoneErr}</p>}
                </div>
              </div>

              <div className="mt-3 rounded-2xl bg-white/[0.02] p-3 ring-1 ring-white/[0.07]">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-white/45">{copy.manualExtrasTitle}</p>
                  <button
                    suppressHydrationWarning
                    type="button"
                    onClick={addExtra}
                    disabled={extras.length >= 20}
                    className="flex min-h-[44px] items-center gap-1 rounded-full bg-white/[0.05] px-3 text-[11px] font-extrabold text-white/70 ring-1 ring-white/10 transition-all hover:bg-white/[0.08] hover:text-white active:scale-[0.98] disabled:opacity-40"
                  >
                    <Plus aria-hidden className="h-3.5 w-3.5" />
                    {copy.manualExtraAddLabel}
                  </button>
                </div>
                <p className="mt-1 text-[11px] font-semibold leading-snug text-white/40">
                  {lookup === 'player'
                    ? copy.manualPendingHint
                    : custPhone.length < 10
                      ? copy.manualExtrasPhoneHint
                      : lookup === 'checking' || lookup === 'idle'
                        ? copy.manualLookupCheckingLabel
                        : copy.manualNoAccountHint}
                </p>
                {extras.length > 0 && (
                  <ul className="mt-2 space-y-2">
                    {extras.map((x) => (
                      <li key={x.id} className="rounded-xl bg-white/[0.03] p-2.5 ring-1 ring-white/[0.06]">
                        <div className="flex items-start gap-2">
                          <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-[1fr_120px]">
                            <div>
                              <label className={label} htmlFor={`manual-extra-label-${x.id}`}>
                                {copy.manualExtraLabel}
                              </label>
                              <input
                                suppressHydrationWarning
                                id={`manual-extra-label-${x.id}`}
                                value={x.label}
                                onChange={(e) => patchExtra(x.id, { label: e.target.value, labelBad: false })}
                                aria-invalid={x.labelBad}
                                maxLength={200}
                                autoComplete="off"
                                placeholder={copy.manualExtraLabelPlaceholder}
                                className="mt-1 min-h-[48px] w-full rounded-xl bg-white/[0.04] px-3 text-[14px] font-semibold text-white placeholder:text-white/25 ring-1 ring-white/10 transition-all focus:bg-white/[0.06] focus:outline-none focus:ring-2 focus:ring-red aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-red"
                              />
                              {x.labelBad && (
                                <p role="alert" className="mt-1 text-[11px] font-bold text-red-200">{copy.manualExtraLabelErr}</p>
                              )}
                            </div>
                            <div>
                              <label className={label} htmlFor={`manual-extra-amount-${x.id}`}>
                                {copy.manualExtraAmountLabel}
                              </label>
                              <input
                                suppressHydrationWarning
                                id={`manual-extra-amount-${x.id}`}
                                value={x.rupees}
                                onChange={(e) => patchExtra(x.id, { rupees: e.target.value, amountBad: false })}
                                aria-invalid={x.amountBad}
                                inputMode="decimal"
                                autoComplete="off"
                                className="mt-1 min-h-[48px] w-full rounded-xl bg-white/[0.04] px-3 text-[14px] font-semibold text-white tabular-nums ring-1 ring-white/10 transition-all focus:bg-white/[0.06] focus:outline-none focus:ring-2 focus:ring-red aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-red"
                              />
                              <p className={`mt-1 text-[10px] font-semibold leading-snug ${x.amountBad ? 'text-red-200' : 'text-white/35'}`}>
                                {x.amountBad
                                  ? copy.manualExtraAmountErr
                                  : extraPaise(x) > 0
                                    ? `${lookup === 'player' && x.mode === 'pending' ? copy.manualExtrasPendingLabel : copy.manualExtrasPaidLabel} ${inr(extraPaise(x))}`
                                    : copy.manualExtraAmountHint}
                              </p>
                            </div>
                          </div>
                          <button
                            suppressHydrationWarning
                            type="button"
                            onClick={() => removeExtra(x.id)}
                            aria-label={`${copy.manualExtraRemoveLabel}${x.label ? ` ${x.label}` : ''}`}
                            className="mt-5 flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-white/40 ring-1 ring-white/10 transition-all hover:bg-red/10 hover:text-red-200 active:scale-[0.97]"
                          >
                            <X aria-hidden className="h-4 w-4" />
                          </button>
                        </div>
                        {lookup === 'player' ? (
                          <div className="mt-2">
                            <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-white/35">{copy.manualExtraModeLabel}</p>
                            <div className="mt-1 grid grid-cols-3 gap-1" role="radiogroup" aria-label={copy.manualExtraModeLabel}>
                              {(
                                [
                                  { id: 'pending', label: copy.manualExtraPendingLabel },
                                  { id: 'cash', label: copy.manualExtraCashLabel },
                                  { id: 'online', label: copy.manualExtraOnlineLabel },
                                ] as const
                              ).map((m) => (
                                <button
                                  key={m.id}
                                  suppressHydrationWarning
                                  type="button"
                                  role="radio"
                                  aria-checked={x.mode === m.id}
                                  onClick={() => patchExtra(x.id, { mode: m.id })}
                                  className={`flex min-h-[44px] items-center justify-center rounded-lg px-1 text-center text-[11px] font-extrabold leading-tight transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red ${
                                    x.mode === m.id
                                      ? 'bg-red/15 text-white ring-1 ring-red/60'
                                      : 'bg-white/[0.03] text-white/45 ring-1 ring-white/10 hover:text-white'
                                  }`}
                                >
                                  {m.label}
                                </button>
                              ))}
                            </div>
                          </div>
                        ) : (
                          <p className="mt-2 text-[11px] font-semibold text-white/40">
                            {copy.manualExtrasPaidLabel} · {payMode === 'cash' ? copy.refundCashLabel : copy.refundGPayLabel}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <p className={`${label} mt-3`}>{copy.manualPayModeLabel}</p>
              <div className="mt-1 grid grid-cols-2 gap-1.5" role="radiogroup" aria-label={copy.manualPayModeLabel}>
                {(
                  [
                    { id: 'cash', label: copy.refundCashLabel },
                    { id: 'gpay', label: copy.refundGPayLabel },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    suppressHydrationWarning
                    type="button"
                    role="radio"
                    aria-checked={payMode === m.id}
                    onClick={() => choosePayMode(m.id)}
                    className={`flex min-h-[52px] items-center justify-center rounded-xl px-2 text-center text-[12px] font-extrabold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-[0.98] ${
                      payMode === m.id ? 'bg-red/15 text-white ring-1 ring-red/60' : 'bg-white/[0.03] text-white/55 ring-1 ring-white/10 hover:text-white'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              {manualFailed && (
                <p role="alert" className="mt-2.5 rounded-xl bg-red/10 px-3 py-2 text-[12px] font-bold text-red-200 ring-1 ring-red/40">
                  {manualError || copy.manualFailedLabel}
                </p>
              )}
              <button
                suppressHydrationWarning
                type="button"
                onClick={onManualConfirm}
                disabled={busy}
                aria-disabled={busy}
                className="mt-2.5 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-red px-5 text-[15px] font-black text-white transition-all hover:brightness-110 active:scale-[0.99] disabled:opacity-60"
              >
                {copy.manualConfirmLabel} <span className="tabular-nums">· {inr(collectNowPaise)}</span>
              </button>
              {pendingExtrasPaise > 0 && (
                <p className="mt-1.5 text-center text-[11px] font-semibold text-teal-200/70 tabular-nums">
                  + {inr(pendingExtrasPaise)} {copy.manualExtrasPendingLabel}
                </p>
              )}
            </div>
          )}
          {cartOpen && doneOrder && (
            <div className="border-t border-white/10 px-4 py-3">
              <p role="status" className="text-[15px] font-extrabold text-emerald-200">{copy.manualDoneTitle}</p>
              <p className="mt-1 truncate font-mono text-[12px] text-white/60">{doneOrder.orderId}</p>
              <p className="mt-1 text-[13px] font-bold text-white/70 tabular-nums">
                {doneOrder.count} {copy.manualSlotsLabel} · {inr(doneOrder.total)}
              </p>
              {doneOrder.pending > 0 && (
                <p className="mt-1 text-[12px] font-semibold text-teal-200/70 tabular-nums">
                  + {inr(doneOrder.pending)} {copy.manualExtrasPendingLabel}
                </p>
              )}
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                <Link
                  href={`/super-admin/orders/${doneOrder.orderId}`}
                  className="flex min-h-[52px] items-center justify-center rounded-2xl bg-red px-4 text-[14px] font-black text-white transition-all hover:brightness-110 active:scale-[0.99]"
                >
                  {copy.manualReceiptLabel}
                </Link>
                <button
                  suppressHydrationWarning
                  type="button"
                  onClick={() => setDoneOrder(null)}
                  className="flex min-h-[52px] items-center justify-center rounded-2xl bg-white/[0.04] px-4 text-[14px] font-extrabold text-white ring-1 ring-white/10 transition-all hover:bg-white/[0.06] active:scale-[0.99]"
                >
                  {copy.manualNewSaleLabel}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {orderPanel !== null && (
        <div
          className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label={copy.bookedOrderTitle}
        >
          <span
            aria-hidden
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => setOrderPanel(null)}
          />
          <div className="safe-bottom relative max-h-[88dvh] w-full max-w-md overflow-y-auto rounded-t-[24px] bg-[#0a1735] p-5 ring-1 ring-white/15 sm:rounded-[24px]">
            <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-white/45">
              {copy.bookedOrderTitle}
            </p>
            <p className="mt-1 text-xl font-black tracking-tight text-white tabular-nums">
              {orderPanel.courtName} · {orderPanel.start}–{orderPanel.end}
            </p>

            {orderPanel.loading && (
              <p className="mt-3 rounded-2xl bg-white/[0.03] px-4 py-3 text-sm font-bold text-white/60 ring-1 ring-white/10">
                {copy.bookedOrderLoadingLabel}
              </p>
            )}
            {!orderPanel.loading && orderPanel.failed && (
              <p role="alert" className="mt-3 rounded-2xl bg-red/10 px-4 py-3 text-sm font-bold text-red-200 ring-1 ring-red/40">
                {copy.bookedOrderFailedLabel}
              </p>
            )}
            {!orderPanel.loading && !orderPanel.failed && orderPanel.order === null && (
              <p className="mt-3 rounded-2xl bg-white/[0.03] px-4 py-3 text-sm font-bold text-white/60 ring-1 ring-white/10">
                {copy.bookedOrderEmptyLabel}
              </p>
            )}

            {!orderPanel.loading && !orderPanel.failed && orderPanel.order !== null && (
              <div className="mt-3 overflow-hidden rounded-2xl bg-white/[0.03] ring-1 ring-white/10">
                <ul className="divide-y divide-dashed divide-white/10 px-4">
                  <li className="flex items-center justify-between gap-3 py-2.5">
                    <span className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-white/45">{copy.bookedOrderPlayerLabel}</span>
                    <span className="min-w-0 truncate text-[14px] font-extrabold text-white">{orderPanel.order.playerName}</span>
                  </li>
                  <li className="flex items-center justify-between gap-3 py-2.5">
                    <span className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-white/45">{copy.bookedOrderPhoneLabel}</span>
                    <span className="text-[14px] font-bold text-white/85 tabular-nums">{orderPanel.order.userPhone}</span>
                  </li>
                  <li className="flex items-center justify-between gap-3 py-2.5">
                    <span className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-white/45">{copy.bookedOrderStatusLabel}</span>
                    <span className={`text-[13px] font-extrabold ${orderPanel.order.status === 'paid' ? 'text-emerald-200' : 'text-amber-200'}`}>
                      {orderPanel.order.status === 'paid'
                        ? copy.bookedOrderSettledLabel
                        : orderPanel.order.status === 'pending'
                          ? copy.bookedOrderUnpaidLabel
                          : orderPanel.order.status}
                    </span>
                  </li>
                  {orderPanel.order.orderId && (
                    <li className="flex items-center justify-between gap-3 py-2.5">
                      <span className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-white/45">{copy.bookedOrderOrderLabel}</span>
                      <span className="min-w-0 truncate font-mono text-[11px] text-white/70">{orderPanel.order.orderId}</span>
                    </li>
                  )}
                  <li className="flex items-start justify-between gap-3 py-2.5">
                    <span className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-white/45">{copy.bookedOrderSlotsLabel}</span>
                    <span className="min-w-0 text-right text-[13px] font-bold text-white/85 tabular-nums">
                      {orderPanel.order.slots} · {orderPanel.order.slotTimes.join(', ')}
                    </span>
                  </li>
                  <li className="flex items-center justify-between gap-3 py-2.5">
                    <span className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-white/45">{copy.bookedOrderTotalLabel}</span>
                    <span className="text-[14px] font-extrabold text-white tabular-nums">{inr(orderPanel.order.total)}</span>
                  </li>
                  <li className="flex items-center justify-between gap-3 py-2.5">
                    <span className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-white/45">{copy.bookedOrderPaidLabel}</span>
                    <span className="text-[14px] font-bold text-white/85 tabular-nums">{inr(orderPanel.order.paid)}</span>
                  </li>
                  <li className="flex items-center justify-between gap-3 py-2.5">
                    <span className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-white/45">{copy.bookedOrderDueLabel}</span>
                    <span className={`text-[14px] font-extrabold tabular-nums ${orderPanel.order.due > 0 ? 'text-amber-200' : 'text-white/70'}`}>
                      {inr(orderPanel.order.due)}
                    </span>
                  </li>
                  {orderPanel.order.charges > 0 && (
                    <li className="flex items-center justify-between gap-3 py-2.5">
                      <span className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-white/45">{copy.bookedOrderChargesLabel}</span>
                      <span className="text-[14px] font-bold text-white/85 tabular-nums">{inr(orderPanel.order.charges)}</span>
                    </li>
                  )}
                  <li className="flex items-center justify-between gap-3 py-2.5">
                    <span className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-white/45">{copy.bookedOrderModeLabel}</span>
                    <span className="text-[13px] font-bold text-white/85">
                      {orderPanel.order.mode === 'advance' ? copy.bookedOrderAdvanceLabel : copy.bookedOrderFullLabel}
                    </span>
                  </li>
                  <li className="flex items-center justify-between gap-3 py-2.5">
                    <span className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-white/45">{copy.bookedOrderSourceLabel}</span>
                    <span className="text-[13px] font-bold text-white/85">
                      {orderPanel.order.source === 'counter' ? copy.bookedOrderCounterLabel : copy.bookedOrderAppLabel}
                    </span>
                  </li>
                  {orderPanel.order.createdAt && (
                    <li className="flex items-center justify-between gap-3 py-2.5">
                      <span className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-white/45">{copy.bookedOrderCreatedLabel}</span>
                      <span className="text-[13px] font-bold text-white/85 tabular-nums">{bookedAtLabel(orderPanel.order.createdAt)}</span>
                    </li>
                  )}
                </ul>
              </div>
            )}

            <div className="mt-4 grid gap-2">
              {orderPanel.order?.orderId && (
                <Link
                  href={`/super-admin/orders/${orderPanel.order.orderId}`}
                  className="flex min-h-[52px] items-center justify-center rounded-2xl bg-red px-5 text-[15px] font-black text-white transition-all hover:brightness-110 active:scale-[0.99]"
                >
                  {copy.bookedOrderReceiptLabel}
                </Link>
              )}
              <button
                suppressHydrationWarning
                type="button"
                onClick={() => setOrderPanel(null)}
                className="flex min-h-[52px] w-full items-center justify-center rounded-2xl bg-white/[0.06] px-5 text-[15px] font-extrabold text-white ring-1 ring-white/15 transition-all hover:bg-white/[0.1] active:scale-[0.99]"
              >
                {copy.bookedOrderCloseLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
