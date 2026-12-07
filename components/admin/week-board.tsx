'use client'

/*
 * The Admin weekly calendar (BRIEF 7.1): bookings and pending orders for
 * today and the next six days, one column per day, and the walk-in booking
 * sheet on top of the live availability the players see. Free slots are
 * read from /api/availability, so the board can never disagree with the
 * player's calendar.
 *
 * Every word arrives via props - nothing hardcoded.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { CalendarDays, Loader2, Plus, X } from 'lucide-react'
import { toast } from '@/components/ui/toaster'
import { authedFetch } from '@/components/lib/authed-fetch'
import { AdminOrderRow } from '@/components/admin/admin-order-row'
import type { AdminOrderRowCopy, AdminOrderRowData } from '@/components/admin/admin-order-row'

export interface WeekDay {
  date: string
  label: string
  dayNumber: string
  isToday: boolean
  isTomorrow: boolean
  orders: AdminOrderRowData[]
  collectedPaise: number
  duePaise: number
}

export interface WeekBoardCopy extends AdminOrderRowCopy {
  calendarHeading: string
  calendarBody: string
  todayLabel: string
  tomorrowLabel: string
  dayBookingsLabel: string
  dayCollectedLabel: string
  dayDueLabel: string
  dayEmpty: string
  newBookingLabel: string
  sheetHeading: string
  sheetBody: string
  sportLabel: string
  courtLabel: string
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
  refreshLabel: string
  loadingLabel: string
}

interface Slot {
  start: string
  end: string
  pricePaise: number
  status: 'free' | 'held' | 'booked' | 'past' | 'closed'
}

interface Court {
  id: string
  name: string
  slots: Slot[]
}

const inr = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN')}`

export function WeekBoard({
  days,
  sports,
  copy,
}: {
  days: WeekDay[]
  sports: Array<{ slug: string; name: string }>
  copy: WeekBoardCopy
}) {
  const router = useRouter()
  const [sheetDate, setSheetDate] = useState<string | null>(null)

  return (
    <section className="mx-auto max-w-[1500px] px-4 py-6">
      <div className="rounded-[26px] bg-gradient-to-br from-blue/50 via-white/[0.06] to-red/40 p-[1.5px] shadow-[0_18px_60px_rgba(31,58,147,0.28)] ring-1 ring-white/10">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[24px] bg-[#081126]/95 px-5 py-4">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-[0.16em] text-blue-200/70">
              <CalendarDays aria-hidden className="h-3.5 w-3.5" />
              {copy.calendarHeading}
            </p>
            <h1 className="mt-1 text-2xl font-black tracking-tight text-white">{copy.calendarBody}</h1>
          </div>
          <button
            type="button"
            onClick={() => router.refresh()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-white/[0.05] px-4 text-[13px] font-extrabold text-white/75 ring-1 ring-white/10 transition-all hover:bg-white/[0.09] hover:text-white active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red"
          >
            {copy.refreshLabel}
          </button>
        </div>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-7">
        {days.map((day) => (
          <div
            key={day.date}
            className="flex min-h-[220px] flex-col rounded-[22px] bg-white/[0.03] p-3 ring-1 ring-white/[0.07]"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-white/45">{day.label}</p>
                <p className="mt-0.5 text-xl font-black tracking-tight text-white tabular-nums">{day.dayNumber}</p>
              </div>
              {day.isToday ? (
                <span className="rounded-full bg-red/15 px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-[0.14em] text-red-200 ring-1 ring-red/40">
                  {copy.todayLabel}
                </span>
              ) : day.isTomorrow ? (
                <span className="rounded-full bg-blue/15 px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-[0.14em] text-blue-200 ring-1 ring-blue/400/30">
                  {copy.tomorrowLabel}
                </span>
              ) : null}
            </div>

            <div className="mt-2.5 grid grid-cols-3 gap-1.5 text-center">
              <div className="rounded-xl bg-white/[0.04] px-1 py-1.5">
                <p className="text-[13px] font-black text-white tabular-nums">{day.orders.length}</p>
                <p className="text-[9px] font-extrabold uppercase tracking-[0.1em] text-white/35">
                  {copy.dayBookingsLabel}
                </p>
              </div>
              <div className="rounded-xl bg-emerald-400/[0.06] px-1 py-1.5">
                <p className="text-[13px] font-black text-emerald-200 tabular-nums">
                  {inr(day.collectedPaise)}
                </p>
                <p className="text-[9px] font-extrabold uppercase tracking-[0.1em] text-emerald-200/60">
                  {copy.dayCollectedLabel}
                </p>
              </div>
              <div className="rounded-xl bg-red/[0.06] px-1 py-1.5">
                <p className="text-[13px] font-black text-red-200 tabular-nums">{inr(day.duePaise)}</p>
                <p className="text-[9px] font-extrabold uppercase tracking-[0.1em] text-red-200/60">
                  {copy.dayDueLabel}
                </p>
              </div>
            </div>

            <div className="mt-2.5 flex-1 space-y-2">
              {day.orders.length === 0 ? (
                <p className="rounded-xl bg-white/[0.02] px-3 py-3 text-[12px] font-semibold text-white/35">
                  {copy.dayEmpty}
                </p>
              ) : (
                day.orders.map((order) => (
                  <AdminOrderRow key={order.id} order={order} copy={copy} />
                ))
              )}
            </div>

            <button
              type="button"
              onClick={() => setSheetDate(day.date)}
              className="mt-3 inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl bg-white/[0.05] text-[12px] font-extrabold text-white/75 ring-1 ring-white/10 transition-all hover:bg-white/[0.1] hover:text-white active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red"
            >
              <Plus aria-hidden className="h-3.5 w-3.5" />
              {copy.newBookingLabel}
            </button>
          </div>
        ))}
      </div>

      {sheetDate && (
        <BookingSheet
          date={sheetDate}
          sports={sports}
          copy={copy}
          onClose={() => setSheetDate(null)}
          onCreated={() => {
            setSheetDate(null)
            router.refresh()
          }}
        />
      )}
    </section>
  )
}

function BookingSheet({
  date,
  sports,
  copy,
  onClose,
  onCreated,
}: {
  date: string
  sports: Array<{ slug: string; name: string }>
  copy: WeekBoardCopy
  onClose: () => void
  onCreated: () => void
}) {
  const [sport, setSport] = useState(sports[0]?.slug ?? '')
  const [courts, setCourts] = useState<Court[]>([])
  const [loading, setLoading] = useState(true)
  const [picks, setPicks] = useState<Array<{ courtId: string; start: string; pricePaise: number }>>([])
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [registered, setRegistered] = useState<null | { registered: boolean; name: string | null }>(null)
  const [method, setMethod] = useState<'cash' | 'gpay'>('cash')
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const cartKey = useRef<string>(crypto.randomUUID())

  const load = useCallback(async () => {
    if (!sport) {
      setCourts([])
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      const res = await authedFetch(`/api/availability?sport=${encodeURIComponent(sport)}&date=${date}`, {
        session: true,
      })
      const data = await res.json().catch(() => null)
      setCourts(
        (data?.courts ?? []).map((c: { id: string; name: string; slots: Slot[] }) => ({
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
  }, [sport, date])

  useEffect(() => {
    let live = true
    const run = async () => {
      if (!sport) {
        setCourts([])
        setLoading(false)
        return
      }
      try {
        const res = await authedFetch(`/api/availability?sport=${encodeURIComponent(sport)}&date=${date}`, {
          session: true,
        })
        const data = await res.json().catch(() => null)
        if (!live) return
        setCourts(
          (data?.courts ?? []).map((c: { id: string; name: string; slots: Slot[] }) => ({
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
  }, [sport, date])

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

  const digits = phone.replace(/\D/g, '')
  const phoneOk = /^[6-9]\d{9}$/.test(digits)
  const nameNeeded = registered?.registered !== true
  const total = picks.reduce((n, p) => n + p.pricePaise, 0)

  const lookup = async () => {
    if (!phoneOk) {
      setRegistered(null)
      return
    }
    try {
      const res = await authedFetch(`/api/super-admin/bookings/manual?phone=${digits}`, { session: true })
      const data = await res.json().catch(() => null)
      if (data?.ok) setRegistered({ registered: Boolean(data.registered), name: data.name ?? null })
    } catch {
      setRegistered(null)
    }
  }

  const toggle = (court: Court, slot: Slot) => {
    if (slot.status !== 'free') return
    setFailed(false)
    setPicks((prev) => {
      const at = prev.findIndex((p) => p.courtId === court.id && p.start === slot.start)
      if (at >= 0) return prev.filter((_, i) => i !== at)
      return [...prev, { courtId: court.id, start: slot.start, pricePaise: slot.pricePaise }]
    })
  }

  const submit = async () => {
    if (busy || picks.length === 0 || !phoneOk) return
    if (nameNeeded && name.trim().length === 0) return
    setBusy(true)
    setFailed(false)
    const body = {
      customerName: nameNeeded ? name.trim() : '',
      phone: digits,
      sport,
      date,
      method,
      slots: picks.map((p) => ({ courtId: p.courtId, slotStart: p.start })),
    }
    try {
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
        toast.show({
          title: data?.code === 'taken' ? copy.takenTitle : copy.failedTitle,
          body: '',
          tone: 'error',
        })
        setFailed(true)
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
    }
  }

  const input =
    'min-h-[48px] w-full rounded-2xl bg-white/[0.04] px-3.5 text-[14px] font-bold text-white placeholder:font-normal placeholder:text-white/30 ring-1 ring-white/10 transition-all focus:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red'

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#03081a]/85 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onMouseDown={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        onMouseDown={(e) => e.stopPropagation()}
        className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-t-[26px] border border-white/10 bg-[#081126] p-5 shadow-[0_25px_100px_rgba(0,0,0,0.6)] sm:rounded-[26px] sm:p-6"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-xl font-black tracking-tight text-white">{copy.sheetHeading}</h2>
            <p className="mt-1 text-[13px] font-semibold text-white/50">{copy.sheetBody}</p>
            <p className="mt-0.5 text-[12px] font-bold text-white/35">{date}</p>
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
                <option key={s.slug} value={s.slug} className="bg-[#081126]">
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
              onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
              onBlur={() => void lookup()}
              placeholder="9876543210"
              className={input}
            />
            <span className="mt-1 block text-[11px] font-semibold text-white/35">
              {registered?.registered
                ? copy.registeredHint
                : registered
                  ? copy.walkinHint
                  : copy.phoneHint}
            </span>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-[11px] font-extrabold uppercase tracking-[0.14em] text-white/50">
              {copy.nameLabel}
            </span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value.slice(0, 100))}
              disabled={registered?.registered === true}
              placeholder={registered?.registered ? registered.name ?? '' : ''}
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
                  onClick={() => setMethod(m)}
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
            <span className="text-[12px] font-extrabold text-white tabular-nums">{inr(total)}</span>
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
                      return (
                        <button
                          key={`${court.id}-${slot.start}`}
                          type="button"
                          disabled={!free}
                          onClick={() => toggle(court, slot)}
                          className={`min-h-[38px] rounded-xl px-2.5 text-[11px] font-extrabold tabular-nums transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red ${
                            on
                              ? 'bg-red text-white'
                              : free
                                ? 'bg-white/[0.05] text-white/70 ring-1 ring-white/10 hover:bg-white/[0.1]'
                                : 'bg-white/[0.02] text-white/25 line-through'
                          }`}
                        >
                          {slot.start}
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

        {failed && (
          <p role="alert" className="mt-3 rounded-2xl bg-red/10 px-4 py-3 text-[13px] font-bold text-red-200 ring-1 ring-red/40">
            {copy.failedTitle}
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
        </button>
      </div>
    </div>
  )
}
