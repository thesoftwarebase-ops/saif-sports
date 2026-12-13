'use client'

import { AssetImage } from '@/components/ui/asset-image'

/*
 * Shared sport form fields — landscape layout.
 *
 *   ┌───────────────────────────────┬──────────────┐
 *   │ Identity: name, description    │ Cover upload │
 *   ├───────────────┬───────────────┬──────────────┤
 *   │ Pricing        │ Timing        │ Rules        │
 *   │ base price     │ open/close    │ slot, advance│
 *   └───────────────┴───────────────┴──────────────┘
 *
 * Timing is the hard limit for courts; price, slot length and advance
 * are reference/defaults that each court may override. One definition
 * shared by the add modal and the sport detail page.
 */

export interface SportFormState {
  slug: string | null
  name: string
  description: string
  image: string
  open: string
  close: string
  slot: string
  advance: string
  price: string
  peakStart: string
  peakEnd: string
  peakPrice: string
}

export interface SportFormLabels {
  nameLabel: string
  namePlaceholder: string
  descLabel: string
  descPlaceholder: string
  uploadLabel: string
  uploadButtonLabel: string
  uploadingLabel: string
  uploadedLabel: string
  uploadInvalidLabel: string
  uploadTooLargeLabel: string
  uploadFailedLabel: string
  uploadSessionLabel: string
  imageLabel: string
  imagePlaceholder: string
  openLabel: string
  closeLabel: string
  slotInputLabel: string
  advanceInputLabel: string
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
  advanceMoneyLabel: string
  advanceMoneyHint: string
  currentLabel: string
  nameHint: string
  descHint: string
  coverHint: string
  errNameLabel: string
  errHoursLabel: string
  errPriceLabel: string
  errImageLabel: string
  errPeakLabel: string
  errSlotLabel: string
  errAdvanceLabel: string
}

const field =
  'min-h-[52px] w-full rounded-2xl bg-white/[0.04] px-4 text-[15px] font-semibold text-white placeholder:font-normal placeholder:text-white/30 ring-1 ring-white/10 transition-all focus:bg-white/[0.06] focus:outline-none focus:ring-2 focus:ring-red aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-red'
const label = 'mb-1.5 block text-[13px] font-extrabold uppercase tracking-[0.14em] text-white/55'
const hint = 'mt-1.5 text-xs font-semibold leading-relaxed text-white/40'
const group = 'rounded-[20px] bg-white/[0.02] p-4 ring-1 ring-white/[0.07] sm:p-5'
const groupTitle = 'mb-4 text-[11px] font-extrabold uppercase tracking-[0.2em] text-red-300/80'

export function SportFormFields({
  form,
  set,
  fieldError,
  errorKey,
  uploading,
  uploadError,
  busy,
  onPickCover,
  copy,
}: {
  form: SportFormState
  set: (key: keyof SportFormState, value: string) => void
  fieldError: boolean
  errorKey: string | null
  uploading: boolean
  uploadError: string | null
  busy: boolean
  onPickCover: (file: File | undefined) => void
  copy: SportFormLabels
}) {
  const invalidFor = (key: string) => fieldError && (errorKey === null || errorKey === key)
  return (
    <div className="space-y-4">
      {/* ── Identity + cover ─────────────────────────── */}
      <div className="grid gap-4 lg:grid-cols-3">
        <section className={`${group} lg:col-span-2`}>
          <h3 className={groupTitle}>{copy.sectionIdentityLabel}</h3>
          <div className="space-y-4">
            <div>
              <label className={label} htmlFor="sport-name">
                {copy.nameLabel}
              </label>
              <input
                id="sport-name"
                type="text"
                value={form.name}
                maxLength={100}
                autoComplete="off"
                onChange={(e) => set('name', e.target.value)}
                placeholder={copy.namePlaceholder}
                aria-invalid={invalidFor('name')}
                aria-describedby="sport-name-hint"
                suppressHydrationWarning
                className={field}
              />
            </div>
            <p id="sport-name-hint" className={hint}>
              {copy.nameHint}
            </p>
            <div>
              <label className={label} htmlFor="sport-desc">
                {copy.descLabel}
              </label>
              <input
                id="sport-desc"
                type="text"
                value={form.description}
                maxLength={1000}
                autoComplete="off"
                onChange={(e) => set('description', e.target.value)}
                placeholder={copy.descPlaceholder}
                aria-describedby="sport-desc-hint"
                suppressHydrationWarning
                className={field}
              />
              <p id="sport-desc-hint" className={hint}>
                {copy.descHint}
              </p>
            </div>
          </div>
        </section>

        <section className={group}>
          <h3 className={groupTitle}>{copy.uploadLabel}</h3>
          <div className="flex items-center gap-3" role="group" aria-labelledby="sport-cover-label">
            <span id="sport-cover-label" className="sr-only">
              {copy.uploadLabel}
            </span>
            <label
              htmlFor="sport-cover-file"
              aria-busy={uploading}
              className={`flex min-h-[52px] flex-1 cursor-pointer items-center justify-center rounded-2xl px-4 text-[14px] font-bold ring-1 transition-all focus-within:ring-2 focus-within:ring-red focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-[0.99] ${uploading ? 'cursor-wait text-white/50 ring-white/10' : 'text-white ring-white/15 hover:bg-white/[0.05] hover:text-white'}`}
            >
              {uploading ? copy.uploadingLabel : copy.uploadButtonLabel}
            </label>
            <input
              id="sport-cover-file"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif,image/gif,image/svg+xml,image/heic,image/heif,image/tiff,image/bmp"
              disabled={uploading || busy}
              onChange={(e) => {
                void onPickCover(e.target.files?.[0])
                e.target.value = ''
              }}
              suppressHydrationWarning
              className="sr-only"
            />
            {form.image.trim() !== '' && (
              <AssetImage
                src={form.image.trim()}
                alt=""
                baseWidth={96}
                quality={70}
                className="h-[52px] w-[52px] shrink-0 rounded-2xl object-cover ring-1 ring-white/15"
                loading="lazy"
              />
            )}
          </div>
          {form.image.trim() !== '' && !uploadError && <p className={hint}>{copy.uploadedLabel}</p>}
          {uploadError && (
            <p role="alert" className="mt-1.5 text-[13px] font-bold text-red-200">
              {uploadError}
            </p>
          )}
          <label className={`${label} mt-4`} htmlFor="sport-image">
            {copy.imageLabel}
          </label>
          <input
            id="sport-image"
            type="text"
            value={form.image}
            maxLength={500}
            autoComplete="off"
            inputMode="url"
            onChange={(e) => set('image', e.target.value)}
            placeholder={copy.imagePlaceholder}
            aria-invalid={invalidFor('image')}
            aria-describedby="sport-cover-hint"
            suppressHydrationWarning
            className={field}
          />
          <p id="sport-cover-hint" className={hint}>
            {copy.coverHint}
          </p>
        </section>
      </div>

      {/* ── Pricing · Timing · Rules ─────────────────── */}
      <div className="grid gap-4 lg:grid-cols-3">
        <section className={group}>
          <h3 className={groupTitle}>{copy.sectionPricingLabel}</h3>
          <label className={label} htmlFor="sport-price">
            {copy.priceLabel}
          </label>
          <div className="relative">
            <span
              aria-hidden
              className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[15px] font-bold text-white/40"
            >
              ₹
            </span>
            <input
              id="sport-price"
              type="number"
              inputMode="decimal"
              min={0}
              value={form.price}
              onChange={(e) => set('price', e.target.value)}
              placeholder="800"
              aria-invalid={invalidFor('price')}
              aria-describedby="sport-price-hint"
              suppressHydrationWarning
              className={`${field} pl-8`}
            />
          </div>
          <p id="sport-price-hint" className={hint}>
            {copy.priceHint}
          </p>
          <p className="mt-1 rounded-xl bg-white/[0.04] px-3 py-2 text-xs font-bold text-white ring-1 ring-white/10">
            {copy.currentLabel}: ₹{(Number(form.price) || 0).toLocaleString('en-IN')}
          </p>

          <label className={`${label} mt-4`} htmlFor="sport-peak-price">
            {copy.peakPriceLabel}
          </label>
          <div className="relative">
            <span
              aria-hidden
              className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[15px] font-bold text-white/40"
            >
              ₹
            </span>
            <input
              id="sport-peak-price"
              type="number"
              inputMode="decimal"
              min={0}
              value={form.peakPrice}
              onChange={(e) => set('peakPrice', e.target.value)}
              placeholder="—"
              aria-invalid={invalidFor('price')}
              aria-describedby="sport-peak-hint"
              suppressHydrationWarning
              className={`${field} pl-8`}
            />
          </div>
          <p id="sport-peak-hint" className={hint}>
            {copy.peakHint}
          </p>
          <p className="mt-1 rounded-xl bg-white/[0.04] px-3 py-2 text-xs font-bold text-white ring-1 ring-white/10">
            {copy.currentLabel}:{' '}
            {form.peakStart !== '' && form.peakEnd !== '' && form.peakPrice.trim() !== ''
              ? `${form.peakStart}–${form.peakEnd} · ₹${form.peakPrice}`
              : '—'}
          </p>
        </section>

        <section className={group}>
          <h3 className={groupTitle}>{copy.sectionTimingLabel}</h3>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={label} htmlFor="sport-open">
                {copy.openLabel}
              </label>
              <input
                id="sport-open"
                type="time"
                value={form.open}
                onChange={(e) => set('open', e.target.value)}
                aria-invalid={invalidFor('hours')}
                suppressHydrationWarning
                className={field}
              />
            </div>
            <div>
              <label className={label} htmlFor="sport-close">
                {copy.closeLabel}
              </label>
              <input
                id="sport-close"
                type="time"
                value={form.close}
                onChange={(e) => set('close', e.target.value)}
                aria-invalid={invalidFor('hours')}
                suppressHydrationWarning
                className={field}
              />
            </div>
          </div>
          <p className={hint}>{copy.hoursHint}</p>
          <p className="mt-1 rounded-xl bg-white/[0.04] px-3 py-2 text-xs font-bold text-white ring-1 ring-white/10">
            {copy.currentLabel}: {form.open || '—'} – {form.close || '—'}
          </p>

          <div className="mt-5 grid grid-cols-2 gap-3">
            <div>
              <label className={label} htmlFor="sport-peak-start">
                {copy.peakStartLabel}
              </label>
              <input
                id="sport-peak-start"
                type="time"
                value={form.peakStart}
                min={form.open || undefined}
                max={form.close || undefined}
                onChange={(e) => {
                  let v = e.target.value
                  if (v && form.open && v < form.open) v = form.open
                  if (v && form.close && v > form.close) v = form.close
                  set('peakStart', v)
                }}
                suppressHydrationWarning
                className={field}
              />
            </div>
            <div>
              <label className={label} htmlFor="sport-peak-end">
                {copy.peakEndLabel}
              </label>
              <input
                id="sport-peak-end"
                type="time"
                value={form.peakEnd}
                min={form.open || undefined}
                max={form.close || undefined}
                onChange={(e) => {
                  let v = e.target.value
                  if (v && form.open && v < form.open) v = form.open
                  if (v && form.close && v > form.close) v = form.close
                  set('peakEnd', v)
                }}
                suppressHydrationWarning
                className={field}
              />
            </div>
          </div>
          <p className={hint}>{copy.peakInsideHint}</p>
        </section>

        <section className={group}>
          <h3 className={groupTitle}>{copy.sectionRulesLabel}</h3>
          <div className="space-y-4">
            <div>
              <label className={label} htmlFor="sport-slot">
                {copy.slotInputLabel}
              </label>
              <input
                id="sport-slot"
                type="number"
                inputMode="numeric"
                min={15}
                max={240}
                value={form.slot}
                onChange={(e) => set('slot', e.target.value)}
                aria-invalid={invalidFor('slot')}
                suppressHydrationWarning
                className={field}
              />
            </div>
            <div>
              <label className={label} htmlFor="sport-advance">
                {copy.advanceInputLabel}
              </label>
              <input
                id="sport-advance"
                type="number"
                inputMode="decimal"
                min={0}
                max={100}
                value={form.advance}
                onChange={(e) => set('advance', e.target.value)}
                aria-invalid={invalidFor('advance')}
                placeholder="—"
                aria-describedby="sport-advance-money"
                suppressHydrationWarning
                className={field}
              />
              <p id="sport-advance-money" className="mt-2 rounded-xl bg-white/[0.04] px-3 py-2 text-xs font-semibold text-white/70 ring-1 ring-white/10">
                {copy.advanceMoneyLabel}: ₹
                {Math.round((Number(form.price) || 0) * (Number(form.advance) || 0) / 100).toLocaleString('en-IN')}{' '}
                <span className="text-white/40">({copy.advanceMoneyHint})</span>
              </p>
            </div>
          </div>
          <p className={hint}>{copy.slotHint}</p>
          <p className="mt-1 text-xs font-semibold leading-relaxed text-white/40">{copy.advanceHint}</p>
          <p className="mt-1 rounded-xl bg-white/[0.04] px-3 py-2 text-xs font-bold text-white ring-1 ring-white/10">
            {copy.currentLabel}: {form.slot || '—'} min ·{' '}
            {form.advance.trim() === '' ? '—' : `${form.advance.trim()}%`}
          </p>
        </section>
      </div>
    </div>
  )
}
