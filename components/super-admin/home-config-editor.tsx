'use client'

import { useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  Compass,
  Flag,
  Image as ImageIcon,
  Images,
  ListOrdered,
  Loader2,
  MessageSquareQuote,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react'
import { authedFetch } from '@/components/lib/authed-fetch'
import { toast } from '@/components/ui/toaster'
import { AssetImage } from '@/components/ui/asset-image'
import { assetUrl, videoPoster } from '@/lib/asset-url.js'

export interface HomeSlide {
  id: string
  caption: string
  accent: string
  poster: string | null
  videoWebm: string | null
  videoMp4: string | null
}

export interface HomeHero {
  eyebrow: string
  pre: string
  post: string
  subheading: string
  ctaLabel: string
  carouselLabel: string
  highlightsLabel: string
  showLabel: string
  prevLabel: string
  nextLabel: string
  slideSeconds: number
  slides: HomeSlide[]
}

export interface HomeTestimonial {
  id: string
  quote: string
  name: string
  handle: string
}

export interface HomeExperience {
  id: string
  eyebrow: string
  heading: string
  accent: string
  body: string
  image: string | null
  label: string
  ctaLabel: string
  points: string[]
}

export interface HomeStepsMeta {
  eyebrow: string
  heading: string
  accent: string
  ctaLabel: string
}

export interface HomeStep {
  id: string
  heading: string
  body: string
}

export interface HomeVisit {
  id: string
  eyebrow: string
  heading: string
  body: string
  enquiryCtaLabel: string
}

export interface HomeFirstVisitPoint {
  id: string
  heading: string
  accent: string
  body: string
  image: string | null
}

export interface HomeFirstVisit {
  eyebrow: string
  heading: string
  accent: string
  body: string
  points: HomeFirstVisitPoint[]
  ctaLabel: string
}

export interface HomeSections {
  experience: HomeExperience
  stepsMeta: HomeStepsMeta
  testimonialsMeta: { heading: string; mention: string }
  firstVisit: HomeFirstVisit
  steps: HomeStep[]
  visit: HomeVisit
  closer: { id: string; heading: string; body: string; ctaLabel: string }
}

export interface HomeConfig {
  hero: HomeHero
  sections: HomeSections
  testimonials: HomeTestimonial[]
}

type HomeCopyKey =
  | 'saveLabel'
  | 'savingLabel'
  | 'savedTitle'
  | 'savedBody'
  | 'saveFailedLabel'
  | 'invalidLabel'
  | 'unsavedLabel'
  | 'cleanLabel'
  | 'resetLabel'
  | 'outlineLabel'
  | 'heroBody'
  | 'experienceBody'
  | 'stepsBody'
  | 'testimonialsBody'
  | 'firstVisitBody'
  | 'closerBody'
  | 'eyebrowLabel'
  | 'headingLabel'
  | 'accentLabel'
  | 'bodyLabel'
  | 'labelLabel'
  | 'ctaLabel'
  | 'imageLabel'
  | 'captionLabel'
  | 'urlLabel'
  | 'urlHint'
  | 'quoteLabel'
  | 'nameLabel'
  | 'handleLabel'
  | 'secondsLabel'
  | 'secondsHint'
  | 'addLabel'
  | 'removeLabel'
  | 'moveUpLabel'
  | 'moveDownLabel'
  | 'uploadLabel'
  | 'uploadingLabel'
  | 'uploadFailedLabel'
  | 'uploadInvalidLabel'
  | 'uploadTooLargeLabel'
  | 'videoUploadLabel'
  | 'videoHint'
  | 'videoInvalidLabel'
  | 'videoTooLargeLabel'
  | 'videoLiveOnlyLabel'
  | 'noItemsLabel'
  | 'quoteLimitLabel'
  | 'slidesHint'
  | 'preLabel'
  | 'postLabel'
  | 'subheadingLabel'
  | 'carouselLabelLabel'
  | 'highlightsLabelLabel'
  | 'showLabelLabel'
  | 'previousLabel'
  | 'nextLabel'
  | 'posterLabel'
  | 'webmLabel'
  | 'mp4Label'
  | 'pointsLabel'
  | 'stepsListLabel'
  | 'visitCardLabel'
  | 'mentionLabel'
  | 'addSlideLabel'
  | 'addStepLabel'
  | 'addPointLabel'
  | 'addTestimonialLabel'
  | 'slideLabel'
  | 'stepLabel'
  | 'pointLabel'
  | 'testimonialLabel'
  | 'slideLimitLabel'

export interface HomeConfigCopy {
  home: Record<HomeCopyKey, string>
  heroLabel: string
  experienceLabel: string
  bookingStepsLabel: string
  firstVisitLabel: string
  closerLabel: string
  testimonialsLabel: string
  slidesLabel: string
  stepsLabel: string
  labelsLabel: string
  logoHint: string
  previewHeading: string
  previewBody: string
}

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024
export const MAX_VIDEO_BYTES = 25 * 1024 * 1024
const IMAGE_EXT = /\.(jpe?g|png|webp|avif|gif|svg|heic|heif|tiff?|bmp)$/i
const VIDEO_EXT = /\.(mp4|webm|mov|avi|mkv|m4v|ogv|ogg|3gp|mpe?g)$/i
export const IMAGE_ACCEPT =
  'image/jpeg,image/png,image/webp,image/avif,image/gif,image/svg+xml,image/heic,image/heif,image/tiff,image/bmp'
export const VIDEO_ACCEPT =
  'video/mp4,video/webm,video/quicktime,video/x-msvideo,video/x-matroska,video/x-m4v,video/ogg,video/3gpp,video/mpeg'
export const isImageFile = (file: File) => file.type.startsWith('image/') || IMAGE_EXT.test(file.name)
export const isVideoFile = (file: File) => file.type.startsWith('video/') || VIDEO_EXT.test(file.name)
const fieldClass =
  'min-h-[44px] w-full rounded-xl bg-black/30 px-3 text-[13px] font-bold text-white ring-1 ring-white/10 transition-all placeholder:font-normal placeholder:text-white/25 focus:bg-black/40 focus:outline-none focus:ring-2 focus:ring-red'
const labelClass = 'mb-1 block text-[10px] font-extrabold uppercase tracking-[0.1em] text-white/40'
const actionClass =
  'inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3 text-[11px] font-extrabold ring-1 transition-all active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40'

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function newId(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
}

function reorder<T>(items: T[], index: number, delta: number) {
  const target = index + delta
  const item = items[index]
  if (item === undefined || target < 0 || target >= items.length) return items
  const next = [...items]
  next.splice(index, 1)
  next.splice(target, 0, item)
  return next
}

export function TextField({
  label,
  value,
  onChange,
  required = false,
  maxLength,
  hint,
  placeholder,
  type = 'text',
  min,
  max,
  step,
}: {
  label: string
  value: string | number
  onChange: (value: string) => void
  required?: boolean
  maxLength?: number
  hint?: string
  placeholder?: string
  type?: string
  min?: number
  max?: number
  step?: number
}) {
  const length = String(value).length
  return (
    <label className="block min-w-0">
      <span className={labelClass}>
        {label}
        {required && <span className="text-red-300"> *</span>}
      </span>
      <input
        suppressHydrationWarning
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        required={required}
        maxLength={maxLength}
        placeholder={placeholder}
        min={min}
        max={max}
        step={step}
        className={fieldClass}
      />
      {(hint || maxLength) && (
        <span className="mt-1 flex items-start gap-2 text-[9px] font-semibold leading-snug text-white/30">
          {hint && <span>{hint}</span>}
          {maxLength && <span className="ml-auto shrink-0 tabular-nums">{length}/{maxLength}</span>}
        </span>
      )}
    </label>
  )
}

export function TextAreaField({
  label,
  value,
  onChange,
  required = false,
  rows = 3,
  maxLength,
  hint,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  required?: boolean
  rows?: number
  maxLength?: number
  hint?: string
}) {
  return (
    <label className="block min-w-0">
      <span className={labelClass}>
        {label}
        {required && <span className="text-red-300"> *</span>}
      </span>
      <textarea
        suppressHydrationWarning
        value={value}
        onChange={(event) => onChange(event.target.value)}
        required={required}
        rows={rows}
        maxLength={maxLength}
        className={`${fieldClass} min-h-[86px] resize-y py-2.5`}
      />
      {(hint || maxLength) && (
        <span className="mt-1 flex items-start gap-2 text-[9px] font-semibold leading-snug text-white/30">
          {hint && <span>{hint}</span>}
          {maxLength && <span className="ml-auto shrink-0 tabular-nums">{value.length}/{maxLength}</span>}
        </span>
      )}
    </label>
  )
}

export function ItemActions({
  label,
  index,
  total,
  onMove,
  onRemove,
  removeDisabled = false,
  copy,
}: {
  label: string
  index: number
  total: number
  onMove: (delta: number) => void
  onRemove: () => void
  removeDisabled?: boolean
  copy: HomeConfigCopy
}) {
  return (
    <div className="flex shrink-0 items-center gap-1">
      <button
        suppressHydrationWarning
        type="button"
        onClick={() => onMove(-1)}
        disabled={index === 0}
        aria-label={`${copy.home.moveUpLabel} ${label} ${index + 1}`}
        className="flex h-8 w-8 items-center justify-center rounded-full text-white/45 ring-1 ring-white/10 transition-all hover:bg-white/[0.06] hover:text-white active:scale-95 disabled:opacity-25"
      >
        <ArrowUp aria-hidden className="h-3.5 w-3.5" />
      </button>
      <button
        suppressHydrationWarning
        type="button"
        onClick={() => onMove(1)}
        disabled={index === total - 1}
        aria-label={`${copy.home.moveDownLabel} ${label} ${index + 1}`}
        className="flex h-8 w-8 items-center justify-center rounded-full text-white/45 ring-1 ring-white/10 transition-all hover:bg-white/[0.06] hover:text-white active:scale-95 disabled:opacity-25"
      >
        <ArrowDown aria-hidden className="h-3.5 w-3.5" />
      </button>
      <button
        suppressHydrationWarning
        type="button"
        onClick={onRemove}
        disabled={removeDisabled}
        aria-label={`${copy.home.removeLabel} ${label} ${index + 1}`}
        className="flex h-8 w-8 items-center justify-center rounded-full text-red-200/70 ring-1 ring-red/20 transition-all hover:bg-red-500/10 hover:text-red-200 active:scale-95 disabled:opacity-25"
      >
        <Trash2 aria-hidden className="h-3.5 w-3.5" />
      </button>
    </div>
  )
}

export function AddButton({
  label,
  onClick,
  disabled = false,
  copy,
}: {
  label: string
  onClick: () => void
  disabled?: boolean
  copy: HomeConfigCopy
}) {
  return (
    <button
      suppressHydrationWarning
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`${actionClass} bg-white/[0.04] text-white/65 ring-white/10 hover:bg-white/[0.08] hover:text-white`}
    >
      <Plus aria-hidden className="h-3.5 w-3.5" />
      {label || copy.home.addLabel}
    </button>
  )
}

export function AccentLine({ text, accent, className = '' }: { text: string; accent: string; className?: string }) {
  if (!accent) return <span className={className}>{text}</span>
  const [before, after] = text.split(accent)
  if (after === undefined) return <span className={className}>{text}</span>
  return (
    <span className={className}>
      {before}
      <span className="text-red">{accent}</span>
      {after}
    </span>
  )
}

export function MiniSection({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl bg-black/20 p-2.5 ring-1 ring-white/[0.06]">
      <p className="mb-1.5 text-[8px] font-extrabold uppercase tracking-[0.14em] text-white/30">{label}</p>
      {children}
    </div>
  )
}

export function SectionCard({
  id,
  icon: Icon,
  title,
  body,
  count,
  countLabel,
  children,
}: {
  id: string
  icon: typeof Sparkles
  title: string
  body: string
  count?: number
  countLabel?: string
  children: React.ReactNode
}) {
  return (
    <section
      id={id}
      className="scroll-mt-24 overflow-hidden rounded-[26px] border border-white/[0.08] bg-white/[0.02] ring-1 ring-white/[0.03]"
    >
      <div className="flex items-start gap-3 border-b border-white/[0.07] px-5 py-4">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white/[0.05] text-white/60 ring-1 ring-white/10">
          <Icon aria-hidden className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-extrabold tracking-tight text-white">{title}</h2>
          <p className="mt-1 text-[11px] font-semibold leading-relaxed text-white/40">{body}</p>
        </div>
        {typeof count === 'number' && (
          <span className="shrink-0 rounded-full bg-white/[0.05] px-2.5 py-1 text-[9px] font-extrabold uppercase tracking-[0.1em] text-white/40 ring-1 ring-white/10">
            {count} {countLabel ?? ''}
          </span>
        )}
      </div>
      <div className="p-5">{children}</div>
    </section>
  )
}

export function ImageField({
  label,
  value,
  onChange,
  onUpload,
  uploading,
  disabled,
  required = false,
  copy,
}: {
  label: string
  value: string | null
  onChange: (value: string | null) => void
  onUpload: (file: File) => void
  uploading: boolean
  disabled: boolean
  required?: boolean
  copy: HomeConfigCopy
}) {
  const fileRef = useRef<HTMLInputElement | null>(null)
  return (
    <div className="rounded-2xl bg-black/20 p-3 ring-1 ring-white/[0.06]">
      <div className="flex items-start gap-3">
        <span className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white/[0.04] ring-1 ring-white/10">
          {value ? (
            <AssetImage
              src={value}
              alt=""
              aria-hidden
              baseWidth={160}
              quality={70}
              className="h-full w-full object-cover"
            />
          ) : (
            <ImageIcon aria-hidden className="h-6 w-6 text-white/20" />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <span className={labelClass}>
            {label}
            {required && <span className="text-red-300"> *</span>}
          </span>
          <div className="flex flex-wrap gap-1.5">
            <button
              suppressHydrationWarning
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={disabled || uploading}
              className={`${actionClass} bg-white/[0.05] text-white/70 ring-white/10 hover:bg-white/[0.08] hover:text-white`}
            >
              {uploading ? (
                <Loader2 aria-hidden className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Upload aria-hidden className="h-3.5 w-3.5" />
              )}
              {uploading ? copy.home.uploadingLabel : copy.home.uploadLabel}
            </button>
            {value && (
              <button
                suppressHydrationWarning
                type="button"
                onClick={() => onChange(null)}
                className={`${actionClass} text-white/45 ring-white/10 hover:bg-white/[0.06] hover:text-white`}
              >
                {copy.home.removeLabel}
              </button>
            )}
          </div>
          <input
            ref={(node) => {
              fileRef.current = node
              // Applied after hydration so an accept-list edit never makes
              // the server HTML and client bundle disagree during HMR.
              if (node) node.accept = IMAGE_ACCEPT
            }}
            type="file"
            suppressHydrationWarning
            className="sr-only"
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ''
              if (file) onUpload(file)
            }}
          />
          <input
            suppressHydrationWarning
            type="text"
            inputMode="url"
            autoComplete="off"
            spellCheck={false}
            value={value ?? ''}
            onChange={(event) => onChange(event.target.value || null)}
            required={required}
            placeholder="https:// or /path"
            aria-label={`${label} ${copy.home.urlLabel}`}
            className={`${fieldClass} mt-2 min-h-[38px]`}
          />
          <p className="mt-1 text-[9px] font-semibold leading-snug text-white/25">{copy.home.urlHint}</p>
        </div>
      </div>
    </div>
  )
}

export function VideoUploadButton({
  onUpload,
  uploading,
  disabled,
  copy,
}: {
  onUpload: (file: File) => void
  uploading: boolean
  disabled: boolean
  copy: HomeConfigCopy
}) {
  const fileRef = useRef<HTMLInputElement | null>(null)
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl bg-white/[0.02] px-3 py-2 ring-1 ring-white/[0.06]">
      <button
        suppressHydrationWarning
        type="button"
        onClick={() => fileRef.current?.click()}
        disabled={disabled || uploading}
        className={`${actionClass} bg-blue/15 text-blue-100 ring-blue/30 hover:bg-blue/20`}
      >
        {uploading ? (
          <Loader2 aria-hidden className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <Upload aria-hidden className="h-3.5 w-3.5" />
        )}
        {uploading ? copy.home.uploadingLabel : copy.home.videoUploadLabel}
      </button>
      <span className="text-[9px] font-semibold leading-snug text-white/30">{copy.home.videoHint}</span>
      <input
        ref={(node) => {
          fileRef.current = node
          // Applied after hydration so an accept-list edit never makes the
          // server HTML and client bundle disagree during HMR.
          if (node) node.accept = VIDEO_ACCEPT
        }}
        type="file"
        suppressHydrationWarning
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (file) onUpload(file)
        }}
      />
    </div>
  )
}

export function HomeConfigEditor({ initial, copy }: { initial: HomeConfig; copy: HomeConfigCopy }) {
  const router = useRouter()
  const [draft, setDraft] = useState<HomeConfig>(() => clone(initial))
  const [saved, setSaved] = useState<HomeConfig>(() => clone(initial))
  const [busy, setBusy] = useState(false)
  const [uploadingKey, setUploadingKey] = useState<string | null>(null)
  const [error, setError] = useState('')
  const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(saved), [draft, saved])

  const updateHero = (patch: Partial<HomeHero>) =>
    setDraft((current) => ({ ...current, hero: { ...current.hero, ...patch } }))
  const updateExperience = (patch: Partial<HomeExperience>) =>
    setDraft((current) => ({
      ...current,
      sections: {
        ...current.sections,
        experience: { ...current.sections.experience, ...patch },
      },
    }))
  const updateStepsMeta = (patch: Partial<HomeStepsMeta>) =>
    setDraft((current) => ({
      ...current,
      sections: { ...current.sections, stepsMeta: { ...current.sections.stepsMeta, ...patch } },
    }))
  const updateVisit = (patch: Partial<HomeVisit>) =>
    setDraft((current) => ({
      ...current,
      sections: { ...current.sections, visit: { ...current.sections.visit, ...patch } },
    }))
  const updateTestimonialsMeta = (patch: Partial<HomeSections['testimonialsMeta']>) =>
    setDraft((current) => ({
      ...current,
      sections: {
        ...current.sections,
        testimonialsMeta: { ...current.sections.testimonialsMeta, ...patch },
      },
    }))
  const updateFirstVisit = (patch: Partial<HomeFirstVisit>) =>
    setDraft((current) => ({
      ...current,
      sections: {
        ...current.sections,
        firstVisit: { ...current.sections.firstVisit, ...patch },
      },
    }))
  const updateCloser = (patch: Partial<HomeSections['closer']>) =>
    setDraft((current) => ({
      ...current,
      sections: { ...current.sections, closer: { ...current.sections.closer, ...patch } },
    }))

  const updateSlide = (index: number, patch: Partial<HomeSlide>) =>
    setDraft((current) => ({
      ...current,
      hero: {
        ...current.hero,
        slides: current.hero.slides.map((slide, i) => (i === index ? { ...slide, ...patch } : slide)),
      },
    }))
  const moveSlide = (index: number, delta: number) =>
    setDraft((current) => ({
      ...current,
      hero: { ...current.hero, slides: reorder(current.hero.slides, index, delta) },
    }))
  const removeSlide = (index: number) =>
    setDraft((current) => ({
      ...current,
      hero: { ...current.hero, slides: current.hero.slides.filter((_, i) => i !== index) },
    }))
  const addSlide = () =>
    setDraft((current) =>
      current.hero.slides.length >= 4
        ? current
        : {
            ...current,
            hero: {
              ...current.hero,
              slides: [
                ...current.hero.slides,
                { id: newId('slide'), caption: '', accent: '', poster: null, videoWebm: null, videoMp4: null },
              ],
            },
          },
    )

  const updatePoint = (index: number, value: string) =>
    setDraft((current) => ({
      ...current,
      sections: {
        ...current.sections,
        experience: {
          ...current.sections.experience,
          points: current.sections.experience.points.map((point, i) => (i === index ? value : point)),
        },
      },
    }))
  const movePoint = (index: number, delta: number) =>
    setDraft((current) => ({
      ...current,
      sections: {
        ...current.sections,
        experience: {
          ...current.sections.experience,
          points: reorder(current.sections.experience.points, index, delta),
        },
      },
    }))
  const removePoint = (index: number) =>
    setDraft((current) => ({
      ...current,
      sections: {
        ...current.sections,
        experience: {
          ...current.sections.experience,
          points: current.sections.experience.points.filter((_, i) => i !== index),
        },
      },
    }))
  const addPoint = () =>
    setDraft((current) => ({
      ...current,
      sections: {
        ...current.sections,
        experience: { ...current.sections.experience, points: [...current.sections.experience.points, ''] },
      },
    }))

  const updateStep = (index: number, patch: Partial<HomeStep>) =>
    setDraft((current) => ({
      ...current,
      sections: {
        ...current.sections,
        steps: current.sections.steps.map((step, i) => (i === index ? { ...step, ...patch } : step)),
      },
    }))
  const moveStep = (index: number, delta: number) =>
    setDraft((current) => ({
      ...current,
      sections: { ...current.sections, steps: reorder(current.sections.steps, index, delta) },
    }))
  const removeStep = (index: number) =>
    setDraft((current) => ({
      ...current,
      sections: { ...current.sections, steps: current.sections.steps.filter((_, i) => i !== index) },
    }))
  const addStep = () =>
    setDraft((current) => ({
      ...current,
      sections: {
        ...current.sections,
        steps: [...current.sections.steps, { id: newId('step'), heading: '', body: '' }],
      },
    }))

  const updateTestimonial = (index: number, patch: Partial<HomeTestimonial>) =>
    setDraft((current) => ({
      ...current,
      testimonials: current.testimonials.map((testimonial, i) =>
        i === index ? { ...testimonial, ...patch } : testimonial,
      ),
    }))
  const moveTestimonial = (index: number, delta: number) =>
    setDraft((current) => ({ ...current, testimonials: reorder(current.testimonials, index, delta) }))
  const removeTestimonial = (index: number) =>
    setDraft((current) => ({
      ...current,
      testimonials: current.testimonials.filter((_, i) => i !== index),
    }))
  const addTestimonial = () =>
    setDraft((current) =>
      current.testimonials.length >= 100
        ? current
        : {
            ...current,
            testimonials: [
              ...current.testimonials,
              { id: newId('testimonial'), quote: '', name: '', handle: '' },
            ],
          },
    )

  const updateVisitPoint = (index: number, patch: Partial<HomeFirstVisitPoint>) =>
    setDraft((current) => ({
      ...current,
      sections: {
        ...current.sections,
        firstVisit: {
          ...current.sections.firstVisit,
          points: current.sections.firstVisit.points.map((point, i) =>
            i === index ? { ...point, ...patch } : point,
          ),
        },
      },
    }))
  const moveVisitPoint = (index: number, delta: number) =>
    setDraft((current) => ({
      ...current,
      sections: {
        ...current.sections,
        firstVisit: {
          ...current.sections.firstVisit,
          points: reorder(current.sections.firstVisit.points, index, delta),
        },
      },
    }))
  const removeVisitPoint = (index: number) =>
    setDraft((current) => ({
      ...current,
      sections: {
        ...current.sections,
        firstVisit: {
          ...current.sections.firstVisit,
          points: current.sections.firstVisit.points.filter((_, i) => i !== index),
        },
      },
    }))
  const addVisitPoint = () =>
    setDraft((current) => ({
      ...current,
      sections: {
        ...current.sections,
        firstVisit: {
          ...current.sections.firstVisit,
          points: [
            ...current.sections.firstVisit.points,
            { id: newId('visit'), heading: '', accent: '', body: '', image: null },
          ],
        },
      },
    }))

  const uploadImage = async (
    file: File,
    key: string,
    kind: 'home-hero-poster' | 'home-experience-image' | 'home-visit-image' | 'site-image',
    apply: (url: string) => void,
  ) => {
    if (uploadingKey) return
    if (!isImageFile(file)) {
      toast.show({ title: copy.home.uploadInvalidLabel, body: copy.home.uploadFailedLabel, tone: 'error' })
      return
    }
    if (file.size > MAX_IMAGE_BYTES) {
      toast.show({ title: copy.home.uploadTooLargeLabel, body: copy.home.uploadFailedLabel, tone: 'error' })
      return
    }
    setUploadingKey(key)
    try {
      const form = new FormData()
      form.append('file', file)
      form.append('kind', kind)
      const res = await authedFetch('/api/super-admin/uploads', {
        method: 'POST',
        body: form,
        session: true,
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.url) {
        toast.show({ title: copy.home.uploadFailedLabel, body: copy.home.uploadInvalidLabel, tone: 'error' })
        return
      }
      apply(String(data.url))
    } catch {
      toast.show({ title: copy.home.uploadFailedLabel, body: copy.home.uploadInvalidLabel, tone: 'error' })
    } finally {
      setUploadingKey(null)
    }
  }

  const uploadVideo = async (
    file: File,
    key: string,
    apply: (url: string, kind: 'mp4' | 'webm') => void,
  ) => {
    if (uploadingKey) return
    if (!isVideoFile(file)) {
      toast.show({ title: copy.home.videoInvalidLabel, body: copy.home.videoHint, tone: 'error' })
      return
    }
    if (file.size > MAX_VIDEO_BYTES) {
      toast.show({ title: copy.home.videoTooLargeLabel, body: copy.home.videoHint, tone: 'error' })
      return
    }
    setUploadingKey(key)
    try {
      const form = new FormData()
      form.append('file', file)
      form.append('kind', 'hero-video')
      const res = await authedFetch('/api/super-admin/uploads', {
        method: 'POST',
        body: form,
        session: true,
        // A 25 MB clip can outlast the normal 25s request cap.
        signal: AbortSignal.timeout(5 * 60 * 1000),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.url) {
        toast.show({
          title:
            data?.code === 'media-live-required'
              ? copy.home.videoLiveOnlyLabel
              : copy.home.uploadFailedLabel,
          body: copy.home.videoHint,
          tone: 'error',
        })
        return
      }
      const webm = file.type === 'video/webm' || file.name.toLowerCase().endsWith('.webm')
      apply(String(data.url), webm ? 'webm' : 'mp4')
    } catch {
      toast.show({ title: copy.home.uploadFailedLabel, body: copy.home.videoHint, tone: 'error' })
    } finally {
      setUploadingKey(null)
    }
  }

  const reset = () => {
    setDraft(clone(saved))
    setError('')
  }

  const save = async (event: FormEvent) => {
    event.preventDefault()
    if (busy || uploadingKey) return
    setBusy(true)
    setError('')
    try {
      const res = await authedFetch('/api/super-admin/site-config/home', {
        method: 'PATCH',
        session: true,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(draft),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.config) {
        setError(copy.home.invalidLabel)
        toast.show({ title: copy.home.saveFailedLabel, body: copy.home.invalidLabel, tone: 'error' })
        return
      }
      const next = data.config as HomeConfig
      setDraft(clone(next))
      setSaved(clone(next))
      toast.show({ title: copy.home.savedTitle, body: copy.home.savedBody, tone: 'success' })
      router.refresh()
    } catch {
      setError(copy.home.saveFailedLabel)
      toast.show({ title: copy.home.saveFailedLabel, body: copy.home.invalidLabel, tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const experience = draft.sections.experience
  const stepsMeta = draft.sections.stepsMeta
  const visit = draft.sections.visit
  const firstVisit = draft.sections.firstVisit
  const closer = draft.sections.closer
  const testimonialsMeta = draft.sections.testimonialsMeta
  const hero = draft.hero
  const firstAccent = hero.slides[0]?.accent ?? ''

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px] xl:items-start">
      <form onSubmit={save} className="min-w-0 space-y-4">
        <SectionCard
          id="home-hero"
          icon={Sparkles}
          title={copy.heroLabel}
          body={copy.home.heroBody}
          count={hero.slides.length}
          countLabel={copy.slidesLabel}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField
              label={copy.home.eyebrowLabel}
              value={hero.eyebrow}
              onChange={(value) => updateHero({ eyebrow: value })}
              maxLength={200}
              required
            />
            <TextField
              label={copy.home.ctaLabel}
              value={hero.ctaLabel}
              onChange={(value) => updateHero({ ctaLabel: value })}
              maxLength={50}
              required
            />
            <TextField
              label={copy.home.preLabel}
              value={hero.pre}
              onChange={(value) => updateHero({ pre: value })}
              maxLength={200}
              required
            />
            <TextField
              label={copy.home.postLabel}
              value={hero.post}
              onChange={(value) => updateHero({ post: value })}
              maxLength={200}
              required
            />
            <div className="sm:col-span-2">
              <TextAreaField
                label={copy.home.subheadingLabel}
                value={hero.subheading}
                onChange={(value) => updateHero({ subheading: value })}
                maxLength={300}
                rows={2}
                required
              />
            </div>
            <TextField
              label={copy.home.secondsLabel}
              value={hero.slideSeconds}
              onChange={(value) =>
                updateHero({ slideSeconds: Math.min(60, Math.max(3, Number(value) || 3)) })
              }
              type="number"
              min={3}
              max={60}
              step={1}
              hint={copy.home.secondsHint}
            />
          </div>

          <details className="mt-4 rounded-2xl bg-black/20 ring-1 ring-white/[0.06]">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-3 text-[10px] font-extrabold uppercase tracking-[0.1em] text-white/45 [&::-webkit-details-marker]:hidden">
              <span className="flex items-center gap-2">
                <ChevronDown aria-hidden className="h-3.5 w-3.5" />
                {copy.labelsLabel}
              </span>
              <span className="text-[9px] font-semibold normal-case tracking-normal text-white/25">
                {copy.home.carouselLabelLabel}
              </span>
            </summary>
            <div className="grid gap-3 border-t border-white/[0.06] p-3 sm:grid-cols-2">
              <TextField
                label={copy.home.carouselLabelLabel}
                value={hero.carouselLabel}
                onChange={(value) => updateHero({ carouselLabel: value })}
                maxLength={100}
              />
              <TextField
                label={copy.home.highlightsLabelLabel}
                value={hero.highlightsLabel}
                onChange={(value) => updateHero({ highlightsLabel: value })}
                maxLength={50}
              />
              <TextField
                label={copy.home.showLabelLabel}
                value={hero.showLabel}
                onChange={(value) => updateHero({ showLabel: value })}
                maxLength={50}
              />
              <TextField
                label={copy.home.previousLabel}
                value={hero.prevLabel}
                onChange={(value) => updateHero({ prevLabel: value })}
                maxLength={50}
              />
              <TextField
                label={copy.home.nextLabel}
                value={hero.nextLabel}
                onChange={(value) => updateHero({ nextLabel: value })}
                maxLength={50}
              />
            </div>
          </details>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[12px] font-extrabold uppercase tracking-[0.12em] text-white/45">
              {copy.slidesLabel}
            </h3>
            <AddButton
              label={copy.home.addSlideLabel}
              onClick={addSlide}
              disabled={hero.slides.length >= 4}
              copy={copy}
            />
          </div>
          <div className="mt-2 space-y-2">
            {hero.slides.map((slide, index) => (
              <div key={slide.id} className="rounded-2xl bg-black/20 p-3 ring-1 ring-white/[0.06]">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[9px] font-extrabold uppercase tracking-[0.12em] text-white/30">
                    {copy.home.slideLabel} {String(index + 1).padStart(2, '0')}
                  </p>
                  <ItemActions
                    label={copy.home.slideLabel}
                    index={index}
                    total={hero.slides.length}
                    onMove={(delta) => moveSlide(index, delta)}
                    onRemove={() => removeSlide(index)}
                    removeDisabled={hero.slides.length === 1}
                    copy={copy}
                  />
                </div>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  <TextField
                    label={copy.home.captionLabel}
                    value={slide.caption}
                    onChange={(value) => updateSlide(index, { caption: value })}
                    maxLength={100}
                    required
                  />
                  <TextField
                    label={copy.home.accentLabel}
                    value={slide.accent}
                    onChange={(value) => updateSlide(index, { accent: value })}
                    maxLength={50}
                    required
                  />
                  <TextField
                    label={copy.home.webmLabel}
                    value={slide.videoWebm ?? ''}
                    onChange={(value) => updateSlide(index, { videoWebm: value || null })}
                    placeholder="https://"
                  />
                  <TextField
                    label={copy.home.mp4Label}
                    value={slide.videoMp4 ?? ''}
                    onChange={(value) => updateSlide(index, { videoMp4: value || null })}
                    placeholder="https://"
                  />
                  <div className="sm:col-span-2">
                    <VideoUploadButton
                      onUpload={(file) =>
                        void uploadVideo(file, `video-${slide.id}`, (url, kind) =>
                          updateSlide(
                            index,
                            kind === 'webm'
                              ? { videoWebm: url, videoMp4: null }
                              : { videoMp4: url, videoWebm: null },
                          ),
                        )
                      }
                      uploading={uploadingKey === `video-${slide.id}`}
                      disabled={Boolean(uploadingKey) && uploadingKey !== `video-${slide.id}`}
                      copy={copy}
                    />
                  </div>
                  {(slide.videoMp4 || slide.videoWebm) && (
                    <div className="sm:col-span-2">
                      <video
                        controls
                        preload="none"
                        poster={
                          slide.poster
                            ? assetUrl(slide.poster, { width: 480, quality: 75 })
                            : videoPoster(slide.videoMp4 ?? slide.videoWebm ?? '', { width: 480 })
                        }
                        src={slide.videoMp4 ?? slide.videoWebm ?? undefined}
                        className="max-h-44 w-full rounded-xl bg-black/40 ring-1 ring-white/10"
                      />
                    </div>
                  )}
                  <div className="sm:col-span-2">
                    <ImageField
                      label={copy.home.posterLabel}
                      value={slide.poster}
                      onChange={(value) => updateSlide(index, { poster: value })}
                      onUpload={(file) =>
                        void uploadImage(file, `slide-${slide.id}`, 'home-hero-poster', (url) =>
                          updateSlide(index, { poster: url }),
                        )
                      }
                      uploading={uploadingKey === `slide-${slide.id}`}
                      disabled={Boolean(uploadingKey) && uploadingKey !== `slide-${slide.id}`}
                      copy={copy}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
          <p className="mt-2 text-[9px] font-semibold leading-relaxed text-white/25">
            {copy.home.slidesHint} {copy.home.slideLimitLabel}
          </p>
        </SectionCard>

        <SectionCard
          id="home-experience"
          icon={Images}
          title={copy.experienceLabel}
          body={copy.home.experienceBody}
          count={experience.points.length}
          countLabel={copy.home.pointsLabel}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField
              label={copy.home.eyebrowLabel}
              value={experience.eyebrow}
              onChange={(value) => updateExperience({ eyebrow: value })}
              maxLength={200}
            />
            <TextField
              label={copy.home.headingLabel}
              value={experience.heading}
              onChange={(value) => updateExperience({ heading: value })}
              maxLength={300}
              required
            />
            <TextField
              label={copy.home.accentLabel}
              value={experience.accent}
              onChange={(value) => updateExperience({ accent: value })}
              maxLength={50}
            />
            <TextField
              label={copy.home.labelLabel}
              value={experience.label}
              onChange={(value) => updateExperience({ label: value })}
              maxLength={100}
            />
            <div className="sm:col-span-2">
              <TextAreaField
                label={copy.home.bodyLabel}
                value={experience.body}
                onChange={(value) => updateExperience({ body: value })}
                maxLength={2000}
                rows={3}
              />
            </div>
            <TextField
              label={copy.home.ctaLabel}
              value={experience.ctaLabel}
              onChange={(value) => updateExperience({ ctaLabel: value })}
              maxLength={100}
            />
          </div>
          <div className="mt-3">
            <ImageField
              label={copy.home.imageLabel}
              value={experience.image}
              onChange={(value) => updateExperience({ image: value })}
              onUpload={(file) =>
                void uploadImage(file, 'experience-image', 'home-experience-image', (url) =>
                  updateExperience({ image: url }),
                )
              }
              uploading={uploadingKey === 'experience-image'}
              disabled={Boolean(uploadingKey) && uploadingKey !== 'experience-image'}
              copy={copy}
            />
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[12px] font-extrabold uppercase tracking-[0.12em] text-white/45">
              {copy.home.pointsLabel}
            </h3>
            <AddButton label={copy.home.addPointLabel} onClick={addPoint} copy={copy} />
          </div>
          <div className="mt-2 space-y-2">
            {experience.points.map((point, index) => (
              <div
                key={`experience-point-${index}`}
                className="flex items-center gap-2 rounded-2xl bg-black/20 p-2 ring-1 ring-white/[0.06]"
              >
                <span className="w-5 shrink-0 text-center text-[9px] font-extrabold tabular-nums text-white/25">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <input
                  suppressHydrationWarning
                  value={point}
                  onChange={(event) => updatePoint(index, event.target.value)}
                  required
                  aria-label={`${copy.home.pointLabel} ${index + 1}`}
                  className={`${fieldClass} min-h-[38px]`}
                />
                <ItemActions
                  label={copy.home.pointLabel}
                  index={index}
                  total={experience.points.length}
                  onMove={(delta) => movePoint(index, delta)}
                  onRemove={() => removePoint(index)}
                  copy={copy}
                />
              </div>
            ))}
          </div>
        </SectionCard>

        <SectionCard
          id="home-steps"
          icon={ListOrdered}
          title={copy.bookingStepsLabel}
          body={copy.home.stepsBody}
          count={draft.sections.steps.length}
          countLabel={copy.stepsLabel}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField
              label={copy.home.eyebrowLabel}
              value={stepsMeta.eyebrow}
              onChange={(value) => updateStepsMeta({ eyebrow: value })}
              maxLength={200}
            />
            <TextField
              label={copy.home.headingLabel}
              value={stepsMeta.heading}
              onChange={(value) => updateStepsMeta({ heading: value })}
              maxLength={300}
              required
            />
            <TextField
              label={copy.home.accentLabel}
              value={stepsMeta.accent}
              onChange={(value) => updateStepsMeta({ accent: value })}
              maxLength={50}
            />
            <TextField
              label={copy.home.ctaLabel}
              value={stepsMeta.ctaLabel}
              onChange={(value) => updateStepsMeta({ ctaLabel: value })}
              maxLength={100}
            />
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[12px] font-extrabold uppercase tracking-[0.12em] text-white/45">
              {copy.home.stepsListLabel}
            </h3>
            <AddButton label={copy.home.addStepLabel} onClick={addStep} copy={copy} />
          </div>
          <div className="mt-2 space-y-2">
            {draft.sections.steps.map((step, index) => (
              <div key={step.id} className="rounded-2xl bg-black/20 p-3 ring-1 ring-white/[0.06]">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[9px] font-extrabold uppercase tracking-[0.12em] text-white/30">
                    {copy.home.stepLabel} {String(index + 1).padStart(2, '0')}
                  </p>
                  <ItemActions
                    label={copy.home.stepLabel}
                    index={index}
                    total={draft.sections.steps.length}
                    onMove={(delta) => moveStep(index, delta)}
                    onRemove={() => removeStep(index)}
                    copy={copy}
                  />
                </div>
                <div className="mt-2 grid gap-2">
                  <TextField
                    label={copy.home.headingLabel}
                    value={step.heading}
                    onChange={(value) => updateStep(index, { heading: value })}
                    maxLength={200}
                    required
                  />
                  <TextAreaField
                    label={copy.home.bodyLabel}
                    value={step.body}
                    onChange={(value) => updateStep(index, { body: value })}
                    maxLength={1000}
                    rows={2}
                  />
                </div>
              </div>
            ))}
          </div>
          <div className="mt-4 rounded-2xl bg-black/20 p-3 ring-1 ring-white/[0.06]">
            <h3 className="text-[12px] font-extrabold uppercase tracking-[0.12em] text-white/45">
              {copy.home.visitCardLabel}
            </h3>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              <TextField
                label={copy.home.headingLabel}
                value={visit.heading}
                onChange={(value) => updateVisit({ heading: value })}
                maxLength={300}
              />
              <TextField
                label={copy.home.ctaLabel}
                value={visit.enquiryCtaLabel}
                onChange={(value) => updateVisit({ enquiryCtaLabel: value })}
                maxLength={100}
              />
              <div className="sm:col-span-2">
                <TextAreaField
                  label={copy.home.bodyLabel}
                  value={visit.body}
                  onChange={(value) => updateVisit({ body: value })}
                  maxLength={2000}
                  rows={2}
                />
              </div>
            </div>
          </div>
        </SectionCard>

        <SectionCard
          id="home-testimonials"
          icon={MessageSquareQuote}
          title={copy.testimonialsLabel}
          body={copy.home.testimonialsBody}
          count={draft.testimonials.length}
          countLabel={copy.testimonialsLabel}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField
              label={copy.home.headingLabel}
              value={testimonialsMeta.heading}
              onChange={(value) => updateTestimonialsMeta({ heading: value })}
              maxLength={300}
            />
            <TextField
              label={copy.home.mentionLabel}
              value={testimonialsMeta.mention}
              onChange={(value) => updateTestimonialsMeta({ mention: value })}
              maxLength={100}
            />
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[12px] font-extrabold uppercase tracking-[0.12em] text-white/45">
              {copy.home.quoteLabel}
            </h3>
            <AddButton
              label={copy.home.addTestimonialLabel}
              onClick={addTestimonial}
              disabled={draft.testimonials.length >= 100}
              copy={copy}
            />
          </div>
          <div className="mt-2 space-y-2">
            {draft.testimonials.length === 0 && (
              <p className="rounded-2xl bg-black/20 px-3 py-4 text-[11px] font-semibold text-white/30 ring-1 ring-white/[0.06]">
                {copy.home.noItemsLabel}
              </p>
            )}
            {draft.testimonials.map((testimonial, index) => (
              <div key={testimonial.id} className="rounded-2xl bg-black/20 p-3 ring-1 ring-white/[0.06]">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[9px] font-extrabold uppercase tracking-[0.12em] text-white/30">
                    {copy.home.testimonialLabel} {String(index + 1).padStart(2, '0')}
                  </p>
                  <ItemActions
                    label={copy.home.testimonialLabel}
                    index={index}
                    total={draft.testimonials.length}
                    onMove={(delta) => moveTestimonial(index, delta)}
                    onRemove={() => removeTestimonial(index)}
                    copy={copy}
                  />
                </div>
                <div className="mt-2 grid gap-2">
                  <TextAreaField
                    label={copy.home.quoteLabel}
                    value={testimonial.quote}
                    onChange={(value) => updateTestimonial(index, { quote: value })}
                    maxLength={500}
                    rows={3}
                    required
                    hint={copy.home.quoteLimitLabel}
                  />
                  <div className="grid gap-2 sm:grid-cols-2">
                    <TextField
                      label={copy.home.nameLabel}
                      value={testimonial.name}
                      onChange={(value) => updateTestimonial(index, { name: value })}
                      maxLength={100}
                      required
                    />
                    <TextField
                      label={copy.home.handleLabel}
                      value={testimonial.handle}
                      onChange={(value) => updateTestimonial(index, { handle: value })}
                      maxLength={100}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </SectionCard>

        <SectionCard
          id="home-first-visit"
          icon={Compass}
          title={copy.firstVisitLabel}
          body={copy.home.firstVisitBody}
          count={firstVisit.points.length}
          countLabel={copy.home.pointsLabel}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField
              label={copy.home.eyebrowLabel}
              value={firstVisit.eyebrow}
              onChange={(value) => updateFirstVisit({ eyebrow: value })}
              maxLength={200}
            />
            <TextField
              label={copy.home.headingLabel}
              value={firstVisit.heading}
              onChange={(value) => updateFirstVisit({ heading: value })}
              maxLength={300}
              required
            />
            <TextField
              label={copy.home.accentLabel}
              value={firstVisit.accent}
              onChange={(value) => updateFirstVisit({ accent: value })}
              maxLength={50}
            />
            <TextField
              label={copy.home.ctaLabel}
              value={firstVisit.ctaLabel}
              onChange={(value) => updateFirstVisit({ ctaLabel: value })}
              maxLength={100}
            />
            <div className="sm:col-span-2">
              <TextAreaField
                label={copy.home.bodyLabel}
                value={firstVisit.body}
                onChange={(value) => updateFirstVisit({ body: value })}
                maxLength={1000}
                rows={2}
              />
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[12px] font-extrabold uppercase tracking-[0.12em] text-white/45">
              {copy.home.pointsLabel}
            </h3>
            <AddButton label={copy.home.addPointLabel} onClick={addVisitPoint} copy={copy} />
          </div>
          <div className="mt-2 space-y-2">
            {firstVisit.points.map((point, index) => (
              <div key={point.id} className="rounded-2xl bg-black/20 p-3 ring-1 ring-white/[0.06]">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[9px] font-extrabold uppercase tracking-[0.12em] text-white/30">
                    {copy.home.pointLabel} {String(index + 1).padStart(2, '0')}
                  </p>
                  <ItemActions
                    label={copy.home.pointLabel}
                    index={index}
                    total={firstVisit.points.length}
                    onMove={(delta) => moveVisitPoint(index, delta)}
                    onRemove={() => removeVisitPoint(index)}
                    copy={copy}
                  />
                </div>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  <TextField
                    label={copy.home.headingLabel}
                    value={point.heading}
                    onChange={(value) => updateVisitPoint(index, { heading: value })}
                    maxLength={200}
                    required
                  />
                  <TextField
                    label={copy.home.accentLabel}
                    value={point.accent}
                    onChange={(value) => updateVisitPoint(index, { accent: value })}
                    maxLength={50}
                  />
                  <div className="sm:col-span-2">
                    <TextAreaField
                      label={copy.home.bodyLabel}
                      value={point.body}
                      onChange={(value) => updateVisitPoint(index, { body: value })}
                      maxLength={1000}
                      rows={2}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <ImageField
                      label={copy.home.imageLabel}
                      value={point.image}
                      onChange={(value) => updateVisitPoint(index, { image: value })}
                      onUpload={(file) =>
                        void uploadImage(file, `visit-${point.id}`, 'home-visit-image', (url) =>
                          updateVisitPoint(index, { image: url }),
                        )
                      }
                      uploading={uploadingKey === `visit-${point.id}`}
                      disabled={Boolean(uploadingKey) && uploadingKey !== `visit-${point.id}`}
                      copy={copy}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </SectionCard>

        <SectionCard
          id="home-closer"
          icon={Flag}
          title={copy.closerLabel}
          body={copy.home.closerBody}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField
              label={copy.home.headingLabel}
              value={closer.heading}
              onChange={(value) => updateCloser({ heading: value })}
              maxLength={300}
              required
            />
            <TextField
              label={copy.home.ctaLabel}
              value={closer.ctaLabel}
              onChange={(value) => updateCloser({ ctaLabel: value })}
              maxLength={100}
            />
            <div className="sm:col-span-2">
              <TextAreaField
                label={copy.home.bodyLabel}
                value={closer.body}
                onChange={(value) => updateCloser({ body: value })}
                maxLength={1000}
                rows={2}
              />
            </div>
          </div>
        </SectionCard>

        {error && (
          <p role="alert" className="rounded-2xl bg-red/10 px-4 py-3 text-[12px] font-bold text-red-200 ring-1 ring-red/30">
            {error}
          </p>
        )}

        <div className="sticky bottom-4 z-20 flex flex-wrap items-center justify-between gap-3 rounded-[22px] border border-white/10 bg-elevated/95 p-3 shadow-[0_18px_60px_rgba(0,0,0,0.55)] ring-1 ring-white/[0.04] backdrop-blur">
          <p className="px-1 text-[10px] font-extrabold uppercase tracking-[0.1em] text-white/35">
            {dirty ? copy.home.unsavedLabel : copy.home.cleanLabel}
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              suppressHydrationWarning
              type="button"
              onClick={reset}
              disabled={!dirty || busy}
              className={`${actionClass} text-white/60 ring-white/10 hover:bg-white/[0.05] hover:text-white`}
            >
              <RotateCcw aria-hidden className="h-3.5 w-3.5" />
              {copy.home.resetLabel}
            </button>
            <button
              suppressHydrationWarning
              type="submit"
              disabled={!dirty || busy || Boolean(uploadingKey)}
              className={`${actionClass} bg-red text-white ring-red/40 hover:brightness-110`}
            >
              {busy ? <Loader2 aria-hidden className="h-3.5 w-3.5 animate-spin" /> : <Save aria-hidden className="h-3.5 w-3.5" />}
              {busy ? copy.home.savingLabel : copy.home.saveLabel}
            </button>
          </div>
        </div>
      </form>

      <aside className="space-y-4 xl:sticky xl:top-6">
        <section className="overflow-hidden rounded-[26px] border border-white/[0.08] bg-white/[0.02] p-4 ring-1 ring-white/[0.03] sm:p-5">
          <div className="flex items-center gap-2">
            <Sparkles aria-hidden className="h-4 w-4 text-sky-200/70" />
            <div>
              <h2 className="text-lg font-extrabold tracking-tight text-white">{copy.previewHeading}</h2>
              <p className="mt-0.5 text-[11px] font-semibold text-white/40">{copy.previewBody}</p>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap gap-1">
            {[
              ['#home-hero', copy.heroLabel],
              ['#home-experience', copy.experienceLabel],
              ['#home-steps', copy.bookingStepsLabel],
              ['#home-testimonials', copy.testimonialsLabel],
              ['#home-first-visit', copy.firstVisitLabel],
              ['#home-closer', copy.closerLabel],
            ].map(([href, label]) => (
              <a
                key={href}
                href={href}
                className="rounded-full bg-white/[0.04] px-2 py-1 text-[8px] font-extrabold text-white/45 ring-1 ring-white/10 transition-colors hover:bg-white/[0.08] hover:text-white"
              >
                {label}
              </a>
            ))}
          </div>

          <div className="mt-3 max-h-[calc(100vh-14rem)] min-h-[320px] space-y-2 overflow-y-auto pr-1">
            <MiniSection label={copy.heroLabel}>
              <div data-keep-dark className="relative overflow-hidden rounded-xl bg-gradient-to-br from-[#16295e] via-[#0B1F4D] to-canvas p-3">
                {hero.slides[0]?.poster && (
                  <AssetImage
                    src={hero.slides[0].poster}
                    alt=""
                    aria-hidden
                    baseWidth={640}
                    quality={70}
                    className="absolute inset-0 h-full w-full object-cover opacity-25"
                  />
                )}
                <div className="relative">
                  <p className="text-[7px] font-extrabold uppercase tracking-[0.18em] text-blue-200/70">
                    {hero.eyebrow}
                  </p>
                  <p className="mt-1 text-[15px] font-black leading-tight tracking-tight text-white">
                    {hero.pre} <span className="text-red">{firstAccent}</span> {hero.post}
                  </p>
                  <p className="mt-1 line-clamp-2 text-[9px] font-semibold leading-relaxed text-white/60">
                    {hero.subheading}
                  </p>
                  <span className="mt-2 inline-block rounded-full bg-blue px-2.5 py-1 text-[8px] font-bold text-white">
                    {hero.ctaLabel}
                  </span>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {hero.slides.map((slide) => (
                      <span
                        key={slide.id}
                        className="max-w-[100px] truncate rounded-full bg-white/[0.06] px-1.5 py-0.5 text-[7px] font-bold text-white/55 ring-1 ring-white/10"
                      >
                        {slide.caption}
                      </span>
                    ))}
                  </div>
                  <p className="mt-1 text-[7px] font-semibold tabular-nums text-white/30">
                    {hero.slideSeconds}s Â· {hero.slides.length} {copy.slidesLabel}
                  </p>
                </div>
              </div>
            </MiniSection>

            <MiniSection label={copy.experienceLabel}>
              <div className="flex gap-2">
                <span className="h-[84px] w-[64px] shrink-0 overflow-hidden rounded-lg bg-white/[0.04]">
                  {experience.image ? (
                    <AssetImage
                      src={experience.image}
                      alt=""
                      aria-hidden
                      baseWidth={160}
                      quality={70}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span
                      aria-hidden
                      data-keep-dark
                      className="block h-full w-full bg-[linear-gradient(150deg,#1F3A93_0%,#0B1F4D_60%,#060f28_100%)]"
                    />
                  )}
                </span>
                <div className="min-w-0">
                  <p className="text-[7px] font-extrabold uppercase tracking-[0.16em] text-blue-200/60">
                    {experience.eyebrow}
                  </p>
                  <p className="mt-0.5 text-[11px] font-extrabold leading-tight text-white">
                    <AccentLine text={experience.heading} accent={experience.accent} />
                  </p>
                  <p className="mt-1 line-clamp-3 text-[8px] font-semibold leading-relaxed text-white/55">
                    {experience.body}
                  </p>
                  <ul className="mt-1 space-y-0.5">
                    {experience.points.slice(0, 3).map((point, index) => (
                      <li key={`preview-experience-${index}`} className="truncate text-[7px] font-semibold text-white/55">
                        â€¢ {point}
                      </li>
                    ))}
                  </ul>
                  <span className="text-[7px] font-bold text-blue-200">{experience.ctaLabel}</span>
                </div>
              </div>
            </MiniSection>

            <MiniSection label={copy.bookingStepsLabel}>
              <div className="flex items-end justify-between gap-2">
                <p className="text-[11px] font-extrabold leading-tight text-white">
                  <AccentLine text={stepsMeta.heading} accent={stepsMeta.accent} />
                </p>
                <span className="shrink-0 text-[7px] font-bold text-blue-200">{stepsMeta.ctaLabel}</span>
              </div>
              <div className="mt-1.5 grid grid-cols-2 gap-1">
                {draft.sections.steps.map((step, index) => (
                  <div key={step.id} className="rounded-lg bg-white/[0.04] p-1.5 ring-1 ring-white/10">
                    <span className="text-[7px] font-extrabold text-red-200">{index + 1}</span>
                    <p className="truncate text-[8px] font-bold text-white/80">{step.heading}</p>
                    <p className="line-clamp-2 text-[7px] font-semibold leading-snug text-white/40">{step.body}</p>
                  </div>
                ))}
                <div data-keep-dark className="rounded-lg bg-gradient-to-br from-blue to-[#0B1F4D] p-1.5 ring-1 ring-white/15">
                  <p className="truncate text-[8px] font-bold text-white">{visit.heading}</p>
                  <p className="line-clamp-2 text-[7px] font-semibold leading-snug text-white/60">{visit.body}</p>
                  <span className="mt-1 inline-block rounded-full bg-white px-1.5 py-0.5 text-[6px] font-bold text-navy">
                    {visit.enquiryCtaLabel}
                  </span>
                </div>
              </div>
            </MiniSection>

            <MiniSection label={copy.testimonialsLabel}>
              <p className="text-[11px] font-extrabold leading-tight text-white">{testimonialsMeta.heading}</p>
              <p className="text-[7px] font-semibold text-white/30">{testimonialsMeta.mention}</p>
              <div className="mt-1 space-y-1">
                {draft.testimonials.length === 0 && (
                  <p className="text-[7px] font-semibold text-white/25">{copy.home.noItemsLabel}</p>
                )}
                {draft.testimonials.slice(0, 2).map((testimonial) => (
                  <blockquote
                    key={testimonial.id}
                    className="rounded-lg bg-white/[0.04] p-1.5 text-[7px] font-semibold leading-snug text-white/60 ring-1 ring-white/10"
                  >
                    â€œ{testimonial.quote}â€
                    <span className="mt-0.5 block text-[6px] font-bold uppercase tracking-[0.08em] text-white/30">
                      {testimonial.name}
                      {testimonial.handle ? ` Â· ${testimonial.handle}` : ''}
                    </span>
                  </blockquote>
                ))}
              </div>
            </MiniSection>

            <MiniSection label={copy.firstVisitLabel}>
              <p className="text-[7px] font-extrabold uppercase tracking-[0.16em] text-blue-200/60">
                {firstVisit.eyebrow}
              </p>
              <p className="mt-0.5 text-[11px] font-extrabold leading-tight text-white">
                <AccentLine text={firstVisit.heading} accent={firstVisit.accent} />
              </p>
              <p className="mt-1 line-clamp-2 text-[8px] font-semibold leading-relaxed text-white/55">
                {firstVisit.body}
              </p>
              {firstVisit.points[0] && (
                <div className="mt-1.5 flex gap-1.5 rounded-lg bg-white/[0.04] p-1.5 ring-1 ring-white/10">
                  <span data-keep-dark className="h-14 w-11 shrink-0 overflow-hidden rounded-md bg-[#0B1F4D]">
                    {firstVisit.points[0].image ? (
                      <AssetImage
                        src={firstVisit.points[0].image}
                        alt=""
                        aria-hidden
                        baseWidth={128}
                        quality={70}
                        className="h-full w-full object-cover"
                      />
                    ) : null}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-[8px] font-bold text-white/80">{firstVisit.points[0].heading}</p>
                    <p className="line-clamp-2 text-[7px] font-semibold leading-snug text-white/40">
                      {firstVisit.points[0].body}
                    </p>
                  </div>
                </div>
              )}
              <p className="mt-1 text-[7px] font-semibold text-white/30">
                {firstVisit.points.length} {copy.home.pointsLabel} Â· {firstVisit.ctaLabel}
              </p>
            </MiniSection>

            <MiniSection label={copy.closerLabel}>
              <div className="rounded-xl bg-gradient-to-r from-blue/30 via-white/[0.04] to-red/20 p-2 ring-1 ring-white/10">
                <p className="text-[11px] font-extrabold leading-tight text-white">{closer.heading}</p>
                <p className="mt-0.5 text-[8px] font-semibold leading-snug text-white/55">{closer.body}</p>
                <span className="mt-1 inline-block rounded-full bg-red px-2 py-0.5 text-[7px] font-bold text-white">
                  {closer.ctaLabel}
                </span>
              </div>
            </MiniSection>
          </div>
        </section>
      </aside>
    </div>
  )
}


