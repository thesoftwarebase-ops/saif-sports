'use client'

/*
 * Courts of one sport: cards (price, advance, slot length) with a dashed
 * + card opening the add/edit modal, two-tap remove with the live-booking
 * guard. Rupees in, paise out. Empty slot length inherits the sport.
 * Every word arrives via props — nothing hardcoded.
 */

import { useState } from 'react'
import type { FormEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Plus, Trash2, X } from 'lucide-react'
import { toast } from '@/components/ui/toaster'
import { authedFetch } from '@/components/lib/authed-fetch'
import { resolveCourtView, resolvePeakPrice } from '@/lib/pricing.js'

export interface CourtRow {
  id: string
  sportId: string
  name: string
  basePricePaise: number
  advancePercent: number
  slotLengthMinutes: number | null
  peakPricePaise: number | null
}

export interface CourtsManagerCopy {
  courtsLabel: string
  slotLabel: string
  advanceLabel: string
  defaultLabel: string
  newLabel: string
  newBody: string
  nameLabel: string
  namePlaceholder: string
  priceLabel: string
  advanceInputLabel: string
  slotInputLabel: string
  peakLabel: string
  peakHint: string
  advanceMoneyLabel: string
  errNameLabel: string
  errPriceLabel: string
  errAdvanceLabel: string
  errSlotLabel: string
  errPeakLabel: string
  staleLabel: string
  saveFailedLabel: string
  openLabel: string
  slotTipBody: string
  nameHint: string
  priceHint: string
  advanceHint: string
  slotHint: string
  editLabel: string
  removeLabel: string
  confirmTitle: string
  confirmBody: string
  confirmLabel: string
  cancelLabel: string
  saveLabel: string
  savingLabel: string
  savedTitle: string
  removedTitle: string
  requiredLabel: string
  invalidLabel: string
  hasBookingsLabel: string
}

interface CourtForm {
  id: string | null
  name: string
  price: string
  advance: string
  slot: string
  peak: string
}

const field =
  'min-h-[52px] w-full rounded-2xl bg-white/[0.04] px-4 text-[15px] font-semibold text-white placeholder:font-normal placeholder:text-white/30 ring-1 ring-white/10 transition-all focus:bg-white/[0.06] focus:outline-none focus:ring-2 focus:ring-red aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-red'
const label = 'mb-1.5 block text-[13px] font-extrabold uppercase tracking-[0.14em] text-white/55'
const iconBtn =
  'flex min-h-[44px] items-center gap-1.5 rounded-full px-4 text-[13px] font-bold ring-1 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-[0.99] disabled:opacity-60'

export function CourtsManager({
  sportSlug,
  sportBasePaise,
  sportAdvance,
  sportSlotLength,
  sportPeakPrice,
  sportPeakStart,
  sportPeakEnd,
  settingsDefaultAdvance,
  settingsDefaultSlot,
  courts,
  copy,
}: {
  sportSlug: string
  sportBasePaise: number
  sportAdvance: number | null
  sportSlotLength: number
  sportPeakPrice: number | null
  sportPeakStart: string | null
  sportPeakEnd: string | null
  settingsDefaultAdvance: number
  settingsDefaultSlot: number
  courts: CourtRow[]
  copy: CourtsManagerCopy
}) {
  const router = useRouter()
  const [form, setForm] = useState<CourtForm | null>(null)
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [banner, setBanner] = useState<string | null>(null)
  const [fieldError, setFieldError] = useState(false)
  const [errorKey, setErrorKey] = useState<string | null>(null)
  const [saveFailed, setSaveFailed] = useState(false)
  const [staleView, setStaleView] = useState(false)
  const [serverNote, setServerNote] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const inr = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN')}`
  const sport = { basePricePaise: sportBasePaise, advancePercent: sportAdvance, slotLengthMinutes: sportSlotLength }
  const settingsDefault = { advancePercent: settingsDefaultAdvance, slotLengthMinutes: settingsDefaultSlot }
  const view = (court: CourtRow) => resolveCourtView({ court, sport, settings: settingsDefault })

  const set = (key: keyof CourtForm, value: string) => {
    setForm((f) => (f ? { ...f, [key]: value } : f))
  }
  const invalidFor = (key: string) => fieldError && (errorKey === null || errorKey === key)

  // New courts start life as a copy of the sport — clear any field to
  // inherit it live instead. Edits pre-fill the resolved values for the
  // same reason: what you see is what the booking charges.
  const openAdd = () => {
    setBanner(null)
    setFieldError(false)
    setErrorKey(null)
    setServerNote(null)
    setStaleView(false)
    setSaveFailed(false)
    setConfirmId(null)
    setForm({
      id: null,
      name: '',
      price: String(sportBasePaise / 100),
      advance: String(sportAdvance ?? settingsDefaultAdvance),
      slot: String(sportSlotLength),
      peak: sportPeakPrice === null ? '' : String(sportPeakPrice / 100),
    })
  }

  const openEdit = (court: CourtRow) => {
    setBanner(null)
    setFieldError(false)
    setErrorKey(null)
    setServerNote(null)
    setStaleView(false)
    setSaveFailed(false)
    setConfirmId(null)
    const v = view(court)
    setForm({
      id: court.id,
      name: court.name,
      price: String(v.price / 100),
      advance: String(v.advance),
      slot: String(v.slotLength),
      peak: (() => {
        const p = court.peakPricePaise ?? sportPeakPrice
        return p === null || p === undefined ? '' : String(p / 100)
      })(),
    })
  }

  const validate = (f: CourtForm): string | null => {
    if (!f.name.trim()) return 'name'
    if (f.price.trim() !== '') {
      const rupees = Number(f.price)
      if (!Number.isFinite(rupees) || rupees < 0 || rupees > 1000000) return 'price'
      if (!Number.isInteger(Math.round(rupees * 100)) || Math.round(rupees * 100) < 0) return 'price'
    }
    if (f.advance.trim() !== '') {
      const adv = Number(f.advance)
      if (!Number.isFinite(adv) || adv < 0 || adv > 100) return 'advance'
    }
    if (f.slot.trim() !== '') {
      const slot = Number(f.slot)
      if (!Number.isInteger(slot) || slot < 15 || slot > 240) return 'slot'
    }
    if (f.peak.trim() !== '') {
      const peak = Number(f.peak)
      if (!Number.isFinite(peak) || peak < 0) return 'peak'
    }
    return null
  }
  const errText: Record<string, string> = {
    name: copy.errNameLabel,
    price: copy.errPriceLabel,
    advance: copy.errAdvanceLabel,
    slot: copy.errSlotLabel,
    peak: copy.errPeakLabel,
  }

  const onSave = async (e: FormEvent) => {
    e.preventDefault()
    if (!form || busy) return
    const problem = validate(form)
    if (problem) {
      setFieldError(true)
      setErrorKey(problem)
      setSaveFailed(false)
      return
    }
    setBusy(true)
    setFieldError(false)
    setErrorKey(null)
    setServerNote(null)
    setStaleView(false)
    setSaveFailed(false)
    setBanner(null)
    try {
      const res = await authedFetch('/api/super-admin/courts', {
        method: form.id ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(form.id ? { id: form.id } : {}),
          sportId: sportSlug,
          name: form.name.trim(),
          basePricePaise: form.price.trim() === '' ? null : Math.round(Number(form.price) * 100),
          advancePercent: form.advance.trim() === '' ? null : Number(form.advance),
          slotLengthMinutes: form.slot.trim() === '' ? null : Number(form.slot),
          peakPricePaise: form.peak.trim() === '' ? null : Math.round(Number(form.peak) * 100),
        }),
        session: true,
      })
      if (!res.ok) {
        if (res.status >= 500) setSaveFailed(true)
        else {
          const data = await res.json().catch(() => null)
          if (data && data.code === 'stale') {
            setStaleView(true)
            return
          }
          setFieldError(true)
          setServerNote(`save ${res.status}${data && data.code ? ` ${data.code}` : ''}`)
        }
        return
      }
      setForm(null)
      toast.show({ title: copy.savedTitle, body: '', tone: 'success' })
      router.refresh()
      try {
        window.dispatchEvent(new CustomEvent('saif-catalog-changed'))
      } catch {
        // Non-browser render: nothing listening.
      }
    } finally {
      setBusy(false)
    }
  }

  const onRemove = async (id: string) => {
    if (busy) return
    setBusy(true)
    setBanner(null)
    try {
      const res = await authedFetch('/api/super-admin/courts', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
        session: true,
      })
      if (!res.ok) {
        const data = await res.json().catch(() => null)
        if (data?.code === 'stale') setBanner(copy.staleLabel)
        else if (data?.code === 'has-bookings') setBanner(copy.hasBookingsLabel)
        else setBanner(copy.invalidLabel)
        setConfirmId(null)
        return
      }
      setConfirmId(null)
      toast.show({ title: copy.removedTitle, body: '', tone: 'success' })
      router.refresh()
      try {
        window.dispatchEvent(new CustomEvent('saif-catalog-changed'))
      } catch {
        // Non-browser render: nothing listening.
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="rounded-[24px] bg-white/[0.03] p-5 ring-1 ring-white/10 md:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[13px] font-extrabold uppercase tracking-[0.14em] text-white/55">
          {copy.courtsLabel} · {courts.length}
        </h2>
        <button
          type="button"
          onClick={openAdd}
          suppressHydrationWarning
          className="flex min-h-[44px] items-center gap-1.5 rounded-full bg-gradient-to-b from-red to-[#a31212] px-5 text-[13px] font-bold text-white shadow-[0_8px_24px_rgba(220,38,38,0.45)] transition-all hover:scale-[1.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white active:scale-[0.99]"
        >
          <Plus aria-hidden className="h-4 w-4" />
          {copy.newLabel}
        </button>
      </div>

      <div className="mb-4 flex items-start gap-3 rounded-2xl bg-sky-400/[0.07] p-4 ring-1 ring-sky-300/30">
        <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sky-400/15 text-base font-black italic text-sky-200 ring-1 ring-sky-400/40">
          i
        </span>
        <p className="min-w-0 flex-1 self-center text-[13px] font-semibold leading-relaxed text-sky-100/90">{copy.slotTipBody}</p>
      </div>

      {banner && (
        <p role="alert" className="mb-3 rounded-2xl bg-red/10 px-4 py-3 text-sm font-bold text-red-200 ring-1 ring-red/40">
          {banner}
        </p>
      )}

      <div className="grid items-stretch gap-3 sm:grid-cols-2">
        {courts.map((court) => {
          const confirming = confirmId === court.id
          const v = view(court)
          const inherited = v.inheritsPrice || v.inheritsAdvance || v.inheritsSlot
          const peak = resolvePeakPrice({
            court,
            sport: { peakStart: sportPeakStart, peakEnd: sportPeakEnd, peakPricePaise: sportPeakPrice },
          })
          const peakInherited = court.peakPricePaise === null || court.peakPricePaise === undefined
          return (
            <article
              key={court.id}
              className="group relative flex h-full flex-col overflow-hidden rounded-[20px] bg-gradient-to-br from-white/[0.09] via-white/[0.04] to-red/[0.08] p-4 ring-1 ring-white/10 transition-all hover:ring-red/40"
            >
              <span
                aria-hidden
                className="pointer-events-none absolute -right-8 -top-10 h-24 w-24 rounded-full bg-[radial-gradient(closest-side,rgba(220,38,38,0.28),transparent)] blur-xl"
              />
              <div className="relative flex items-start justify-between gap-2">
                <h3 className="min-w-0 truncate text-[15px] font-extrabold text-white">{court.name}</h3>
                <span className="shrink-0 rounded-full bg-red/15 px-2.5 py-0.5 text-[11px] font-extrabold text-red-200 ring-1 ring-red/40">
                  {v.advance}%
                </span>
              </div>
              <p className="relative mt-1.5 text-3xl font-black tracking-tight text-white">{inr(v.price)}</p>
              <p className="relative mt-0.5 text-xs font-semibold text-white/45">
                {copy.slotLabel} {v.slotLength} min · {copy.advanceLabel} {v.advance}%
                {inherited && <span> · {copy.defaultLabel}</span>}
              </p>
              {peak.pricePaise !== null && (
                <p className="relative mt-1 inline-flex w-fit items-center rounded-full bg-amber-400/10 px-2 py-0.5 text-[11px] font-extrabold text-amber-200 ring-1 ring-amber-300/30">
                  {copy.peakLabel} {inr(peak.pricePaise)}
                  {peakInherited && <span> · {copy.defaultLabel}</span>}
                </p>
              )}
              <p className="relative mt-1 text-[11px] font-semibold text-white/50">
                {copy.advanceMoneyLabel}: ₹
                {Math.round((v.price * v.advance) / 100 / 100).toLocaleString('en-IN')}
              </p>
              {confirming ? (
                <div className="mt-auto pt-3">
                  <p className="text-[13px] font-extrabold text-red-100">{copy.confirmTitle}</p>
                  <p className="mt-0.5 text-xs font-semibold text-red-200/80">{copy.confirmBody}</p>
                  <div className="mt-2 flex gap-2">
                    <button
                      type="button"
                      onClick={() => onRemove(court.id)}
                      disabled={busy}
                      suppressHydrationWarning
                      className="flex min-h-[44px] flex-1 items-center justify-center rounded-full bg-red px-4 text-[13px] font-bold text-white transition-all hover:scale-[1.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white active:scale-[0.99] disabled:opacity-60"
                    >
                      {copy.confirmLabel}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmId(null)}
                      suppressHydrationWarning
                      className={`${iconBtn} text-white/70 ring-white/15 hover:bg-white/[0.05] hover:text-white`}
                    >
                      <X aria-hidden className="h-4 w-4" />
                      {copy.cancelLabel}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mt-auto flex gap-2 pt-3">
                  <Link
                    suppressHydrationWarning
                    href={`/super-admin/sports/${encodeURIComponent(sportSlug)}/${encodeURIComponent(court.id)}`}
                    aria-label={`${copy.openLabel} ${court.name}`}
                    className={`${iconBtn} flex-1 justify-center text-white ring-white/15 hover:bg-white/[0.05] hover:text-white`}
                  >
                    {copy.openLabel}
                  </Link>
                  <button
                    type="button"
                    onClick={() => openEdit(court)}
                    suppressHydrationWarning
                    aria-label={`${copy.editLabel} ${court.name}`}
                    className={`${iconBtn} flex-1 justify-center text-white/70 ring-white/15 hover:bg-white/[0.05] hover:text-white`}
                  >
                    {copy.editLabel}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setBanner(null)
                      setConfirmId(court.id)
                    }}
                    suppressHydrationWarning
                    aria-label={`${copy.removeLabel} ${court.name}`}
                    className={`${iconBtn} justify-center px-3 text-red-200/80 ring-red/30 hover:bg-red-500/10 hover:text-red-200`}
                  >
                    <Trash2 aria-hidden className="h-4 w-4" />
                  </button>
                </div>
              )}
            </article>
          )
        })}
        <button
          type="button"
          onClick={openAdd}
          suppressHydrationWarning
          className="flex h-full min-h-[150px] w-full flex-col items-center justify-center gap-1.5 rounded-[20px] border-2 border-dashed border-white/15 bg-white/[0.02] p-5 text-center transition-all hover:border-red/60 hover:bg-red/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-[0.99]"
        >
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-red/15 ring-1 ring-red/40">
            <Plus aria-hidden className="h-5 w-5 text-red-200" />
          </span>
          <span className="text-[14px] font-extrabold text-white">{copy.newLabel}</span>
          <span className="text-[12px] font-semibold text-white/55">{copy.newBody}</span>
        </button>
      </div>

      {form && (
        <div className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label={form.id ? copy.editLabel : copy.newLabel}>
          <span aria-hidden className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => !busy && setForm(null)} />
          <form
            onSubmit={onSave}
            noValidate
            className="safe-bottom relative max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-[24px] bg-[#0a1735] p-5 ring-1 ring-white/15 sm:rounded-[24px] md:p-7"
          >
            <span
              aria-hidden
              className="pointer-events-none absolute inset-x-8 top-0 h-[2px] rounded-full bg-gradient-to-r from-transparent via-red/70 to-transparent"
            />
            <h2 className="text-xl font-extrabold tracking-tight text-white">
              {form.id ? `${copy.editLabel} · ${form.name || '…'}` : copy.newLabel}
            </h2>
            <div className="mt-5 space-y-4">
              <div>
                <label className={label} htmlFor="court-name">
                  {copy.nameLabel}
                </label>
                <input
                  id="court-name"
                  type="text"
                  value={form.name}
                  maxLength={100}
                  autoComplete="off"
                  onChange={(e) => set('name', e.target.value)}
                  placeholder={copy.namePlaceholder}
                  aria-invalid={invalidFor('name')}
                  aria-describedby="court-name-hint"
                  suppressHydrationWarning
                  className={field}
                />
              </div>
              <p id="court-name-hint" className="text-xs font-semibold leading-relaxed text-white/40">
                {copy.nameHint}
              </p>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className={label} htmlFor="court-price">
                    {copy.priceLabel}
                  </label>
                  <input
                    id="court-price"
                    type="number"
                    inputMode="decimal"
                    min={0}
                    value={form.price}
                    onChange={(e) => set('price', e.target.value)}
                    aria-invalid={invalidFor('price')}
                    placeholder={String(sportBasePaise / 100)}
                    aria-describedby="court-price-hint"
                    suppressHydrationWarning
                    className={field}
                  />
                  <p id="court-price-hint" className="mt-1.5 text-xs font-semibold leading-relaxed text-white/40">
                    {copy.priceHint}
                  </p>
                </div>
                <div>
                  <label className={label} htmlFor="court-advance">
                    {copy.advanceInputLabel}
                  </label>
                  <input
                    id="court-advance"
                    type="number"
                    inputMode="decimal"
                    min={0}
                    max={100}
                    value={form.advance}
                    onChange={(e) => set('advance', e.target.value)}
                    aria-invalid={invalidFor('advance')}
                    placeholder={String(sportAdvance ?? settingsDefaultAdvance)}
                    aria-describedby="court-advance-hint"
                    suppressHydrationWarning
                    className={field}
                  />
                  <p id="court-advance-hint" className="mt-1.5 text-xs font-semibold leading-relaxed text-white/40">
                    {copy.advanceHint}
                  </p>
                </div>
              </div>
              <div>
                <label className={label} htmlFor="court-slot">
                  {copy.slotInputLabel}
                </label>
                <input
                  id="court-slot"
                  type="number"
                  inputMode="numeric"
                  min={15}
                  max={240}
                  value={form.slot}
                  onChange={(e) => set('slot', e.target.value)}
                  placeholder="—"
                  aria-invalid={invalidFor('slot')}
                  aria-describedby="court-slot-hint"
                  suppressHydrationWarning
                  className={field}
                />
                <p id="court-slot-hint" className="mt-1.5 text-xs font-semibold leading-relaxed text-white/40">
                  {copy.slotHint}
                </p>
              </div>
              <div>
                <label className={label} htmlFor="court-peak">
                  {copy.peakLabel}
                </label>
                <div className="relative">
                  <span aria-hidden className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[15px] font-bold text-white/40">
                    ₹
                  </span>
                  <input
                    id="court-peak"
                    type="number"
                    inputMode="decimal"
                    min={0}
                    value={form.peak}
                    onChange={(e) => set('peak', e.target.value)}
                    aria-invalid={invalidFor('peak')}
                    placeholder="—"
                    aria-describedby="court-peak-hint"
                    suppressHydrationWarning
                    className={`${field} pl-8`}
                  />
                </div>
                <p id="court-peak-hint" className="mt-1.5 text-xs font-semibold leading-relaxed text-white/40">
                  {copy.peakHint}
                </p>
              </div>
            </div>
            {(fieldError || saveFailed || staleView) && (
              <p role="alert" className="mt-4 rounded-2xl bg-red/10 px-4 py-3 text-sm font-bold text-red-200 ring-1 ring-red/40">
                {staleView
                  ? copy.staleLabel
                  : saveFailed
                    ? copy.saveFailedLabel
                    : `${copy.requiredLabel}: ${errorKey ? (errText[errorKey] ?? copy.invalidLabel) : copy.invalidLabel}${serverNote ? ` (${serverNote})` : ''}`}
              </p>
            )}
            <div className="mt-5 flex gap-3">
              <button
                type="button"
                onClick={() => setForm(null)}
                disabled={busy}
                suppressHydrationWarning
                className="flex min-h-[52px] flex-1 items-center justify-center rounded-full px-6 text-[15px] font-bold text-white/70 ring-1 ring-white/15 transition-all hover:bg-white/[0.05] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-[0.99] disabled:opacity-60"
              >
                {copy.cancelLabel}
              </button>
              <button
                type="submit"
                disabled={busy}
                suppressHydrationWarning
                className="flex min-h-[52px] flex-[2] items-center justify-center rounded-full bg-gradient-to-b from-red to-[#a31212] px-8 text-[15px] font-bold text-white shadow-[0_10px_36px_rgba(220,38,38,0.55)] transition-all hover:scale-[1.01] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white active:scale-[0.99] disabled:cursor-wait disabled:opacity-70 disabled:hover:scale-100"
              >
                {busy ? copy.savingLabel : copy.saveLabel}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  )
}
