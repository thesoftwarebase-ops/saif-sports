'use client'

/*
 * Dedicated sport page — control room.
 *
 *   ┌──────────────────────────────────────────────┐
 *   │  cinematic cover + floating identity panel    │
 *   │  name · description · price                   │
 *   ├──────────────────────────────────────────────┤
 *   │  landscape details (identity/pricing/timing)  │
 *   ├──────────────────────────────────────────────┤
 *   │  courts (cards + add card)                    │
 *   └──────────────────────────────────────────────┘
 *
 * Sport price is the headline reference; courts carry the booking price.
 * Timing is the only hard limit. All copy arrives via props.
 */

import { useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Clock, Percent, SquareStack, Trash2, X } from 'lucide-react'
import { Reveal } from '@/components/ui/reveal'
import { toast } from '@/components/ui/toaster'
import { authedFetch } from '@/components/lib/authed-fetch'
import { AssetImage } from '@/components/ui/asset-image'
import { SportFormFields } from '@/components/super-admin/sport-form-fields'
import type { SportFormState, SportFormLabels } from '@/components/super-admin/sport-form-fields'

export interface DetailSport {
  slug: string
  name: string
  description: string
  image: string | null
  operatingHours: { open: string; close: string }
  slotLengthMinutes: number
  advancePercent: number | null
  basePricePaise: number
  peakStart: string | null
  peakEnd: string | null
  peakPricePaise: number | null
}

export interface SportDetailCopy extends SportFormLabels {
  backLabel: string
  missingLabel: string
  dangerLabel: string
  hoursLabel: string
  slotLabel: string
  advanceLabel: string
  defaultLabel: string
  courtsLabel: string
  detailsLabel: string
  saveLabel: string
  savingLabel: string
  savedTitle: string
  savedBody: string
  removedTitle: string
  removedBody: string
  requiredLabel: string
  invalidLabel: string
  hasBookingsLabel: string
  confirmTitle: string
  confirmBody: string
  confirmLabel: string
  cancelLabel: string
  removeLabel: string
  peakBadgeLabel: string
  infoTitle: string
  infoHours: string
  infoSlot: string
  infoAdvance: string
  infoPrice: string
  infoPeak: string
  infoCourts: string
}

export function SportDetail({
  sport,
  courtsCount,
  copy,
  children,
}: {
  sport: DetailSport
  courtsCount: number
  copy: SportDetailCopy
  children?: ReactNode
}) {
  const router = useRouter()
  const [form, setFormState] = useState<SportFormState>({
    slug: sport.slug,
    name: sport.name,
    description: sport.description,
    image: sport.image ?? '',
    open: sport.operatingHours.open,
    close: sport.operatingHours.close,
    slot: String(sport.slotLengthMinutes),
    advance: sport.advancePercent === null || sport.advancePercent === undefined ? '' : String(sport.advancePercent),
    price: String(sport.basePricePaise / 100),
    peakStart: sport.peakStart ?? '',
    peakEnd: sport.peakEnd ?? '',
    peakPrice: sport.peakPricePaise === null || sport.peakPricePaise === undefined ? '' : String(sport.peakPricePaise / 100),
  })
  const [confirming, setConfirming] = useState(false)
  const [banner, setBanner] = useState<string | null>(null)
  const [fieldError, setFieldError] = useState(false)
  const [errorKey, setErrorKey] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)

  const inr = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN')}`
  const initial = (sport.name.trim().charAt(0) || 'S').toUpperCase()
  const basePaise = Math.round(Number(form.price) * 100)

  const set = (key: keyof SportFormState, value: string) => {
    setFormState((f) => ({ ...f, [key]: value }))
  }

  const shrinkImage = async (file: File): Promise<{ blob: Blob; name: string }> => {
    if (file.size <= 1_500_000) return { blob: file, name: file.name }
    try {
      const bitmap = await createImageBitmap(file)
      const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height))
      const w = Math.max(1, Math.round(bitmap.width * scale))
      const h = Math.max(1, Math.round(bitmap.height * scale))
      const canvas = document.createElement('canvas')
      canvas.width = w
      canvas.height = h
      const ctx = canvas.getContext('2d')
      if (!ctx) return { blob: file, name: file.name }
      ctx.drawImage(bitmap, 0, 0, w, h)
      bitmap.close()
      const out = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82))
      if (!out) return { blob: file, name: file.name }
      return { blob: out, name: file.name.replace(/\.[a-z0-9]+$/i, '') + '.jpg' }
    } catch {
      return { blob: file, name: file.name }
    }
  }

  const onPickCover = async (file: File | undefined) => {
    if (!file || busy || uploading) return
    setUploading(true)
    setUploadError(null)
    try {
      const shrunk = await shrinkImage(file)
      const fd = new FormData()
      fd.append('file', shrunk.blob, shrunk.name)
      fd.append('kind', 'sport-cover')
      const res = await authedFetch('/api/super-admin/uploads', { method: 'POST', body: fd, session: true })
      if (!res.ok) {
        const data = await res.json().catch(() => null)
        setUploadError(
          res.status === 401
            ? copy.uploadSessionLabel
            : data?.code === 'too-large'
              ? copy.uploadTooLargeLabel
              : data?.code === 'store-failed'
                ? copy.uploadFailedLabel
                : copy.uploadInvalidLabel,
        )
        return
      }
      const data = await res.json().catch(() => null)
      if (typeof data?.url === 'string' && data.url) set('image', data.url)
      else setUploadError(copy.uploadFailedLabel)
    } catch {
      setUploadError(copy.uploadFailedLabel)
    } finally {
      setUploading(false)
    }
  }

  const validate = (f: SportFormState): string | null => {
    if (!f.name.trim()) return 'name'
    if (!f.open || !f.close || f.open === f.close) return 'hours'
    const img = f.image.trim()
    if (img !== '') {
      if (img.length > 500) return 'image'
      if (!(img.startsWith('/') || img.startsWith('http://') || img.startsWith('https://'))) return 'image'
    }
    const price = Number(f.price)
    if (!Number.isFinite(price) || price < 0) return 'price'
    if ((f.peakStart === '') !== (f.peakEnd === '')) return 'peak'
    if (f.peakStart !== '' && (f.peakStart >= f.peakEnd || f.peakStart < f.open || f.peakEnd > f.close)) return 'peak'
    if (f.peakPrice.trim() !== '') {
      const peak = Number(f.peakPrice)
      if (!Number.isFinite(peak) || peak < 0) return 'price'
    }
    const slot = Number(f.slot)
    if (!Number.isInteger(slot) || slot < 15 || slot > 240) return 'slot'
    if (f.advance.trim() !== '') {
      const adv = Number(f.advance)
      if (!Number.isFinite(adv) || adv < 0 || adv > 100) return 'advance'
    }
    return null
  }
  const errText: Record<string, string> = {
    name: copy.errNameLabel,
    hours: copy.errHoursLabel,
    image: copy.errImageLabel,
    price: copy.errPriceLabel,
    peak: copy.errPeakLabel,
    slot: copy.errSlotLabel,
    advance: copy.errAdvanceLabel,
  }

  const to12h = (hhmm: string) => {
    const [h = NaN, m = NaN] = hhmm.split(':').map(Number)
    if (!Number.isFinite(h) || !Number.isFinite(m)) return hhmm
    const suffix = h >= 12 ? 'PM' : 'AM'
    const h12 = h % 12 === 0 ? 12 : h % 12
    return `${h12}:${String(m).padStart(2, '0')} ${suffix}`
  }

  const onSave = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    const problem = validate(form)
    if (problem) {
      setFieldError(true)
      setErrorKey(problem)
      return
    }
    setBusy(true)
    setFieldError(false)
    setErrorKey(null)
    setBanner(null)
    try {
      const res = await authedFetch('/api/super-admin/sports', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slug: sport.slug,
          name: form.name.trim(),
          description: form.description.trim(),
          image: form.image.trim() === '' ? null : form.image.trim(),
          open: form.open,
          close: form.close,
          slotLengthMinutes: Number(form.slot),
          advancePercent: form.advance.trim() === '' ? null : Number(form.advance),
          basePricePaise: Math.round(Number(form.price) * 100),
          peakStart: form.peakStart === '' ? null : form.peakStart,
          peakEnd: form.peakEnd === '' ? null : form.peakEnd,
          peakPricePaise: form.peakPrice.trim() === '' ? null : Math.round(Number(form.peakPrice) * 100),
        }),
        session: true,
      })
      if (!res.ok) {
        const data = await res.json().catch(() => null)
        if (data?.code === 'has-bookings') setBanner(copy.hasBookingsLabel)
        else setFieldError(true)
        return
      }
      toast.show({ title: copy.savedTitle, body: copy.savedBody, tone: 'success' })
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

  const onRemove = async () => {
    if (busy) return
    setBusy(true)
    setBanner(null)
    try {
      const res = await authedFetch('/api/super-admin/sports', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug: sport.slug }),
        session: true,
      })
      if (!res.ok) {
        const data = await res.json().catch(() => null)
        if (data?.code === 'has-bookings') setBanner(copy.hasBookingsLabel)
        else setBanner(copy.invalidLabel)
        setConfirming(false)
        return
      }
      toast.show({ title: copy.removedTitle, body: copy.removedBody, tone: 'success' })
      router.push('/super-admin/sports')
      router.refresh()
    } finally {
      setBusy(false)
    }
  }

  const stats = [
    { icon: Clock, label: copy.hoursLabel, value: `${to12h(form.open)} – ${to12h(form.close)}` },
    { icon: Clock, label: copy.slotLabel, value: `${form.slot || '–'} min` },
    {
      icon: Percent,
      label: copy.advanceLabel,
      value: `${form.advance.trim() === '' ? copy.defaultLabel : `${form.advance.trim()}%`} · ₹${Math.round((Number(form.price) || 0) * (Number(form.advance) || 0) / 100).toLocaleString('en-IN')}`,
    },
  ]

  return (
    <Reveal>
      {/* ── Cinematic cover ─────────────────────────────── */}
      <div className="relative -mx-4 -mt-2 overflow-hidden rounded-b-[32px] ring-1 ring-white/10 sm:mx-0 sm:mt-0 sm:rounded-[32px]">
        <div className="absolute inset-0">
          {form.image.trim() !== '' ? (
            <AssetImage
              src={form.image.trim()}
              alt=""
              widths={[640, 1200]}
              sizes="100vw"
              baseWidth={1200}
              quality={75}
              className="h-full w-full object-cover"
            />
          ) : (
            <div
              aria-hidden
              className="flex h-full w-full items-center justify-center bg-gradient-to-br from-red/60 via-[#0a1735] to-[#040b1e]"
            >
              <span className="text-[10rem] font-black tracking-tight text-white/10">{initial}</span>
            </div>
          )}
          <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-[#060f28] via-[#060f28]/55 to-[#060f28]/10" />
        </div>

        <div className="relative flex min-h-[340px] flex-col justify-between p-5 sm:min-h-[380px] sm:p-7">
          <div className="flex items-center justify-between gap-3">
            <Link
              href="/super-admin/sports"
              suppressHydrationWarning
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-black/40 px-4 text-[13px] font-bold text-white/85 ring-1 ring-white/20 backdrop-blur-md transition-all hover:bg-black/60 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-[0.99]"
            >
              <ArrowLeft aria-hidden className="h-4 w-4" />
              {copy.backLabel}
            </Link>
            <span className="rounded-full bg-black/40 px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-[0.2em] text-white/70 ring-1 ring-white/20 backdrop-blur-md">
              {sport.slug}
            </span>
          </div>

          <div className="mt-10">
            <h1 className="max-w-2xl text-4xl font-black leading-[1.02] tracking-tight text-white drop-shadow-[0_4px_24px_rgba(0,0,0,0.9)] sm:text-5xl">
              {form.name.trim() || sport.name}
            </h1>
            <p className="mt-2 max-w-xl text-sm font-semibold text-white/65">{form.description.trim()}</p>

            <div className="mt-5 flex flex-wrap items-end gap-x-4 gap-y-2">
              <span className="text-4xl font-black tracking-tight text-white sm:text-5xl">
                {inr(Number.isFinite(basePaise) ? basePaise : 0)}
              </span>
              <span className="pb-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-white/45">
                {copy.priceLabel}
              </span>
              {form.peakStart !== '' && form.peakEnd !== '' && form.peakPrice.trim() !== '' && (
                <span className="mb-1 rounded-full bg-black/45 px-3 py-1 text-[11px] font-extrabold uppercase tracking-[0.14em] text-amber-200 ring-1 ring-amber-300/40 backdrop-blur-md">
                  {copy.peakBadgeLabel} {to12h(form.peakStart)}–{to12h(form.peakEnd)} · ₹{form.peakPrice}
                </span>
              )}
            </div>

            <div className="mt-5 flex flex-wrap gap-2">
              {stats.map(({ icon: Icon, label, value }) => (
                <span
                  key={label}
                  className="inline-flex items-center gap-2 rounded-full bg-black/35 px-3.5 py-1.5 text-[12px] font-bold text-white/80 ring-1 ring-white/15 backdrop-blur-md"
                >
                  <Icon aria-hidden className="h-3.5 w-3.5 text-red-300" />
                  <span className="text-white/45">{label}</span>
                  <span className="text-white">{value}</span>
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {banner && (
        <p role="alert" className="mt-4 rounded-2xl bg-red/10 px-4 py-3 text-sm font-bold text-red-200 ring-1 ring-red/40">
          {banner}
        </p>
      )}

      {/* ── Details (landscape) ─────────────────────────── */}
      <form
        onSubmit={onSave}
        noValidate
        className="mt-5 rounded-[24px] bg-white/[0.03] p-5 ring-1 ring-white/10 md:p-6"
      >
        <div className="mb-5 flex items-center gap-2">
          <span aria-hidden className="flex h-8 w-8 items-center justify-center rounded-xl bg-red/15 ring-1 ring-red/30">
            <SquareStack aria-hidden className="h-4 w-4 text-red-200" />
          </span>
          <h2 className="text-[13px] font-extrabold uppercase tracking-[0.14em] text-white/60">
            {copy.detailsLabel}
          </h2>
        </div>

        <SportFormFields
          form={form}
          set={set}
          fieldError={fieldError}
          errorKey={errorKey}
          uploading={uploading}
          uploadError={uploadError}
          busy={busy}
          onPickCover={onPickCover}
          copy={copy}
        />
        {fieldError && (
          <p role="alert" className="mt-4 rounded-2xl bg-red/10 px-4 py-3 text-sm font-bold text-red-200 ring-1 ring-red/40">
            {copy.requiredLabel}: {errorKey ? (errText[errorKey] ?? copy.invalidLabel) : copy.invalidLabel}
          </p>
        )}

        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
          <button
            type="submit"
            disabled={busy || uploading}
            suppressHydrationWarning
            className="flex min-h-[52px] flex-1 items-center justify-center rounded-full bg-gradient-to-b from-red to-[#a31212] px-8 text-[15px] font-bold text-white shadow-[0_10px_36px_rgba(220,38,38,0.55)] transition-all hover:scale-[1.01] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white active:scale-[0.99] disabled:cursor-wait disabled:opacity-70 disabled:hover:scale-100"
          >
            {busy ? copy.savingLabel : copy.saveLabel}
          </button>
        </div>

        <div className="mt-6 border-t border-white/10 pt-4">
          <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-red-200/60">{copy.dangerLabel}</p>
          {confirming ? (
            <div className="mt-2">
              <p className="text-[13px] font-semibold text-red-200/80">
                {copy.confirmTitle} {copy.confirmBody}
              </p>
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  onClick={onRemove}
                  disabled={busy}
                  suppressHydrationWarning
                  className="flex min-h-[44px] flex-1 items-center justify-center rounded-full bg-red px-4 text-[13px] font-bold text-white transition-all hover:scale-[1.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white active:scale-[0.99] disabled:opacity-60"
                >
                  {copy.confirmLabel}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirming(false)}
                  suppressHydrationWarning
                  className="flex min-h-[44px] items-center gap-1.5 rounded-full px-4 text-[13px] font-bold text-white/70 ring-1 ring-white/15 transition-all hover:bg-white/[0.05] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-[0.99]"
                >
                  <X aria-hidden className="h-4 w-4" />
                  {copy.cancelLabel}
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setBanner(null)
                setConfirming(true)
              }}
              suppressHydrationWarning
              aria-label={`${copy.removeLabel} ${sport.name}`}
              className="mt-2 flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-full text-[13px] font-bold text-red-200/70 transition-all hover:bg-red-500/10 hover:text-red-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-[0.99]"
            >
              <Trash2 aria-hidden className="h-4 w-4" />
              {copy.removeLabel}
            </button>
          )}
        </div>
      </form>

      {/* ── Courts ──────────────────────────────────────── */}
      <div className="mt-5">{children}</div>

      {/* ── How it works ────────────────────────────────── */}
      <section className="mt-5 rounded-[24px] bg-amber-50/[0.04] p-5 ring-1 ring-amber-200/20 md:p-6">
        <h2 className="text-[13px] font-extrabold uppercase tracking-[0.14em] text-amber-200/90">{copy.infoTitle}</h2>
        <div className="mt-3 space-y-2.5 text-[13px] font-semibold leading-relaxed text-white/70">
          <p>
            {copy.hoursLabel}: <strong className="text-white">{to12h(form.open)} – {to12h(form.close)}</strong>.{' '}
            {copy.infoHours}
          </p>
          <p>
            {copy.slotLabel}: <strong className="text-white">{form.slot || '–'} min</strong>. {copy.infoSlot}
          </p>
          <p>
            {copy.advanceLabel}:{' '}
            <strong className="text-white">
              {form.advance.trim() === '' ? copy.defaultLabel : `${form.advance.trim()}%`} (₹
              {Math.round((Number(form.price) || 0) * (Number(form.advance) || 0) / 100).toLocaleString('en-IN')})
            </strong>
            . {copy.infoAdvance}
          </p>
          <p>
            {copy.priceLabel}: <strong className="text-white">₹{(Number(form.price) || 0).toLocaleString('en-IN')}</strong>.{' '}
            {copy.infoPrice}
          </p>
          <p>
            {copy.peakBadgeLabel}:{' '}
            <strong className="text-white">
              {form.peakStart !== '' && form.peakEnd !== '' && form.peakPrice.trim() !== ''
                ? `${to12h(form.peakStart)}–${to12h(form.peakEnd)} · ₹${form.peakPrice}`
                : '—'}
            </strong>
            . {copy.infoPeak}
          </p>
          <p>
            {copy.courtsLabel} (<strong className="text-white">{courtsCount}</strong>): {copy.infoCourts}
          </p>
        </div>
      </section>
    </Reveal>
  )
}
