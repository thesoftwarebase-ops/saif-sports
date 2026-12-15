'use client'

import { useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import {
  ChevronDown,
  Flag,
  Info,
  Loader2,
  MessageCircle,
  Play,
  RotateCcw,
  Save,
  Sparkles,
  UserRound,
} from 'lucide-react'
import { authedFetch } from '@/components/lib/authed-fetch'
import { toast } from '@/components/ui/toaster'
import { AssetImage } from '@/components/ui/asset-image'
import { videoPoster } from '@/lib/asset-url.js'
import {
  AccentLine,
  AddButton,
  ImageField,
  ItemActions,
  MAX_IMAGE_BYTES,
  MAX_VIDEO_BYTES,
  MiniSection,
  SectionCard,
  TextAreaField,
  TextField,
  VideoUploadButton,
  isImageFile,
  isVideoFile,
  type HomeConfigCopy,
} from '@/components/super-admin/home-config-editor'

export interface AboutSlide {
  id: string
  caption: string
  accent: string
  image: string
}

export interface AboutHero {
  eyebrow: string
  pre: string
  post: string
  subheading: string
  slideSeconds: number
  slides: AboutSlide[]
}

export interface AboutVideo {
  eyebrow: string
  heading: string
  accent: string
  body: string
  points: string[]
  video: { src: string }
  videoLabel: string
  playLabel: string
  pauseLabel: string
  muteLabel: string
  unmuteLabel: string
  seekLabel: string
}

export interface AboutOwner {
  eyebrow: string
  quote: string
  name: string
  image: string
  imageAlt: string
}

export interface AboutFaqItem {
  id: string
  q: string
  a: string
}

export interface AboutFaq {
  eyebrow: string
  heading: string
  accent: string
  items: AboutFaqItem[]
}

export interface AboutCloser {
  heading: string
  body: string
  ctaLabel: string
}

export interface AboutLabels {
  carouselLabel: string
  slidesLabel: string
  showLabel: string
  prevLabel: string
  nextLabel: string
}

export interface AboutConfig {
  hero: AboutHero
  video: AboutVideo
  owner: AboutOwner
  faq: AboutFaq
  closer: AboutCloser
  labels: AboutLabels
}

type AboutCopyKey =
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
  | 'videoBody'
  | 'ownerBody'
  | 'faqBody'
  | 'closerBody'
  | 'imageAltLabel'
  | 'videoSrcLabel'
  | 'videoLabelLabel'
  | 'carouselLabelLabel'
  | 'slidesLabelLabel'
  | 'showLabelLabel'
  | 'previousLabel'
  | 'nextLabel'
  | 'playLabel'
  | 'pauseLabel'
  | 'muteLabel'
  | 'unmuteLabel'
  | 'seekLabel'
  | 'faqLabel'
  | 'questionLabel'
  | 'answerLabel'
  | 'addFaqLabel'

export interface AboutConfigCopy extends HomeConfigCopy {
  videoLabel: string
  ownerLabel: string
  faqsLabel: string
  about: Record<AboutCopyKey, string>
}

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

export function AboutConfigEditor({ initial, copy }: { initial: AboutConfig; copy: AboutConfigCopy }) {
  const router = useRouter()
  const [draft, setDraft] = useState<AboutConfig>(() => clone(initial))
  const [saved, setSaved] = useState<AboutConfig>(() => clone(initial))
  const [busy, setBusy] = useState(false)
  const [uploadingKey, setUploadingKey] = useState<string | null>(null)
  const [error, setError] = useState('')
  const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(saved), [draft, saved])

  const updateHero = (patch: Partial<AboutHero>) =>
    setDraft((current) => ({ ...current, hero: { ...current.hero, ...patch } }))
  const updateLabels = (patch: Partial<AboutLabels>) =>
    setDraft((current) => ({ ...current, labels: { ...current.labels, ...patch } }))
  const updateVideo = (patch: Partial<AboutVideo>) =>
    setDraft((current) => ({ ...current, video: { ...current.video, ...patch } }))
  const updateOwner = (patch: Partial<AboutOwner>) =>
    setDraft((current) => ({ ...current, owner: { ...current.owner, ...patch } }))
  const updateFaq = (patch: Partial<AboutFaq>) =>
    setDraft((current) => ({ ...current, faq: { ...current.faq, ...patch } }))
  const updateCloser = (patch: Partial<AboutCloser>) =>
    setDraft((current) => ({ ...current, closer: { ...current.closer, ...patch } }))

  const updateSlide = (index: number, patch: Partial<AboutSlide>) =>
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
      current.hero.slides.length >= 6
        ? current
        : {
            ...current,
            hero: {
              ...current.hero,
              slides: [
                ...current.hero.slides,
                { id: newId('about-slide'), caption: '', accent: '', image: '' },
              ],
            },
          },
    )

  const updatePoint = (index: number, value: string) =>
    setDraft((current) => ({
      ...current,
      video: {
        ...current.video,
        points: current.video.points.map((point, i) => (i === index ? value : point)),
      },
    }))
  const movePoint = (index: number, delta: number) =>
    setDraft((current) => ({
      ...current,
      video: { ...current.video, points: reorder(current.video.points, index, delta) },
    }))
  const removePoint = (index: number) =>
    setDraft((current) => ({
      ...current,
      video: { ...current.video, points: current.video.points.filter((_, i) => i !== index) },
    }))
  const addPoint = () =>
    setDraft((current) =>
      current.video.points.length >= 6
        ? current
        : { ...current, video: { ...current.video, points: [...current.video.points, ''] } },
    )

  const updateFaqItem = (index: number, patch: Partial<AboutFaqItem>) =>
    setDraft((current) => ({
      ...current,
      faq: {
        ...current.faq,
        items: current.faq.items.map((item, i) => (i === index ? { ...item, ...patch } : item)),
      },
    }))
  const moveFaqItem = (index: number, delta: number) =>
    setDraft((current) => ({
      ...current,
      faq: { ...current.faq, items: reorder(current.faq.items, index, delta) },
    }))
  const removeFaqItem = (index: number) =>
    setDraft((current) => ({
      ...current,
      faq: { ...current.faq, items: current.faq.items.filter((_, i) => i !== index) },
    }))
  const addFaqItem = () =>
    setDraft((current) =>
      current.faq.items.length >= 10
        ? current
        : {
            ...current,
            faq: {
              ...current.faq,
              items: [...current.faq.items, { id: newId('faq'), q: '', a: '' }],
            },
          },
    )

  const uploadImage = async (
    file: File,
    key: string,
    kind: 'about-hero-image' | 'about-owner-image',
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

  const uploadVideo = async (file: File, key: string, apply: (url: string) => void) => {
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
      form.append('kind', 'about-video')
      const res = await authedFetch('/api/super-admin/uploads', {
        method: 'POST',
        body: form,
        session: true,
        signal: AbortSignal.timeout(5 * 60 * 1000),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.url) {
        toast.show({ title: copy.home.uploadFailedLabel, body: copy.home.videoHint, tone: 'error' })
        return
      }
      apply(String(data.url))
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
      const res = await authedFetch('/api/super-admin/site-config/about', {
        method: 'PATCH',
        session: true,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(draft),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.config) {
        setError(copy.about.invalidLabel)
        toast.show({ title: copy.about.saveFailedLabel, body: copy.about.invalidLabel, tone: 'error' })
        return
      }
      const next = data.config as AboutConfig
      setDraft(clone(next))
      setSaved(clone(next))
      toast.show({ title: copy.about.savedTitle, body: copy.about.savedBody, tone: 'success' })
      router.refresh()
    } catch {
      setError(copy.about.saveFailedLabel)
      toast.show({ title: copy.about.saveFailedLabel, body: copy.about.invalidLabel, tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const hero = draft.hero
  const video = draft.video
  const owner = draft.owner
  const faq = draft.faq
  const closer = draft.closer
  const firstSlide = hero.slides[0]

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px] xl:items-start">
      <form onSubmit={save} className="min-w-0 space-y-4">
        <SectionCard
          id="about-hero"
          icon={Info}
          title={copy.heroLabel}
          body={copy.about.heroBody}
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
            <div className="sm:col-span-2">
              <TextAreaField
                label={copy.home.subheadingLabel}
                value={hero.subheading}
                onChange={(value) => updateHero({ subheading: value })}
                maxLength={300}
                rows={3}
                required
              />
            </div>
          </div>

          <details className="mt-4 rounded-2xl bg-black/20 ring-1 ring-white/[0.06]">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-3 text-[10px] font-extrabold uppercase tracking-[0.1em] text-white/45 [&::-webkit-details-marker]:hidden">
              <span className="flex items-center gap-2">
                <ChevronDown aria-hidden className="h-3.5 w-3.5" />
                {copy.labelsLabel}
              </span>
              <span className="text-[9px] font-semibold normal-case tracking-normal text-white/25">
                {copy.about.carouselLabelLabel}
              </span>
            </summary>
            <div className="grid gap-3 border-t border-white/[0.06] p-3 sm:grid-cols-2">
              <TextField
                label={copy.about.carouselLabelLabel}
                value={draft.labels.carouselLabel}
                onChange={(value) => updateLabels({ carouselLabel: value })}
                maxLength={100}
              />
              <TextField
                label={copy.about.slidesLabelLabel}
                value={draft.labels.slidesLabel}
                onChange={(value) => updateLabels({ slidesLabel: value })}
                maxLength={50}
              />
              <TextField
                label={copy.about.showLabelLabel}
                value={draft.labels.showLabel}
                onChange={(value) => updateLabels({ showLabel: value })}
                maxLength={50}
              />
              <TextField
                label={copy.about.previousLabel}
                value={draft.labels.prevLabel}
                onChange={(value) => updateLabels({ prevLabel: value })}
                maxLength={50}
              />
              <TextField
                label={copy.about.nextLabel}
                value={draft.labels.nextLabel}
                onChange={(value) => updateLabels({ nextLabel: value })}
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
              disabled={hero.slides.length >= 6}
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
                  <div className="sm:col-span-2">
                    <ImageField
                      label={copy.home.imageLabel}
                      value={slide.image || null}
                      onChange={(value) => updateSlide(index, { image: value ?? '' })}
                      onUpload={(file) =>
                        void uploadImage(file, `about-slide-${slide.id}`, 'about-hero-image', (url) =>
                          updateSlide(index, { image: url }),
                        )
                      }
                      uploading={uploadingKey === `about-slide-${slide.id}`}
                      disabled={Boolean(uploadingKey) && uploadingKey !== `about-slide-${slide.id}`}
                      required
                      copy={copy}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </SectionCard>

        <SectionCard
          id="about-video"
          icon={Play}
          title={copy.videoLabel}
          body={copy.about.videoBody}
          count={video.points.length}
          countLabel={copy.home.pointsLabel}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField
              label={copy.home.eyebrowLabel}
              value={video.eyebrow}
              onChange={(value) => updateVideo({ eyebrow: value })}
              maxLength={200}
            />
            <TextField
              label={copy.home.headingLabel}
              value={video.heading}
              onChange={(value) => updateVideo({ heading: value })}
              maxLength={300}
              required
            />
            <TextField
              label={copy.home.accentLabel}
              value={video.accent}
              onChange={(value) => updateVideo({ accent: value })}
              maxLength={50}
            />
            <TextField
              label={copy.about.videoSrcLabel}
              value={video.video.src}
              onChange={(value) => updateVideo({ video: { src: value } })}
              required
            />
            <div className="sm:col-span-2">
              <TextAreaField
                label={copy.home.bodyLabel}
                value={video.body}
                onChange={(value) => updateVideo({ body: value })}
                maxLength={1000}
                rows={3}
              />
            </div>
          </div>
          <div className="mt-3">
            <VideoUploadButton
              onUpload={(file) =>
                void uploadVideo(file, 'about-video', (url) => updateVideo({ video: { src: url } }))
              }
              uploading={uploadingKey === 'about-video'}
              disabled={Boolean(uploadingKey) && uploadingKey !== 'about-video'}
              copy={copy}
            />
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <TextField
              label={copy.about.videoLabelLabel}
              value={video.videoLabel}
              onChange={(value) => updateVideo({ videoLabel: value })}
              maxLength={100}
            />
          </div>
          <details className="mt-4 rounded-2xl bg-black/20 ring-1 ring-white/[0.06]">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-3 text-[10px] font-extrabold uppercase tracking-[0.1em] text-white/45 [&::-webkit-details-marker]:hidden">
              <span className="flex items-center gap-2">
                <ChevronDown aria-hidden className="h-3.5 w-3.5" />
                {copy.labelsLabel}
              </span>
              <span className="text-[9px] font-semibold normal-case tracking-normal text-white/25">
                {copy.about.playLabel} / {copy.about.pauseLabel}
              </span>
            </summary>
            <div className="grid gap-3 border-t border-white/[0.06] p-3 sm:grid-cols-2">
              <TextField
                label={copy.about.playLabel}
                value={video.playLabel}
                onChange={(value) => updateVideo({ playLabel: value })}
                maxLength={50}
              />
              <TextField
                label={copy.about.pauseLabel}
                value={video.pauseLabel}
                onChange={(value) => updateVideo({ pauseLabel: value })}
                maxLength={50}
              />
              <TextField
                label={copy.about.muteLabel}
                value={video.muteLabel}
                onChange={(value) => updateVideo({ muteLabel: value })}
                maxLength={50}
              />
              <TextField
                label={copy.about.unmuteLabel}
                value={video.unmuteLabel}
                onChange={(value) => updateVideo({ unmuteLabel: value })}
                maxLength={50}
              />
              <TextField
                label={copy.about.seekLabel}
                value={video.seekLabel}
                onChange={(value) => updateVideo({ seekLabel: value })}
                maxLength={50}
              />
            </div>
          </details>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[12px] font-extrabold uppercase tracking-[0.12em] text-white/45">
              {copy.home.pointsLabel}
            </h3>
            <AddButton
              label={copy.home.addPointLabel}
              onClick={addPoint}
              disabled={video.points.length >= 6}
              copy={copy}
            />
          </div>
          <div className="mt-2 space-y-2">
            {video.points.map((point, index) => (
              <div
                key={`about-video-point-${index}`}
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
                  className="min-h-[38px] w-full rounded-xl bg-black/30 px-3 text-[13px] font-bold text-white ring-1 ring-white/10 transition-all placeholder:font-normal placeholder:text-white/25 focus:bg-black/40 focus:outline-none focus:ring-2 focus:ring-red"
                />
                <ItemActions
                  label={copy.home.pointLabel}
                  index={index}
                  total={video.points.length}
                  onMove={(delta) => movePoint(index, delta)}
                  onRemove={() => removePoint(index)}
                  removeDisabled={video.points.length === 1}
                  copy={copy}
                />
              </div>
            ))}
          </div>
        </SectionCard>

        <SectionCard
          id="about-owner"
          icon={UserRound}
          title={copy.ownerLabel}
          body={copy.about.ownerBody}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField
              label={copy.home.eyebrowLabel}
              value={owner.eyebrow}
              onChange={(value) => updateOwner({ eyebrow: value })}
              maxLength={200}
            />
            <TextField
              label={copy.home.nameLabel}
              value={owner.name}
              onChange={(value) => updateOwner({ name: value })}
              maxLength={100}
              required
            />
            <div className="sm:col-span-2">
              <TextAreaField
                label={copy.home.quoteLabel}
                value={owner.quote}
                onChange={(value) => updateOwner({ quote: value })}
                maxLength={2000}
                rows={4}
                required
              />
            </div>
            <TextField
              label={copy.about.imageAltLabel}
              value={owner.imageAlt}
              onChange={(value) => updateOwner({ imageAlt: value })}
              maxLength={200}
            />
          </div>
          <div className="mt-3">
            <ImageField
              label={copy.home.imageLabel}
              value={owner.image || null}
              onChange={(value) => updateOwner({ image: value ?? '' })}
              onUpload={(file) =>
                void uploadImage(file, 'about-owner-image', 'about-owner-image', (url) =>
                  updateOwner({ image: url }),
                )
              }
              uploading={uploadingKey === 'about-owner-image'}
              disabled={Boolean(uploadingKey) && uploadingKey !== 'about-owner-image'}
              required
              copy={copy}
            />
          </div>
        </SectionCard>

        <SectionCard
          id="about-faq"
          icon={MessageCircle}
          title={copy.faqsLabel}
          body={copy.about.faqBody}
          count={faq.items.length}
          countLabel={copy.faqsLabel}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField
              label={copy.home.eyebrowLabel}
              value={faq.eyebrow}
              onChange={(value) => updateFaq({ eyebrow: value })}
              maxLength={200}
            />
            <TextField
              label={copy.home.headingLabel}
              value={faq.heading}
              onChange={(value) => updateFaq({ heading: value })}
              maxLength={300}
              required
            />
            <TextField
              label={copy.home.accentLabel}
              value={faq.accent}
              onChange={(value) => updateFaq({ accent: value })}
              maxLength={50}
            />
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[12px] font-extrabold uppercase tracking-[0.12em] text-white/45">
              {copy.about.faqLabel}
            </h3>
            <AddButton
              label={copy.about.addFaqLabel}
              onClick={addFaqItem}
              disabled={faq.items.length >= 10}
              copy={copy}
            />
          </div>
          <div className="mt-2 space-y-2">
            {faq.items.map((item, index) => (
              <div key={item.id} className="rounded-2xl bg-black/20 p-3 ring-1 ring-white/[0.06]">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[9px] font-extrabold uppercase tracking-[0.12em] text-white/30">
                    {copy.about.faqLabel} {String(index + 1).padStart(2, '0')}
                  </p>
                  <ItemActions
                    label={copy.about.faqLabel}
                    index={index}
                    total={faq.items.length}
                    onMove={(delta) => moveFaqItem(index, delta)}
                    onRemove={() => removeFaqItem(index)}
                    removeDisabled={faq.items.length === 1}
                    copy={copy}
                  />
                </div>
                <div className="mt-2 grid gap-2">
                  <TextField
                    label={copy.about.questionLabel}
                    value={item.q}
                    onChange={(value) => updateFaqItem(index, { q: value })}
                    maxLength={300}
                    required
                  />
                  <TextAreaField
                    label={copy.about.answerLabel}
                    value={item.a}
                    onChange={(value) => updateFaqItem(index, { a: value })}
                    maxLength={2000}
                    rows={3}
                  />
                </div>
              </div>
            ))}
          </div>
        </SectionCard>

        <SectionCard
          id="about-closer"
          icon={Flag}
          title={copy.closerLabel}
          body={copy.about.closerBody}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField
              label={copy.home.headingLabel}
              value={closer.heading}
              onChange={(value) => updateCloser({ heading: value })}
              maxLength={200}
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
                maxLength={500}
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
            {dirty ? copy.about.unsavedLabel : copy.about.cleanLabel}
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              suppressHydrationWarning
              type="button"
              onClick={reset}
              disabled={!dirty || busy}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3 text-[11px] font-extrabold text-white/60 ring-1 ring-white/10 transition-all hover:bg-white/[0.05] hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
            >
              <RotateCcw aria-hidden className="h-3.5 w-3.5" />
              {copy.about.resetLabel}
            </button>
            <button
              suppressHydrationWarning
              type="submit"
              disabled={!dirty || busy || Boolean(uploadingKey)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-red px-3 text-[11px] font-extrabold text-white ring-1 ring-red/40 transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {busy ? <Loader2 aria-hidden className="h-3.5 w-3.5 animate-spin" /> : <Save aria-hidden className="h-3.5 w-3.5" />}
              {busy ? copy.about.savingLabel : copy.about.saveLabel}
            </button>
          </div>
        </div>
      </form>

      <aside className="space-y-4 xl:sticky xl:top-6">
        <section className="overflow-hidden rounded-[26px] border border-white/[0.08] bg-white/[0.02] p-4 ring-1 ring-white/[0.03] sm:p-5">
          <div className="flex items-center gap-2">
            <Sparkles aria-hidden className="h-4 w-4 text-amber-200/70" />
            <div>
              <h2 className="text-lg font-extrabold tracking-tight text-white">{copy.previewHeading}</h2>
              <p className="mt-0.5 text-[11px] font-semibold text-white/40">{copy.previewBody}</p>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-1">
            {[
              ['#about-hero', copy.heroLabel],
              ['#about-video', copy.videoLabel],
              ['#about-owner', copy.ownerLabel],
              ['#about-faq', copy.faqsLabel],
              ['#about-closer', copy.closerLabel],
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
                {firstSlide?.image && (
                  <AssetImage
                    src={firstSlide.image}
                    alt=""
                    aria-hidden
                    baseWidth={640}
                    quality={70}
                    className="absolute inset-0 h-full w-full object-cover opacity-30"
                  />
                )}
                <div className="relative">
                  <p className="text-[7px] font-extrabold uppercase tracking-[0.18em] text-amber-200/70">{hero.eyebrow}</p>
                  <p className="mt-1 text-[15px] font-black leading-tight tracking-tight text-white">
                    {hero.pre} <span className="text-red">{firstSlide?.accent ?? ''}</span> {hero.post}
                  </p>
                  <p className="mt-1 line-clamp-2 text-[9px] font-semibold leading-relaxed text-white/60">{hero.subheading}</p>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {hero.slides.map((slide) => (
                      <span key={slide.id} className="max-w-[100px] truncate rounded-full bg-white/[0.06] px-1.5 py-0.5 text-[7px] font-bold text-white/55 ring-1 ring-white/10">
                        {slide.caption}
                      </span>
                    ))}
                  </div>
                  <p className="mt-1 text-[7px] font-semibold tabular-nums text-white/30">
                    {hero.slideSeconds}s · {hero.slides.length} {copy.slidesLabel}
                  </p>
                </div>
              </div>
            </MiniSection>

            <MiniSection label={copy.videoLabel}>
              <p className="text-[11px] font-extrabold leading-tight text-white">
                <AccentLine text={video.heading} accent={video.accent} />
              </p>
              <p className="mt-1 line-clamp-2 text-[8px] font-semibold leading-relaxed text-white/55">{video.body}</p>
              {video.video.src ? (
                <video
                  controls
                  preload="none"
                  poster={videoPoster(video.video.src, { width: 480 })}
                  src={video.video.src}
                  className="mt-2 max-h-32 w-full rounded-lg bg-black/40 ring-1 ring-white/10"
                />
              ) : null}
              <ul className="mt-1 space-y-0.5">
                {video.points.slice(0, 3).map((point, index) => (
                  <li key={`about-preview-point-${index}`} className="truncate text-[7px] font-semibold text-white/55">• {point}</li>
                ))}
              </ul>
            </MiniSection>

            <MiniSection label={copy.ownerLabel}>
              <div className="flex gap-2">
                <span data-keep-dark className="h-20 w-16 shrink-0 overflow-hidden rounded-lg bg-[#0B1F4D]">
                  {owner.image ? (
                    <AssetImage
                      src={owner.image}
                      alt=""
                      aria-hidden
                      baseWidth={160}
                      quality={70}
                      className="h-full w-full object-cover"
                    />
                  ) : null}
                </span>
                <div className="min-w-0">
                  <p className="text-[7px] font-extrabold uppercase tracking-[0.16em] text-amber-200/60">{owner.eyebrow}</p>
                  <p className="mt-1 line-clamp-3 text-[9px] font-semibold leading-snug text-white/65">“{owner.quote}”</p>
                  <p className="mt-1 text-[8px] font-bold text-white/40">{owner.name}</p>
                </div>
              </div>
            </MiniSection>

            <MiniSection label={copy.faqsLabel}>
              <p className="text-[11px] font-extrabold leading-tight text-white">
                <AccentLine text={faq.heading} accent={faq.accent} />
              </p>
              <div className="mt-1 space-y-1">
                {faq.items.slice(0, 2).map((item) => (
                  <div key={item.id} className="rounded-lg bg-white/[0.04] p-1.5 ring-1 ring-white/10">
                    <p className="line-clamp-2 text-[7px] font-bold text-white/70">{item.q}</p>
                    <p className="line-clamp-2 text-[7px] font-semibold leading-snug text-white/40">{item.a}</p>
                  </div>
                ))}
              </div>
            </MiniSection>

            <MiniSection label={copy.closerLabel}>
              <div className="rounded-xl bg-gradient-to-r from-amber-400/20 via-white/[0.04] to-blue/20 p-2 ring-1 ring-white/10">
                <p className="text-[11px] font-extrabold leading-tight text-white">{closer.heading}</p>
                <p className="mt-0.5 text-[8px] font-semibold leading-snug text-white/55">{closer.body}</p>
                <span className="mt-1 inline-block rounded-full bg-red px-2 py-0.5 text-[7px] font-bold text-white">{closer.ctaLabel}</span>
              </div>
            </MiniSection>
          </div>
        </section>
      </aside>
    </div>
  )
}
