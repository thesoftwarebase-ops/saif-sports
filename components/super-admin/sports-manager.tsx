'use client'

/*
 * Staff sports list: futuristic cover cards (name + key details + image),
 * each linking to its dedicated sport page for editing. The dashed + card
 * opens the add modal. Courts counts ride along from the server.
 * Every word arrives via props — nothing hardcoded.
 */

import { useState } from 'react'
import type { FormEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowUpRight, Plus } from 'lucide-react'
import { Reveal } from '@/components/ui/reveal'
import { toast } from '@/components/ui/toaster'
import { authedFetch } from '@/components/lib/authed-fetch'
import { AssetImage } from '@/components/ui/asset-image'
import { resolveCourtView } from '@/lib/pricing.js'
import { SportFormFields } from '@/components/super-admin/sport-form-fields'
import type { SportFormState } from '@/components/super-admin/sport-form-fields'

export interface ManagerSport {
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

export interface ManagerCourt {
  id: string
  sportId: string
  name: string
  basePricePaise: number | null
  advancePercent: number | null
  slotLengthMinutes: number | null
}

export interface SportsManagerCopy {
  heading: string
  body: string
  drawerLabel: string
  emptyLabel: string
  courtsLabel: string
  hoursLabel: string
  slotLabel: string
  advanceLabel: string
  defaultLabel: string
  basePriceLabel: string
  priceLabel: string
  priceHint: string
  hoursHint: string
  slotHint: string
  advanceHint: string
  sectionIdentityLabel: string
  sectionPricingLabel: string
  sectionTimingLabel: string
  sectionRulesLabel: string
  peakStartLabel: string
  peakEndLabel: string
  peakPriceLabel: string
  peakHint: string
  peakInsideHint: string
  peakBadgeLabel: string
  advanceMoneyLabel: string
  advanceMoneyHint: string
  currentLabel: string
  nameHint: string
  descHint: string
  coverHint: string
  errNameLabel: string
  errHoursLabel: string
  errPriceLabel: string
  errPeakLabel: string
  errSlotLabel: string
  errAdvanceLabel: string
  errImageLabel: string
  addLabel: string
  cancelLabel: string
  nameLabel: string
  namePlaceholder: string
  descLabel: string
  descPlaceholder: string
  imageLabel: string
  imagePlaceholder: string
  uploadLabel: string
  uploadButtonLabel: string
  uploadingLabel: string
  uploadedLabel: string
  uploadInvalidLabel: string
  uploadTooLargeLabel: string
  uploadFailedLabel: string
  uploadSessionLabel: string
  newLabel: string
  newBody: string
  openLabel: string
  closeLabel: string
  slotInputLabel: string
  advanceInputLabel: string
  saveLabel: string
  savingLabel: string
  savedTitle: string
  savedBody: string
  requiredLabel: string
  invalidLabel: string
}

const blankForm: SportFormState = {
  slug: null,
  name: '',
  description: '',
  image: '',
  open: '06:00',
  close: '23:00',
  slot: '30',
  advance: '',
  price: '',
  peakStart: '',
  peakEnd: '',
  peakPrice: '',
}

export function SportsManager({
  sports,
  courtsBySport,
  settingsDefaultAdvance,
  settingsDefaultSlot,
  copy,
}: {
  sports: ManagerSport[]
  courtsBySport: Record<string, ManagerCourt[]>
  settingsDefaultAdvance: number
  settingsDefaultSlot: number
  copy: SportsManagerCopy
}) {
  const router = useRouter()
  const [form, setForm] = useState<SportFormState | null>(null)
  const [fieldError, setFieldError] = useState(false)
  const [errorKey, setErrorKey] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)

  const inr = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN')}`

  const set = (key: keyof SportFormState, value: string) => {
    setForm((f) => (f ? { ...f, [key]: value } : f))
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
    if (!form || busy) return
    const problem = validate(form)
    if (problem) {
      setFieldError(true)
      setErrorKey(problem)
      return
    }
    setBusy(true)
    setFieldError(false)
    setErrorKey(null)
    try {
      const res = await authedFetch('/api/super-admin/sports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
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
        setFieldError(true)
        return
      }
      const data = await res.json().catch(() => null)
      setForm(null)
      toast.show({ title: copy.savedTitle, body: copy.savedBody, tone: 'success' })
      if (typeof data?.slug === 'string' && data.slug) router.push(`/super-admin/sports/${data.slug}`)
      else router.refresh()
    } finally {
      setBusy(false)
    }
  }

  const openAdd = () => {
    setFieldError(false)
    setErrorKey(null)
    setUploadError(null)
    setForm({ ...blankForm })
  }

  return (
    <Reveal>
      <div className="mb-6">
        <p className="text-xs font-bold uppercase tracking-wide text-red-300">{copy.drawerLabel}</p>
        <h1 className="mt-1 text-2xl font-extrabold">{copy.heading}</h1>
        <p className="mt-1 text-sm text-white/60">{copy.body}</p>
      </div>

      {sports.length === 0 ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <p className="rounded-2xl bg-white/[0.03] px-4 py-6 text-center text-sm font-semibold text-white/60 ring-1 ring-white/10 sm:col-span-2">
            {copy.emptyLabel}
          </p>
          <PlusCard onClick={openAdd} copy={copy} />
        </div>
      ) : (
        <div className="grid items-stretch gap-4 sm:grid-cols-2">
          {sports.map((sport) => {
            const courts = courtsBySport[sport.slug] ?? []
            const inherited = sport.advancePercent === null || sport.advancePercent === undefined
            const initial = (sport.name.trim().charAt(0) || 'S').toUpperCase()
            return (
              <Link
                key={sport.slug}
                href={`/super-admin/sports/${sport.slug}`}
                suppressHydrationWarning
                data-keep-dark
                className="group relative flex h-full min-h-[380px] flex-col justify-end overflow-hidden rounded-[24px] ring-1 ring-white/10 transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_24px_80px_rgba(220,38,38,0.35)] hover:ring-red/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red"
              >
                {sport.image ? (
                  <AssetImage
                    src={sport.image}
                    alt=""
                    widths={[480, 800]}
                    sizes="(min-width: 640px) 50vw, 100vw"
                    baseWidth={640}
                    quality={78}
                    loading="lazy"
                    className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                ) : (
                  <span aria-hidden className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-red/50 via-card to-chrome">
                    <span className="text-8xl font-black tracking-tight text-white/20 transition-transform duration-500 group-hover:scale-110">
                      {initial}
                    </span>
                  </span>
                )}
                <span aria-hidden className="pointer-events-none absolute inset-0 bg-gradient-to-t from-chrome via-chrome/35 to-transparent" />
                <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/50 to-transparent" />
                <span className="absolute left-4 top-4 inline-flex items-center gap-1.5 rounded-full bg-black/45 px-3 py-1 text-[11px] font-extrabold uppercase tracking-[0.14em] text-white/85 ring-1 ring-white/20 backdrop-blur-md">
                  {copy.courtsLabel} · {courts.length}
                </span>
                <span className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-black/45 text-white/80 ring-1 ring-white/20 backdrop-blur-md transition-all duration-300 group-hover:bg-red group-hover:text-white group-hover:ring-red">
                  <ArrowUpRight aria-hidden className="h-5 w-5" />
                </span>
                <span className="relative block p-5">
                  <span className="flex items-end justify-between gap-3">
                    <span className="block text-2xl font-black tracking-tight text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.9)]">
                      {sport.name}
                    </span>
                    <span className="shrink-0 text-xl font-black tracking-tight text-white">
                      {inr(sport.basePricePaise)}
                    </span>
                  </span>
                  <span className="mt-1 block line-clamp-1 text-sm font-semibold text-white/70">
                    {sport.description}
                  </span>
                  <span className="mt-3 flex flex-wrap gap-1.5">
                    {[
                      `${copy.hoursLabel} ${to12h(sport.operatingHours.open)}–${to12h(sport.operatingHours.close)}`,
                      `${copy.slotLabel} ${sport.slotLengthMinutes} min`,
                      `${copy.advanceLabel} ${inherited ? copy.defaultLabel : `${sport.advancePercent}%`}`,
                      ...(sport.peakStart && sport.peakEnd && sport.peakPricePaise !== null
                        ? [`${copy.peakBadgeLabel} ${to12h(sport.peakStart)}–${to12h(sport.peakEnd)} · ${inr(sport.peakPricePaise)}`]
                        : []),
                    ].map((chip) => (
                      <span
                        key={chip}
                        className="rounded-full bg-black/45 px-2.5 py-1 text-[11px] font-bold text-white/85 ring-1 ring-white/20 backdrop-blur-md"
                      >
                        {chip}
                      </span>
                    ))}
                  </span>
                  {courts.length > 0 && (
                    <span className="mt-2 block truncate text-xs font-semibold text-white/55">
                      {courts
                        .slice(0, 3)
                        .map((c) => {
                          const v = resolveCourtView({
                            court: c,
                            sport,
                            settings: { defaultAdvancePercent: settingsDefaultAdvance, defaultSlotLengthMinutes: settingsDefaultSlot },
                          })
                          return `${c.name} · ${inr(v.price)}`
                        })
                        .join('   ')}
                    </span>
                  )}
                </span>
              </Link>
            )
          })}
          <PlusCard onClick={openAdd} copy={copy} />
        </div>
      )}

      {form && (
        <div className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label={copy.addLabel}>
          <span aria-hidden className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => !busy && setForm(null)} />
          <form
            onSubmit={onSave}
            noValidate
            className="safe-bottom relative max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-[24px] bg-card p-5 ring-1 ring-white/15 sm:rounded-[24px] md:p-7"
          >
            <span
              aria-hidden
              className="pointer-events-none absolute inset-x-8 top-0 h-[2px] rounded-full bg-gradient-to-r from-transparent via-red/70 to-transparent"
            />
            <h2 className="text-xl font-extrabold tracking-tight text-white">{copy.addLabel}</h2>
            <div className="mt-5">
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
            </div>
            {fieldError && (
              <p role="alert" className="mt-4 rounded-2xl bg-red/10 px-4 py-3 text-sm font-bold text-red-200 ring-1 ring-red/40">
                {copy.requiredLabel}: {errorKey ? (errText[errorKey] ?? copy.invalidLabel) : copy.invalidLabel}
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
    </Reveal>
  )
}

function PlusCard({ onClick, copy }: { onClick: () => void; copy: { newLabel: string; newBody: string } }) {
  return (
    <button
      type="button"
      onClick={onClick}
      suppressHydrationWarning
      className="flex h-full min-h-[380px] w-full flex-col items-center justify-center gap-2 rounded-[24px] border-2 border-dashed border-white/15 bg-white/[0.02] p-6 text-center transition-all duration-300 hover:-translate-y-1 hover:border-red/60 hover:bg-red/5 hover:shadow-[0_24px_80px_rgba(220,38,38,0.25)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-[0.99]"
    >
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-red/15 ring-1 ring-red/40">
        <Plus aria-hidden className="h-6 w-6 text-red-200" />
      </span>
      <span className="text-[15px] font-extrabold text-white">{copy.newLabel}</span>
      <span className="text-[13px] font-semibold text-white/55">{copy.newBody}</span>
    </button>
  )
}
