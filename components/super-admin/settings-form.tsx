'use client'

/*
 * Booking numbers: days ahead, fallback length, fallback advance, hold
 * time. Hero numeral with a live date-range preview, one icon card per
 * number with its helper and Current pill; failures name the exact
 * field and red-ring it. Every word arrives via props — nothing
 * hardcoded.
 */

import { useState } from 'react'
import type { FormEvent } from 'react'
import { CalendarDays, Hourglass, Timer } from 'lucide-react'
import { authedFetch } from '@/components/lib/authed-fetch'
import { toast } from '@/components/ui/toaster'

export interface SettingsFormCopy {
  heading: string
  body: string
  windowLabel: string
  windowHint: string
  holdLabel: string
  holdHint: string
  unpaidLabel: string
  unpaidHint: string
  saveLabel: string
  savingLabel: string
  savedTitle: string
  savedBody: string
  invalidLabel: string
  errWindowLabel: string
  errHoldLabel: string
  errUnpaidLabel: string
  failedLabel: string
}

export interface SettingsValues {
  bookingWindowDays: number
  defaultSlotLengthMinutes: number
  defaultAdvancePercent: number
  holdMinutes: number
  unpaidExpiryMinutes: number
}

const label = 'mb-1.5 block text-[13px] font-extrabold uppercase tracking-[0.14em] text-white/55'
const field =
  'min-h-[56px] w-full rounded-2xl bg-black/30 px-4 text-2xl font-black tracking-tight text-white ring-1 ring-white/10 transition-all focus:bg-black/40 focus:outline-none focus:ring-2 focus:ring-red aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-red'

type Bad = 'window' | 'hold' | 'unpaid' | null

function fmtDay(d: Date) {
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
}

export function SettingsForm({ initial, copy }: { initial: SettingsValues; copy: SettingsFormCopy }) {
  const [form, setForm] = useState({
    window: String(initial.bookingWindowDays),
    hold: String(initial.holdMinutes),
    unpaid: String(initial.unpaidExpiryMinutes),
  })
  const [bad, setBad] = useState<Bad>(null)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)

  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => {
    setForm((f) => ({ ...f, [k]: e.target.value }))
    setBad(null)
    setFailed(false)
  }

  const windowDays = Number(form.window)
  const windowOk = Number.isInteger(windowDays) && windowDays >= 1 && windowDays <= 30
  const today = new Date()
  const last = new Date(today.getTime() + (windowOk ? windowDays - 1 : 0) * 86400000)

  const onSave = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    const hold = Number(form.hold)
    if (!windowOk) {
      setBad('window')
      return
    }
    if (!Number.isFinite(hold) || !Number.isInteger(hold) || hold < 1 || hold > 30) {
      setBad('hold')
      return
    }
    const unpaid = Number(form.unpaid)
    if (!Number.isFinite(unpaid) || !Number.isInteger(unpaid) || unpaid < 5 || unpaid > 180) {
      setBad('unpaid')
      return
    }
    setBusy(true)
    setBad(null)
    setFailed(false)
    try {
      const res = await authedFetch('/api/super-admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bookingWindowDays: windowDays, holdMinutes: hold, unpaidExpiryMinutes: unpaid }),
        session: true,
      })
      if (!res.ok) {
        setFailed(true)
        return
      }
      toast.show({ title: copy.savedTitle, body: copy.savedBody, tone: 'success' })
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  const errText: Record<Exclude<Bad, null>, string> = {
    window: copy.errWindowLabel,
    hold: copy.errHoldLabel,
    unpaid: copy.errUnpaidLabel,
  }

  const cards = [
    { key: 'window', icon: CalendarDays, tint: 'red', label: copy.windowLabel, hint: copy.windowHint, current: `${initial.bookingWindowDays}`, badKey: 'window' as const, mode: 'numeric' as const },
    { key: 'hold', icon: Timer, tint: 'amber', label: copy.holdLabel, hint: copy.holdHint, current: `${initial.holdMinutes}`, badKey: 'hold' as const, mode: 'numeric' as const },
    { key: 'unpaid', icon: Hourglass, tint: 'teal', label: copy.unpaidLabel, hint: copy.unpaidHint, current: `${initial.unpaidExpiryMinutes}`, badKey: 'unpaid' as const, mode: 'numeric' as const },
  ]

  const tintRing: Record<string, string> = {
    red: 'ring-red/30',
    amber: 'ring-amber-300/25',
    teal: 'ring-teal-300/25',
  }
  const tintChip: Record<string, string> = {
    red: 'bg-red/15 text-red-200 ring-red/40',
    amber: 'bg-amber-400/10 text-amber-200 ring-amber-300/30',
    teal: 'bg-teal-400/10 text-teal-200 ring-teal-300/30',
  }

  return (
    <div>
      <section className="relative overflow-hidden rounded-[24px] bg-gradient-to-br from-white/[0.09] via-white/[0.04] to-red/[0.08] p-5 ring-1 ring-white/10 md:p-7">
        <span
          aria-hidden
          className="pointer-events-none absolute -right-10 -top-12 h-32 w-32 rounded-full bg-[radial-gradient(closest-side,rgba(220,38,38,0.28),transparent)] blur-xl"
        />
        <p className="relative text-xs font-extrabold uppercase tracking-[0.14em] text-white/45">{copy.heading}</p>
        <div className="relative mt-1 flex flex-wrap items-end gap-x-4 gap-y-1">
          <p className="text-6xl font-black tracking-tight text-white">
            {windowOk ? windowDays : '–'}
            <span aria-hidden className="text-red">
              .
            </span>
          </p>
          <p className="pb-2 text-sm font-bold text-white/60">
            {fmtDay(today)} → {fmtDay(last)}
          </p>
        </div>
        <p className="relative mt-2 max-w-xl text-[13px] leading-relaxed text-white/55">{copy.body}</p>
      </section>

      <form onSubmit={onSave} noValidate className="mt-4">
        <div className="grid gap-3 sm:grid-cols-2">
          {cards.map((c) => {
            const Icon = c.icon
            return (
              <div
                key={c.key}
                className={`relative overflow-hidden rounded-[20px] bg-white/[0.03] p-4 ring-1 transition-all focus-within:ring-red/50 hover:ring-white/20 ${tintRing[c.tint]}`}
              >
                <div className="flex items-center gap-2.5">
                  <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ring-1 ${tintChip[c.tint]}`}>
                    <Icon aria-hidden className="h-5 w-5" />
                  </span>
                  <label className="text-[13px] font-extrabold uppercase tracking-[0.12em] text-white/70" htmlFor={`settings-${c.key}`}>
                    {c.label}
                  </label>
                </div>
                <input
                  suppressHydrationWarning
                  id={`settings-${c.key}`}
                  inputMode={c.mode}
                  value={form[c.key as keyof typeof form]}
                  onChange={set(c.key as keyof typeof form)}
                  aria-invalid={bad === c.badKey}
                  className={`mt-3 ${field}`}
                />
                <p className="mt-2 text-xs leading-relaxed text-white/45">{c.hint}</p>
                <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-white/[0.04] px-2.5 py-0.5 text-[11px] font-bold text-white/60 ring-1 ring-white/10">
                  Current: <span className="text-white">{c.current}</span>
                </p>
              </div>
            )
          })}
        </div>

        {(bad !== null || failed) && (
          <p role="alert" className="mt-4 rounded-2xl bg-red/10 px-4 py-3 text-sm font-bold text-red-200 ring-1 ring-red/40">
            {failed ? copy.failedLabel : `${copy.invalidLabel} ${errText[bad as Exclude<Bad, null>]}`}
          </p>
        )}
        <button
          suppressHydrationWarning
          type="submit"
          disabled={busy}
          className="mt-4 flex min-h-[52px] w-full items-center justify-center rounded-2xl bg-gradient-to-b from-red to-[#a31212] px-5 text-[15px] font-extrabold text-white shadow-[0_8px_24px_rgba(220,38,38,0.45)] transition-all hover:scale-[1.01] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white active:scale-[0.99] disabled:opacity-60"
        >
          {busy ? copy.savingLabel : copy.saveLabel}
        </button>
      </form>
    </div>
  )
}
