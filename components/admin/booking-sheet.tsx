'use client'

/*
 * The Admin counter booking sheet (BRIEF 7.1 / STACK 15): a walk-in or a
 * phone sale at the desk. It books slots on the very availability the
 * players see, records the cash/GPay hand, and can add extra charges -
 * collected now, or left for a registered player to pay in the app.
 *
 * It posts to the same doorway the Super-Admin counter uses
 * (POST /api/super-admin/bookings/manual - admin + super-admin), so both
 * roles write the same sale: one order, the slots inside it, and the
 * extras as order-level charge lines.
 *
 * Every word arrives via props - nothing hardcoded.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { Loader2, Plus, X } from 'lucide-react'
import { toast } from '@/components/ui/toaster'
import { authedFetch } from '@/components/lib/authed-fetch'
import { venueToday } from '@/lib/venue-time.js'

export type BookingExtraMode = 'pending' | 'cash' | 'online'
type Lookup = 'idle' | 'checking' | 'player' | 'walkin' | 'error'

export interface BookingSlot {
  start: string
  end: string
  pricePaise: number
  status: 'free' | 'held' | 'booked' | 'past' | 'closed'
  /** The booking on this slot was cancelled - the slot is free again. */
  cancelled?: boolean
}

export interface BookingCourt {
  id: string
  name: string
  slots: BookingSlot[]
}

interface ManualExtra {
  id: string
  label: string
  rupees: string
  mode: BookingExtraMode
  labelBad?: boolean
  amountBad?: boolean
}

export interface BookingSheetCopy {
  sheetHeading: string
  sheetBody: string
  dateLabel: string
  sportLabel: string
  slotsLabel: string
  nameLabel: string
  phoneLabel: string
  methodLabel: string
  methodCash: string
  methodGpay: string
  confirmLabel: string
  creatingLabel: string
  phoneHint: string
  registeredHint: string
  walkinHint: string
  pickHint: string
  failedTitle: string
  takenTitle: string
  doneTitle: string
  closeLabel: string
  loadingLabel: string
  // Counter extras - the same words the Super-Admin counter uses.
  totalLabel: string
  collectNowLabel: string
  extrasTitle: string
  extraLabel: string
  extraLabelPlaceholder: string
  extraAmountLabel: string
  extraAmountHint: string
  extraAmountErr: string
  extraLabelErr: string
  extraModeLabel: string
  extraPendingLabel: string
  extraCashLabel: string
  extraOnlineLabel: string
  extraRemoveLabel: string
  extraAddLabel: string
  extrasPaidLabel: string
  extrasPendingLabel: string
  registeredLabel: string
  walkinLabel: string
  lookupCheckingLabel: string
  lookupFailedLabel: string
  noAccountHint: string
  extrasPhoneHint: string
  pendingHint: string
  extrasMethodErr: string
  nameErr: string
  phoneErr: string
  // The slot states of the counter grid.
  slotFreeLabel: string
  slotBookedLabel: string
  slotCancelledLabel: string
  slotHeldLabel: string
  slotClosedLabel: string
  slotPastLabel: string
}

const MAX_EXTRAS = 20

const inr = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN')}`

/**
 * What a slot is right now, in the counter's words: booked by someone,
 * held by a payment in flight, closed by the venue, past, or free again
 * because the booking on it was cancelled.
 */
function slotState(slot: BookingSlot, copy: BookingSheetCopy) {
  if (slot.status === 'booked') {
    return { label: copy.slotBookedLabel, tone: 'bg-emerald-500/10 text-emerald-200/80 ring-1 ring-emerald-400/30', ink: 'text-emerald-200' }
  }
  if (slot.status === 'held') {
    return { label: copy.slotHeldLabel, tone: 'bg-sky-500/10 text-sky-200/80 ring-1 ring-sky-400/30', ink: 'text-sky-200' }
  }
  if (slot.status === 'closed') {
    return { label: copy.slotClosedLabel, tone: 'bg-slate-500/10 text-slate-300/60 ring-1 ring-slate-400/20', ink: 'text-slate-300/70' }
  }
  if (slot.status === 'past') {
    return { label: copy.slotPastLabel, tone: 'bg-white/[0.02] text-white/30 ring-1 ring-white/[0.04]', ink: 'text-white/30' }
  }
  if (slot.cancelled) {
    // Free again - the earlier booking on it was cancelled. Neutral like a
    // free slot; the label names the cancelled history.
    return {
      label: copy.slotCancelledLabel,
      tone: 'bg-white/[0.03] text-white/55 ring-1 ring-white/10 hover:bg-white/[0.06]',
      ink: 'text-white/55',
    }
  }
  return { label: copy.slotFreeLabel, tone: '', ink: '' }
}

export function BookingSheet({
  date,
  sports,
  copy,
  warm,
  onClose,
  onCreated,
}: {
  date: string
  sports: Array<{ slug: string; name: string }>
  copy: BookingSheetCopy
  warm: { key: string; courts: BookingCourt[] } | null
  onClose: () => void
  onCreated: () => void
}) {
  const [sport, setSport] = useState(sports[0]?.slug ?? '')
  const [day, setDay] = useState(date)
  const [courts, setCourts] = useState<BookingCourt[]>([])
  const [loading, setLoading] = useState(true)
  const [picks, setPicks] = useState<Array<{ courtId: string; start: string; pricePaise: number }>>([])
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [lookup, setLookup] = useState<Lookup>('idle')
  const [playerName, setPlayerName] = useState('')
  const [method, setMethod] = useState<'cash' | 'gpay'>('cash')
  const [extras, setExtras] = useState<ManualExtra[]>([])
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const [error, setError] = useState('')
  const cartKey = useRef<string | null>(crypto.randomUUID())
  const lookupSeq = useRef(0)
  // A double tap inside one frame would still see busy=false, so the
  // guard is a ref: the second tap of the same cart never fires.
  const confirming = useRef(false)

  const load = useCallback(async () => {
    if (!sport) {
      setCourts([])
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      const res = await authedFetch(`/api/availability?sport=${encodeURIComponent(sport)}&date=${day}`, {
        session: true,
      })
      const data = await res.json().catch(() => null)
      setCourts(
        (data?.courts ?? []).map((c: { id: string; name: string; slots: BookingSlot[] }) => ({
          id: c.id,
          name: c.name,
          slots: c.slots ?? [],
        })),
      )
      setPicks([])
    } catch {
      setCourts([])
    } finally {
      setLoading(false)
    }
  }, [sport, day])

  useEffect(() => {
    let live = true
    const warmKey = warm && warm.key === `${sport}|${day}` ? warm : null
    const run = async () => {
      if (!sport) {
        setCourts([])
        setLoading(false)
        return
      }
      if (warmKey) {
        setCourts(warmKey.courts)
        setLoading(false)
        return
      }
      setLoading(true)
      try {
        const res = await authedFetch(`/api/availability?sport=${encodeURIComponent(sport)}&date=${day}`, {
          session: true,
        })
        const data = await res.json().catch(() => null)
        if (!live) return
        setCourts(
          (data?.courts ?? []).map((c: { id: string; name: string; slots: BookingSlot[] }) => ({
            id: c.id,
            name: c.name,
            slots: c.slots ?? [],
          })),
        )
      } catch {
        if (live) setCourts([])
      } finally {
        if (live) setLoading(false)
      }
    }
    void run()
    return () => {
      live = false
    }
  }, [sport, day, warm])

  useEffect(() => {
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = previous
      window.removeEventListener('keydown', onKey)
    }
  }, [onClose])

  // Does this number belong to a player who can pay a pending extra in
  // the app? Staff-only lookup, debounced. Any failure is a walk-in:
  // collect now, never leave an unpayable debt.
  useEffect(() => {
    if (phone.length !== 10) return
    const seq = ++lookupSeq.current
    const timer = setTimeout(async () => {
      try {
        const res = await authedFetch(`/api/super-admin/bookings/manual?phone=${phone}`, { session: true })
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
          setName('')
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
  }, [phone])

  const digits = phone.replace(/\D/g, '')
  const phoneOk = /^[6-9]\d{9}$/.test(digits)
  const isPlayer = lookup === 'player'
  const nameNeeded = !isPlayer
  const slotsTotal = picks.reduce((n, p) => n + p.pricePaise, 0)

  // A walk-in has no app account, so every extra is collected with the
  // slot hand and must use the sale's own method. A registered player may
  // leave a charge for the app.
  const saleExtraMode: BookingExtraMode = method === 'cash' ? 'cash' : 'online'
  const effectiveMode = (x: ManualExtra): BookingExtraMode => (isPlayer ? x.mode : saleExtraMode)
  const extraPaise = (x: ManualExtra) => {
    const n = Number(x.rupees)
    return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : 0
  }
  const paidExtras = extras.filter((x) => effectiveMode(x) !== 'pending').reduce((n, x) => n + extraPaise(x), 0)
  const pendingExtras = extras.filter((x) => effectiveMode(x) === 'pending').reduce((n, x) => n + extraPaise(x), 0)
  const extrasTotal = paidExtras + pendingExtras
  const collectNow = slotsTotal + paidExtras

  const forcePaidExtras = (mode: 'cash' | 'gpay') => {
    const want: BookingExtraMode = mode === 'cash' ? 'cash' : 'online'
    setExtras((prev) => (prev.every((x) => x.mode === want) ? prev : prev.map((x) => ({ ...x, mode: want }))))
  }

  const onPhoneChange = (raw: string) => {
    const next = raw.replace(/\D/g, '').slice(0, 10)
    setPhone(next)
    setFailed(false)
    setError('')
    setPlayerName('')
    // A number that is not ten digits yet cannot be a player - the
    // lookup runs on the finished number.
    setLookup(next.length === 10 ? 'checking' : 'idle')
    forcePaidExtras(method)
  }

  const chooseMethod = (next: 'cash' | 'gpay') => {
    setMethod(next)
    setFailed(false)
    setError('')
    if (!isPlayer) forcePaidExtras(next)
  }

  const addExtra = () => {
    if (extras.length >= MAX_EXTRAS) return
    setExtras((prev) => [
      ...prev,
      { id: crypto.randomUUID(), label: '', rupees: '', mode: saleExtraMode },
    ])
    setFailed(false)
    setError('')
  }

  const patchExtra = (id: string, patch: Partial<ManualExtra>) => {
    setExtras((prev) => prev.map((x) => (x.id === id ? { ...x, ...patch } : x)))
    setFailed(false)
    setError('')
  }

  const removeExtra = (id: string) => {
    setExtras((prev) => prev.filter((x) => x.id !== id))
    setFailed(false)
    setError('')
  }

  const toggle = (court: BookingCourt, slot: BookingSlot) => {
    if (slot.status !== 'free') return
    setFailed(false)
    setError('')
    setPicks((prev) => {
      const at = prev.findIndex((p) => p.courtId === court.id && p.start === slot.start)
      if (at >= 0) return prev.filter((_, i) => i !== at)
      return [...prev, { courtId: court.id, start: slot.start, pricePaise: slot.pricePaise }]
    })
  }

  const submit = async () => {
    if (busy || confirming.current || picks.length === 0 || !phoneOk) return
    const markedExtras = extras.map((x) => ({
      ...x,
      labelBad: x.label.trim().length === 0,
      amountBad: !x.rupees || !Number.isFinite(Number(x.rupees)) || extraPaise(x) <= 0,
    }))
    const extrasOk = markedExtras.every((x) => !x.labelBad && !x.amountBad)
    const nameOk = !nameNeeded || name.trim().length > 0
    setExtras(markedExtras)
    setFailed(false)
    setError('')
    if (!nameOk || !extrasOk) return

    confirming.current = true
    setBusy(true)
    const body = {
      customerName: nameNeeded ? name.trim() : '',
      phone: digits,
      sport,
      date: day,
      method,
      slots: picks.map((p) => ({ courtId: p.courtId, slotStart: p.start })),
      extras: markedExtras.map((x) => ({
        label: x.label.trim(),
        amountPaise: extraPaise(x),
        paymentMode: effectiveMode(x),
      })),
    }
    try {
      // A key answers only the cart it was minted for. If the server says
      // the saved key belongs to a different cart, take a fresh key and
      // submit the cart on screen - the staff always get the sale they
      // see, never an older one.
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
          toast.show({ title: copy.takenTitle, body: '', tone: 'error' })
          setPicks([])
          cartKey.current = null
        } else {
          if (data?.code === 'no-account') setError(copy.noAccountHint)
          else if (data?.code === 'extras-method') setError(copy.extrasMethodErr)
          setFailed(true)
        }
        void load()
        setBusy(false)
        return
      }
      toast.show({ title: copy.doneTitle, body: '', tone: 'success' })
      setBusy(false)
      onCreated()
    } catch {
      toast.show({ title: copy.failedTitle, body: '', tone: 'error' })
      setFailed(true)
      setBusy(false)
    } finally {
      confirming.current = false
    }
  }

  const input =
    'min-h-[48px] w-full rounded-2xl bg-white/[0.04] px-3.5 text-[14px] font-bold text-white placeholder:font-normal placeholder:text-white/30 ring-1 ring-white/10 transition-all focus:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red'

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-veil/85 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onMouseDown={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        onMouseDown={(e) => e.stopPropagation()}
        className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-t-[26px] border border-white/10 bg-elevated p-5 shadow-[0_25px_100px_rgba(0,0,0,0.6)] sm:rounded-[26px] sm:p-6"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-xl font-black tracking-tight text-white">{copy.sheetHeading}</h2>
            <p className="mt-1 text-[13px] font-semibold text-white/50">{copy.sheetBody}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={copy.closeLabel}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/[0.06] text-white/60 ring-1 ring-white/10 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red"
          >
            <X aria-hidden className="h-5 w-5" />
          </button>
        </div>

        {/* The day is the staff's choice: the sheet opens on the day the
            console shows, and the day can be moved if that one is full. */}
        <label className="mt-4 block">
          <span className="mb-1.5 block text-[11px] font-extrabold uppercase tracking-[0.14em] text-white/50">
            {copy.dateLabel}
          </span>
          <input
            type="date"
            suppressHydrationWarning
            value={day}
            min={venueToday()}
            onChange={(e) => {
              if (!/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) return
              setDay(e.target.value)
              setPicks([])
              setFailed(false)
              setError('')
            }}
            className={`${input} tabular-nums`}
          />
        </label>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 block text-[11px] font-extrabold uppercase tracking-[0.14em] text-white/50">
              {copy.sportLabel}
            </span>
            <select
              value={sport}
              onChange={(e) => setSport(e.target.value)}
              className={`${input} appearance-none`}
            >
              {sports.map((s) => (
                <option key={s.slug} value={s.slug} className="bg-elevated">
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-[11px] font-extrabold uppercase tracking-[0.14em] text-white/50">
              {copy.phoneLabel}
            </span>
            <input
              type="tel"
              inputMode="numeric"
              value={phone}
              onChange={(e) => onPhoneChange(e.target.value)}
              placeholder="9876543210"
              className={input}
            />
            <span className="mt-1 block text-[11px] font-semibold text-white/35">
              {isPlayer ? copy.registeredHint : lookup === 'walkin' ? copy.walkinHint : copy.phoneHint}
            </span>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-[11px] font-extrabold uppercase tracking-[0.14em] text-white/50">
              {copy.nameLabel}
            </span>
            <input
              type="text"
              value={isPlayer ? playerName : name}
              onChange={(e) => setName(e.target.value.slice(0, 100))}
              disabled={isPlayer}
              placeholder={isPlayer ? playerName : ''}
              className={`${input} disabled:opacity-50`}
            />
          </label>
          <div>
            <span className="mb-1.5 block text-[11px] font-extrabold uppercase tracking-[0.14em] text-white/50">
              {copy.methodLabel}
            </span>
            <div className="flex gap-2">
              {(['cash', 'gpay'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => chooseMethod(m)}
                  aria-pressed={method === m}
                  className={`min-h-[48px] flex-1 rounded-2xl text-[13px] font-extrabold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red ${
                    method === m
                      ? 'bg-red text-white shadow-[0_10px_26px_rgba(220,38,38,0.35)]'
                      : 'bg-white/[0.04] text-white/65 ring-1 ring-white/10 hover:bg-white/[0.08]'
                  }`}
                >
                  {m === 'cash' ? copy.methodCash : copy.methodGpay}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-white/50">
              {copy.slotsLabel}
            </span>
            <span className="text-[12px] font-extrabold text-white tabular-nums">{inr(slotsTotal)}</span>
          </div>
          {/* What each slot means, in one line. */}
          <div className="mt-2 flex flex-wrap gap-1.5">
            {(
              [
                { dot: 'bg-white/25', label: copy.slotFreeLabel },
                { dot: 'bg-emerald-400', label: copy.slotBookedLabel },
                { dot: 'bg-white/15', label: copy.slotCancelledLabel },
                { dot: 'bg-sky-400', label: copy.slotHeldLabel },
                { dot: 'bg-slate-400', label: copy.slotClosedLabel },
                { dot: 'bg-white/10', label: copy.slotPastLabel },
              ] as const
            ).map((l) => (
              <span
                key={l.label}
                className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.03] px-2.5 py-1 text-[10px] font-extrabold text-white/60 ring-1 ring-white/10"
              >
                <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${l.dot}`} />
                {l.label}
              </span>
            ))}
          </div>
          {loading ? (
            <p className="mt-2 flex items-center gap-2 rounded-2xl bg-white/[0.03] px-4 py-4 text-[13px] font-semibold text-white/50">
              <Loader2 aria-hidden className="h-4 w-4 animate-spin" />
              {copy.loadingLabel}
            </p>
          ) : (
            <div className="mt-2 space-y-3">
              {courts.map((court) => (
                <div key={court.id} className="rounded-2xl bg-white/[0.03] p-3 ring-1 ring-white/[0.07]">
                  <p className="text-[12px] font-extrabold text-white/70">{court.name}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {court.slots.map((slot) => {
                      const on = picks.some((p) => p.courtId === court.id && p.start === slot.start)
                      const free = slot.status === 'free'
                      // Every slot says what it is: booked, cancelled,
                      // held, closed or past. A slot whose booking was
                      // cancelled is free again - and says so.
                      const state = slotState(slot, copy)
                      return (
                        <button
                          key={`${court.id}-${slot.start}`}
                          type="button"
                          disabled={!free}
                          onClick={() => toggle(court, slot)}
                          className={`flex min-h-[44px] min-w-[62px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-1 text-[11px] font-extrabold tabular-nums transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red ${
                            on
                              ? 'bg-red text-white'
                              : state.tone
                                ? state.tone
                                : 'bg-white/[0.05] text-white/70 ring-1 ring-white/10 hover:bg-white/[0.1]'
                          }`}
                        >
                          <span>{slot.start}</span>
                          <span
                            className={`text-[8px] font-extrabold uppercase tracking-[0.08em] ${
                              on ? 'text-white/80' : free ? 'text-white/30' : state.ink
                            }`}
                          >
                            {state.label}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))}
              {courts.length === 0 && (
                <p className="rounded-2xl bg-white/[0.03] px-4 py-4 text-[13px] font-semibold text-white/45">
                  {copy.pickHint}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Extra charges - the counter picker's extras. */}
        <div className="mt-4 rounded-2xl bg-white/[0.02] p-3 ring-1 ring-white/[0.07]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-white/50">
              {copy.extrasTitle}
            </span>
            <button
              type="button"
              onClick={addExtra}
              disabled={extras.length >= MAX_EXTRAS}
              className="inline-flex min-h-[40px] items-center gap-1 rounded-full bg-white/[0.05] px-3 text-[11px] font-extrabold text-white/70 ring-1 ring-white/10 transition-all hover:bg-white/[0.08] hover:text-white active:scale-[0.98] disabled:opacity-40"
            >
              <Plus aria-hidden className="h-3.5 w-3.5" />
              {copy.extraAddLabel}
            </button>
          </div>
          <p className="mt-1 text-[11px] font-semibold leading-snug text-white/40">
            {isPlayer
              ? copy.pendingHint
              : phone.length < 10
                ? copy.extrasPhoneHint
                : lookup === 'checking' || lookup === 'idle'
                  ? copy.lookupCheckingLabel
                  : copy.noAccountHint}
          </p>

          {extras.length > 0 && (
            <ul className="mt-2 space-y-2">
              {extras.map((x) => (
                <li key={x.id} className="rounded-xl bg-white/[0.03] p-2.5 ring-1 ring-white/[0.06]">
                  <div className="flex items-start gap-2">
                    <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-[1fr_120px]">
                      <div>
                        <span className="mb-1.5 block text-[10px] font-extrabold uppercase tracking-[0.12em] text-white/45">
                          {copy.extraLabel}
                        </span>
                        <input
                          type="text"
                          value={x.label}
                          onChange={(e) => patchExtra(x.id, { label: e.target.value, labelBad: false })}
                          aria-invalid={x.labelBad}
                          maxLength={200}
                          placeholder={copy.extraLabelPlaceholder}
                          className="min-h-[48px] w-full rounded-xl bg-white/[0.04] px-3 text-[14px] font-semibold text-white placeholder:font-normal placeholder:text-white/25 ring-1 ring-white/10 transition-all focus:bg-white/[0.06] focus:outline-none focus:ring-2 focus:ring-red aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-red"
                        />
                        {x.labelBad && (
                          <p role="alert" className="mt-1 text-[11px] font-bold text-red-200">
                            {copy.extraLabelErr}
                          </p>
                        )}
                      </div>
                      <div>
                        <span className="mb-1.5 block text-[10px] font-extrabold uppercase tracking-[0.12em] text-white/45">
                          {copy.extraAmountLabel}
                        </span>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={x.rupees}
                          onChange={(e) => patchExtra(x.id, { rupees: e.target.value, amountBad: false })}
                          aria-invalid={x.amountBad}
                          className="min-h-[48px] w-full rounded-xl bg-white/[0.04] px-3 text-[14px] font-semibold text-white tabular-nums ring-1 ring-white/10 transition-all focus:bg-white/[0.06] focus:outline-none focus:ring-2 focus:ring-red aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-red"
                        />
                        <p
                          className={`mt-1 text-[10px] font-semibold leading-snug ${
                            x.amountBad ? 'text-red-200' : 'text-white/35'
                          }`}
                        >
                          {x.amountBad
                            ? copy.extraAmountErr
                            : extraPaise(x) > 0
                              ? `${isPlayer && x.mode === 'pending' ? copy.extrasPendingLabel : copy.extrasPaidLabel} ${inr(extraPaise(x))}`
                              : copy.extraAmountHint}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeExtra(x.id)}
                      aria-label={`${copy.extraRemoveLabel}${x.label ? ` ${x.label}` : ''}`}
                      className="mt-6 flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-white/40 ring-1 ring-white/10 transition-all hover:bg-red/10 hover:text-red-200 active:scale-[0.97]"
                    >
                      <X aria-hidden className="h-4 w-4" />
                    </button>
                  </div>
                  {isPlayer ? (
                    <div className="mt-2">
                      <span className="block text-[10px] font-extrabold uppercase tracking-[0.12em] text-white/35">
                        {copy.extraModeLabel}
                      </span>
                      <div
                        className="mt-1 grid grid-cols-3 gap-1"
                        role="radiogroup"
                        aria-label={copy.extraModeLabel}
                      >
                        {(
                          [
                            { id: 'pending', label: copy.extraPendingLabel },
                            { id: 'cash', label: copy.extraCashLabel },
                            { id: 'online', label: copy.extraOnlineLabel },
                          ] as const
                        ).map((m) => (
                          <button
                            key={m.id}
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
                      {copy.extrasPaidLabel} · {method === 'cash' ? copy.methodCash : copy.methodGpay}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="mt-4 space-y-1 text-[12px] font-bold text-white/55 tabular-nums">
          <p className="flex items-center justify-between">
            <span>{copy.totalLabel}</span>
            <span className="text-white">{inr(slotsTotal)}</span>
          </p>
          {extras.length > 0 && (
            <>
              <p className="flex items-center justify-between">
                <span>{copy.extrasTitle}</span>
                <span className="text-white">{inr(extrasTotal)}</span>
              </p>
              {pendingExtras > 0 && (
                <p className="flex items-center justify-between text-teal-200/80">
                  <span>{copy.extrasPendingLabel}</span>
                  <span>{inr(pendingExtras)}</span>
                </p>
              )}
              <p className="flex items-center justify-between pt-0.5 text-[16px] font-black text-white">
                <span>{copy.collectNowLabel}</span>
                <span>{inr(collectNow)}</span>
              </p>
            </>
          )}
        </div>

        {failed && (
          <p role="alert" className="mt-3 rounded-2xl bg-red/10 px-4 py-3 text-[13px] font-bold text-red-200 ring-1 ring-red/40">
            {error || copy.failedTitle}
          </p>
        )}

        <button
          type="button"
          onClick={() => void submit()}
          disabled={busy || picks.length === 0 || !phoneOk || (nameNeeded && name.trim().length === 0)}
          aria-busy={busy}
          className="mt-4 inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-red px-6 text-[15px] font-extrabold text-white shadow-[0_10px_32px_rgba(220,38,38,0.45)] transition-all hover:brightness-110 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />}
          {busy ? copy.creatingLabel : copy.confirmLabel}
          {!busy && <span className="tabular-nums">· {inr(collectNow)}</span>}
        </button>
        {pendingExtras > 0 && (
          <p className="mt-1.5 text-center text-[11px] font-semibold text-teal-200/70 tabular-nums">
            + {inr(pendingExtras)} {copy.extrasPendingLabel}
          </p>
        )}
      </div>
    </div>
  )
}
