'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import {
  ArrowDown,
  ArrowUp,
  CalendarDays,
  Flag,
  Images,
  Info,
  Layers,
  Loader2,
  Megaphone,
  Play,
  RotateCcw,
  Save,
  Sparkles,
  Upload,
  Video,
} from 'lucide-react'
import { authedFetch } from '@/components/lib/authed-fetch'
import { toast } from '@/components/ui/toaster'
import { AssetImage } from '@/components/ui/asset-image'
import {
  AddButton,
  ItemActions,
  MAX_IMAGE_BYTES,
  MAX_VIDEO_BYTES,
  MiniSection,
  SectionCard,
  TextAreaField,
  TextField,
  IMAGE_ACCEPT,
  VIDEO_ACCEPT,
  isImageFile,
  isVideoFile,
  type HomeConfigCopy,
} from '@/components/super-admin/home-config-editor'

export interface EventsVideo {
  id: string
  src: string
  caption: string
  duration: number
}

export interface EventsPhoto {
  image: string
  caption: string
}

export interface EventsItem {
  id: string
  name: string
  date: string
  details: string
  videos: EventsVideo[]
  photos: EventsPhoto[]
}

export interface EventsSectionData {
  id: string
  heading: string
  items: EventsItem[]
}

export interface EventsHire {
  heading: string
  body: string
  ctaLabel: string
}

export interface EventsGalleryLabels {
  closeLabel: string
  prevLabel: string
  nextLabel: string
  viewLabel: string
  videosLabel: string
  photosLabel: string
  playLabel: string
  videoLimitLabel: string
  prevVideoLabel: string
  nextVideoLabel: string
  prevEventLabel: string
  nextEventLabel: string
  secondsLabel: string
}

export interface EventsConfig {
  eyebrow: string
  heading: string
  subheading: string
  emptyLabel: string
  hire: EventsHire
  gallery: EventsGalleryLabels
  sections: EventsSectionData[]
  closer: EventsHire
}

export interface EventsMediaDefaults {
  videos: EventsVideo[]
  photos: EventsPhoto[]
}

type EventsCopyKey =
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
  | 'hireBody'
  | 'collectionsBody'
  | 'galleryBody'
  | 'closerBody'
  | 'eventBody'
  | 'videosBody'
  | 'photosBody'
  | 'addSectionLabel'
  | 'addEventLabel'
  | 'sectionLabel'
  | 'eventLabel'
  | 'eventNameLabel'
  | 'dateLabel'
  | 'detailsLabel'
  | 'emptyLabelLabel'
  | 'galleryLabelsHeading'
  | 'videosTabLabel'
  | 'photosTabLabel'
  | 'playLabel'
  | 'videoLimitLabel'
  | 'viewLabelLabel'
  | 'closeLabelLabel'
  | 'previousPhotoLabel'
  | 'nextPhotoLabel'
  | 'previousVideoLabel'
  | 'nextVideoLabel'
  | 'previousEventLabel'
  | 'nextEventLabel'
  | 'secondsLabel'
  | 'videoSourceLabel'
  | 'videoLengthLabel'
  | 'videoRetryLabel'
  | 'videoPendingLabel'
  | 'videoUnavailableLabel'
  | 'videoFailedLabel'
  | 'videoTooLongLabel'
  | 'videoMissingLabel'
  | 'videoHint'
  | 'addPhotoLabel'
  | 'photoMinimumLabel'
  | 'photoMaximumLabel'
  | 'videoCountLabel'
  | 'photoCountLabel'
  | 'assetsMaxLabel'
  | 'compressLabel'
  | 'compressOnLabel'
  | 'compressOffLabel'
  | 'compressHint'
  | 'uploadImagesLabel'
  | 'uploadImagesHint'
  | 'emptyPhotoLabel'
  | 'coverPhotoLabel'
  | 'clearPhotoLabel'
  | 'replacePhotoLabel'
  | 'imagesUploadedTitle'
  | 'imagesUploadedBody'
  | 'defaultPhotoCaption'
  | 'noSectionsLabel'
  | 'noEventsLabel'
  | 'addSectionFirstLabel'

export interface EventsConfigCopy extends HomeConfigCopy {
  eventsLabel: string
  collectionsLabel: string
  photosLabel: string
  videosLabel: string
  hireLabel: string
  events: Record<EventsCopyKey, string>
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

function newVideo() {
  return { id: newId('event-video'), src: '', caption: '', duration: 0 }
}

function newPhoto() {
  return { image: '', caption: '' }
}

function defaultVideos(defaults: EventsMediaDefaults): EventsVideo[] {
  return Array.from({ length: 3 }, (_, index) => {
    const source = defaults.videos.length
      ? defaults.videos[index % defaults.videos.length]
      : null
    return source ? { ...source, id: newId('event-video') } : newVideo()
  })
}

function defaultPhotos(defaults: EventsMediaDefaults, count: number): EventsPhoto[] {
  return Array.from({ length: count }, (_, index) => {
    const source = defaults.photos.length
      ? defaults.photos[index % defaults.photos.length]
      : null
    return source ? { ...source } : newPhoto()
  })
}

function newEvent(defaults: EventsMediaDefaults): EventsItem {
  return {
    id: newId('event'),
    name: '',
    date: '',
    details: '',
    videos: defaultVideos(defaults),
    photos: defaultPhotos(defaults, 6),
  }
}

function newSection(): EventsSectionData {
  return { id: newId('section'), heading: '', items: [] }
}

function formatLength(duration: number, suffix: string) {
  if (!(duration > 0)) return ''
  return `${(Math.round(duration * 10) / 10).toFixed(1)}${suffix}`
}

function captionFromFile(file: File, fallback: string) {
  const base = file.name
    .replace(/\.[^.]+$/, '')
    .replace(/[-_]+/g, ' ')
    .trim()
  return (base || fallback).slice(0, 300)
}

/**
 * Read a video's real duration before it is stored. Uploads are rejected when
 * they run longer than ten seconds; pasted URLs are checked the same way.
 * No server-side ffprobe is available, so the browser is the gate.
 */
function probeDuration(src: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video')
    video.preload = 'metadata'
    video.muted = true
    let settled = false
    let timer: ReturnType<typeof setTimeout>
    const finish = (work: () => void) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      video.removeAttribute('src')
      video.load()
      work()
    }
    timer = setTimeout(() => finish(() => reject(new Error('timeout'))), 15000)
    video.onloadedmetadata = () => {
      const duration = video.duration
      finish(() => {
        if (Number.isFinite(duration) && duration > 0) resolve(duration)
        else reject(new Error('no-duration'))
      })
    }
    video.onerror = () => finish(() => reject(new Error('load-failed')))
    video.src = src
  })
}

/* ------------------------------------------------------------------ */
/* VideoSlot — one of the event's three fixed reels                    */
/* ------------------------------------------------------------------ */

function VideoSlot({
  video,
  index,
  onChange,
  onMove,
  onUpload,
  uploading,
  disabled,
  secondsLabel,
  copy,
}: {
  video: EventsVideo
  index: number
  onChange: (patch: Partial<EventsVideo>) => void
  onMove: (delta: number) => void
  onUpload: (file: File) => void
  uploading: boolean
  disabled: boolean
  secondsLabel: string
  copy: EventsConfigCopy
}) {
  const fileRef = useRef<HTMLInputElement | null>(null)
  const [probing, setProbing] = useState(false)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const lastProbed = useRef(video.duration > 0 ? video.src : '')
  const onChangeRef = useRef(onChange)

  useEffect(() => {
    onChangeRef.current = onChange
  }, [onChange])

  useEffect(() => {
    const src = video.src.trim()
    if (!src) {
      lastProbed.current = ''
      return
    }
    if (src === lastProbed.current) return
    // Uploads arrive with a duration already verified against the file; only
    // pasted URLs (which reset duration to zero) need the metadata probe.
    if (video.duration > 0 && video.duration <= 10) {
      lastProbed.current = src
      return
    }
    let cancelled = false
    const timer = window.setTimeout(async () => {
      setProbing(true)
      setFailed(false)
      try {
        const duration = await probeDuration(src)
        if (cancelled) return
        lastProbed.current = src
        if (duration > 10) {
          onChangeRef.current({ duration: 0 })
          setFailed(true)
          toast.show({
            title: copy.events.videoTooLongLabel,
            body: copy.events.videoHint,
            tone: 'error',
          })
        } else {
          onChangeRef.current({ duration: Math.round(duration * 100) / 100 })
        }
      } catch {
        if (cancelled) return
        lastProbed.current = src
        onChangeRef.current({ duration: 0 })
        setFailed(true)
        toast.show({
          title: copy.events.videoFailedLabel,
          body: copy.events.videoHint,
          tone: 'error',
        })
      } finally {
        if (!cancelled) setProbing(false)
      }
    }, 500)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
      setProbing(false)
    }
  }, [
    video.src,
    video.duration,
    attempt,
    copy.events.videoTooLongLabel,
    copy.events.videoHint,
    copy.events.videoFailedLabel,
  ])

  const retry = () => {
    lastProbed.current = ''
    setAttempt((value) => value + 1)
  }

  const length = probing
    ? copy.events.videoPendingLabel
    : video.duration > 0
      ? formatLength(video.duration, secondsLabel)
      : video.src.trim()
        ? failed
          ? copy.events.videoUnavailableLabel
          : copy.events.videoPendingLabel
        : copy.events.videoMissingLabel

  return (
    <div className="rounded-2xl bg-black/20 p-3 ring-1 ring-white/[0.06]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[9px] font-extrabold uppercase tracking-[0.12em] text-white/30">
          {copy.videosLabel} {String(index + 1).padStart(2, '0')}
        </p>
        <div className="flex items-center gap-1.5">
          <span
            className={`rounded-full px-2 py-1 text-[9px] font-extrabold tabular-nums ring-1 ${
              video.duration > 0
                ? 'bg-emerald-400/[0.08] text-emerald-200/75 ring-emerald-400/20'
                : 'bg-white/[0.04] text-white/35 ring-white/10'
            }`}
          >
            {length}
          </span>
          <button
            type="button"
            onClick={() => onMove(-1)}
            disabled={index === 0}
            aria-label={`${copy.home.moveUpLabel} ${copy.videosLabel} ${index + 1}`}
            className="flex h-8 w-8 items-center justify-center rounded-full text-white/45 ring-1 ring-white/10 transition-all hover:bg-white/[0.06] hover:text-white active:scale-95 disabled:opacity-25"
          >
            <ArrowUp aria-hidden className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onMove(1)}
            disabled={index === 2}
            aria-label={`${copy.home.moveDownLabel} ${copy.videosLabel} ${index + 1}`}
            className="flex h-8 w-8 items-center justify-center rounded-full text-white/45 ring-1 ring-white/10 transition-all hover:bg-white/[0.06] hover:text-white active:scale-95 disabled:opacity-25"
          >
            <ArrowDown aria-hidden className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        <TextField
          label={copy.home.captionLabel}
          value={video.caption}
          onChange={(value) => onChange({ caption: value })}
          maxLength={300}
          required
        />
        <TextField
          label={copy.events.videoSourceLabel}
          value={video.src}
          onChange={(value) => {
            setFailed(false)
            onChange({ src: value, duration: 0 })
          }}
          required
          hint={copy.events.videoHint}
        />
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={disabled || uploading}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-blue/15 px-3 text-[11px] font-extrabold text-blue-100 ring-1 ring-blue/30 transition-all hover:bg-blue/20 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
        >
          {uploading ? (
            <Loader2 aria-hidden className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Upload aria-hidden className="h-3.5 w-3.5" />
          )}
          {uploading ? copy.home.uploadingLabel : copy.home.videoUploadLabel}
        </button>
        <button
          type="button"
          onClick={retry}
          disabled={!video.src || probing || uploading}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-white/[0.04] px-3 text-[11px] font-extrabold text-white/55 ring-1 ring-white/10 transition-all hover:bg-white/[0.08] hover:text-white active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
        >
          {copy.events.videoRetryLabel}
        </button>
        <input
          ref={(node) => {
            fileRef.current = node
            // Applied after hydration so the accept list never causes a
            // server/client mismatch during HMR.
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
      {failed && !(video.duration > 0) && !probing && (
        <p className="mt-1.5 text-[10px] font-bold leading-snug text-red-200/80">
          {copy.events.videoFailedLabel}
        </p>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* EventsConfigEditor                                                  */
/* ------------------------------------------------------------------ */

export function EventsConfigEditor({
  initial,
  defaults,
  copy,
}: {
  initial: EventsConfig
  defaults: EventsMediaDefaults
  copy: EventsConfigCopy
}) {
  const router = useRouter()
  const [draft, setDraft] = useState<EventsConfig>(() => clone(initial))
  const [saved, setSaved] = useState<EventsConfig>(() => clone(initial))
  const [busy, setBusy] = useState(false)
  const [uploadingKey, setUploadingKey] = useState<string | null>(null)
  const [expandedEvents, setExpandedEvents] = useState<Record<string, boolean>>({})
  const [mediaTabs, setMediaTabs] = useState<Record<string, 'videos' | 'photos'>>({})
  const [compressImages, setCompressImages] = useState(true)
  const [error, setError] = useState('')
  const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(saved), [draft, saved])

  const updatePage = (patch: Partial<Omit<EventsConfig, 'hire' | 'gallery' | 'sections' | 'closer'>>) =>
    setDraft((current) => ({ ...current, ...patch }))
  const updateHire = (patch: Partial<EventsHire>) =>
    setDraft((current) => ({ ...current, hire: { ...current.hire, ...patch } }))
  const updateGallery = (patch: Partial<EventsGalleryLabels>) =>
    setDraft((current) => ({ ...current, gallery: { ...current.gallery, ...patch } }))
  const updateCloser = (patch: Partial<EventsHire>) =>
    setDraft((current) => ({ ...current, closer: { ...current.closer, ...patch } }))

  const updateSection = (sectionIndex: number, patch: Partial<EventsSectionData>) =>
    setDraft((current) => ({
      ...current,
      sections: current.sections.map((section, i) =>
        i === sectionIndex ? { ...section, ...patch } : section,
      ),
    }))
  const updateEvent = (
    sectionIndex: number,
    eventIndex: number,
    patch: Partial<EventsItem>,
  ) =>
    setDraft((current) => ({
      ...current,
      sections: current.sections.map((section, i) =>
        i === sectionIndex
          ? {
              ...section,
              items: section.items.map((item, j) =>
                j === eventIndex ? { ...item, ...patch } : item,
              ),
            }
          : section,
      ),
    }))

  const addSection = () =>
    setDraft((current) =>
      current.sections.length >= 8
        ? current
        : { ...current, sections: [...current.sections, newSection()] },
    )
  const moveSection = (index: number, delta: number) =>
    setDraft((current) => ({
      ...current,
      sections: reorder(current.sections, index, delta),
    }))
  const removeSection = (index: number) =>
    setDraft((current) =>
      current.sections.length <= 1
        ? current
        : { ...current, sections: current.sections.filter((_, i) => i !== index) },
    )

  const addEvent = (sectionIndex: number) => {
    const added = newEvent(defaults)
    setDraft((current) => ({
      ...current,
      sections: current.sections.map((section, i) =>
        i === sectionIndex && section.items.length < 20
          ? { ...section, items: [...section.items, added] }
          : section,
      ),
    }))
    setExpandedEvents((current) => ({ ...current, [added.id]: true }))
  }
  const moveEvent = (sectionIndex: number, eventIndex: number, delta: number) =>
    setDraft((current) => ({
      ...current,
      sections: current.sections.map((section, i) =>
        i === sectionIndex
          ? { ...section, items: reorder(section.items, eventIndex, delta) }
          : section,
      ),
    }))
  const removeEvent = (sectionIndex: number, eventIndex: number) =>
    setDraft((current) => ({
      ...current,
      sections: current.sections.map((section, i) =>
        i === sectionIndex
          ? { ...section, items: section.items.filter((_, j) => j !== eventIndex) }
          : section,
      ),
    }))

  const updateVideo = (
    sectionIndex: number,
    eventIndex: number,
    videoIndex: number,
    patch: Partial<EventsVideo>,
  ) =>
    setDraft((current) => ({
      ...current,
      sections: current.sections.map((section, i) =>
        i !== sectionIndex
          ? section
          : {
              ...section,
              items: section.items.map((item, j) =>
                j !== eventIndex
                  ? item
                  : {
                      ...item,
                      videos: item.videos.map((video, k) =>
                        k === videoIndex ? { ...video, ...patch } : video,
                      ),
                    },
              ),
            },
      ),
    }))
  const moveVideo = (
    sectionIndex: number,
    eventIndex: number,
    videoIndex: number,
    delta: number,
  ) =>
    setDraft((current) => ({
      ...current,
      sections: current.sections.map((section, i) =>
        i !== sectionIndex
          ? section
          : {
              ...section,
              items: section.items.map((item, j) =>
                j !== eventIndex
                  ? item
                  : { ...item, videos: reorder(item.videos, videoIndex, delta) },
              ),
            },
      ),
    }))

  const updatePhoto = (
    sectionIndex: number,
    eventIndex: number,
    photoIndex: number,
    patch: Partial<EventsPhoto>,
  ) =>
    setDraft((current) => ({
      ...current,
      sections: current.sections.map((section, i) =>
        i !== sectionIndex
          ? section
          : {
              ...section,
              items: section.items.map((item, j) =>
                j !== eventIndex
                  ? item
                  : {
                      ...item,
                      photos: item.photos.map((photo, k) =>
                        k === photoIndex ? { ...photo, ...patch } : photo,
                      ),
                    },
              ),
            },
      ),
    }))
  const movePhoto = (
    sectionIndex: number,
    eventIndex: number,
    photoIndex: number,
    delta: number,
  ) =>
    setDraft((current) => ({
      ...current,
      sections: current.sections.map((section, i) =>
        i !== sectionIndex
          ? section
          : {
              ...section,
              items: section.items.map((item, j) =>
                j !== eventIndex
                  ? item
                  : { ...item, photos: reorder(item.photos, photoIndex, delta) },
              ),
            },
      ),
    }))
  const clearPhoto = (sectionIndex: number, eventIndex: number, photoIndex: number) =>
    updatePhoto(sectionIndex, eventIndex, photoIndex, { image: '', caption: '' })

  const uploadPhotoFile = async (file: File): Promise<string | null> => {
    if (!isImageFile(file)) {
      toast.show({
        title: copy.home.uploadInvalidLabel,
        body: copy.home.uploadFailedLabel,
        tone: 'error',
      })
      return null
    }
    if (file.size > MAX_IMAGE_BYTES) {
      toast.show({
        title: copy.home.uploadTooLargeLabel,
        body: copy.home.uploadFailedLabel,
        tone: 'error',
      })
      return null
    }
    try {
      const form = new FormData()
      form.append('file', file)
      form.append('kind', 'event-photo')
      form.append('compress', compressImages ? '1' : '0')
      const res = await authedFetch('/api/super-admin/uploads', {
        method: 'POST',
        body: form,
        session: true,
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.url) {
        toast.show({
          title: copy.home.uploadFailedLabel,
          body: copy.home.uploadInvalidLabel,
          tone: 'error',
        })
        return null
      }
      return String(data.url)
    } catch {
      toast.show({
        title: copy.home.uploadFailedLabel,
        body: copy.home.uploadInvalidLabel,
        tone: 'error',
      })
      return null
    }
  }

  const uploadPhoto = async (file: File, key: string, apply: (url: string) => void) => {
    if (uploadingKey) return
    setUploadingKey(key)
    try {
      const url = await uploadPhotoFile(file)
      if (url) apply(url)
    } finally {
      setUploadingKey(null)
    }
  }

  const uploadBulkPhotos = async (
    sectionIndex: number,
    eventIndex: number,
    files: File[],
  ) => {
    if (uploadingKey) return
    const item = draft.sections[sectionIndex]?.items[eventIndex]
    if (!item) return
    const chosen = files.filter(isImageFile).slice(0, 6)
    if (chosen.length === 0) {
      toast.show({
        title: copy.home.uploadInvalidLabel,
        body: copy.home.uploadFailedLabel,
        tone: 'error',
      })
      return
    }

    // Empty slots fill first; any remaining files replace from photo 01.
    const targets: number[] = []
    item.photos.forEach((photo, index) => {
      if (!photo.image.trim() && targets.length < chosen.length) targets.push(index)
    })
    for (let index = 0; index < 6 && targets.length < chosen.length; index += 1) {
      if (!targets.includes(index)) targets.push(index)
    }

    setUploadingKey(`event-photo-bulk-${item.id}`)
    let uploaded = 0
    try {
      for (let index = 0; index < chosen.length; index += 1) {
        const file = chosen[index]
        if (!file) continue
        const url = await uploadPhotoFile(file)
        const target = targets[index]
        if (!url || target === undefined) continue
        updatePhoto(sectionIndex, eventIndex, target, {
          image: url,
          caption: captionFromFile(file, copy.events.defaultPhotoCaption),
        })
        uploaded += 1
      }
      if (uploaded > 0) {
        toast.show({
          title: copy.events.imagesUploadedTitle,
          body: copy.events.imagesUploadedBody,
          tone: 'success',
        })
      }
    } finally {
      setUploadingKey(null)
    }
  }

  const uploadVideo = async (
    file: File,
    key: string,
    apply: (patch: Partial<EventsVideo>) => void,
  ) => {
    if (uploadingKey) return
    if (!isVideoFile(file)) {
      toast.show({
        title: copy.home.videoInvalidLabel,
        body: copy.events.videoHint,
        tone: 'error',
      })
      return
    }
    if (file.size > MAX_VIDEO_BYTES) {
      toast.show({
        title: copy.home.videoTooLargeLabel,
        body: copy.events.videoHint,
        tone: 'error',
      })
      return
    }
    setUploadingKey(key)
    const objectUrl = URL.createObjectURL(file)
    try {
      let duration = 0
      try {
        duration = await probeDuration(objectUrl)
      } finally {
        URL.revokeObjectURL(objectUrl)
      }
      if (!(duration > 0)) {
        toast.show({
          title: copy.events.videoFailedLabel,
          body: copy.events.videoHint,
          tone: 'error',
        })
        return
      }
      if (duration > 10) {
        toast.show({
          title: copy.events.videoTooLongLabel,
          body: copy.events.videoHint,
          tone: 'error',
        })
        return
      }
      const form = new FormData()
      form.append('file', file)
      form.append('kind', 'event-video')
      const res = await authedFetch('/api/super-admin/uploads', {
        method: 'POST',
        body: form,
        session: true,
        signal: AbortSignal.timeout(5 * 60 * 1000),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.url) {
        toast.show({
          title: copy.home.uploadFailedLabel,
          body: copy.events.videoHint,
          tone: 'error',
        })
        return
      }
      apply({
        src: String(data.url),
        duration: Math.round(duration * 100) / 100,
      })
    } catch {
      toast.show({
        title: copy.home.uploadFailedLabel,
        body: copy.events.videoHint,
        tone: 'error',
      })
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
    const mediaInvalid = draft.sections.some((section) =>
      section.items.some(
        (item) =>
          item.photos.length !== 6 ||
          item.photos.some((photo) => !photo.image.trim() || !photo.caption.trim()) ||
          item.videos.length !== 3 ||
          item.videos.some(
            (video) =>
              !video.src.trim() ||
              !video.caption.trim() ||
              !(video.duration > 0) ||
              video.duration > 10,
          ),
      ),
    )
    if (mediaInvalid) {
      setError(copy.events.invalidLabel)
      toast.show({
        title: copy.events.invalidLabel,
        body: copy.events.videoHint,
        tone: 'error',
      })
      return
    }
    setBusy(true)
    setError('')
    try {
      const res = await authedFetch('/api/super-admin/site-config/events', {
        method: 'PATCH',
        session: true,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(draft),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.config) {
        setError(copy.events.invalidLabel)
        toast.show({
          title: copy.events.saveFailedLabel,
          body: copy.events.invalidLabel,
          tone: 'error',
        })
        return
      }
      const next = data.config as EventsConfig
      setDraft(clone(next))
      setSaved(clone(next))
      toast.show({
        title: copy.events.savedTitle,
        body: copy.events.savedBody,
        tone: 'success',
      })
      router.refresh()
    } catch {
      setError(copy.events.saveFailedLabel)
      toast.show({
        title: copy.events.saveFailedLabel,
        body: copy.events.invalidLabel,
        tone: 'error',
      })
    } finally {
      setBusy(false)
    }
  }

  const hero = draft
  const hire = draft.hire
  const gallery = draft.gallery
  const closer = draft.closer
  const firstEvent = draft.sections.flatMap((section) => section.items)[0]
  const cover = firstEvent?.photos[0]

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px] xl:items-start">
      <form onSubmit={save} className="min-w-0 space-y-4">
        <SectionCard
          id="events-hero"
          icon={Info}
          title={copy.heroLabel}
          body={copy.events.heroBody}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField
              label={copy.home.eyebrowLabel}
              value={hero.eyebrow}
              onChange={(value) => updatePage({ eyebrow: value })}
              maxLength={100}
              required
            />
            <TextField
              label={copy.home.headingLabel}
              value={hero.heading}
              onChange={(value) => updatePage({ heading: value })}
              maxLength={200}
              required
            />
            <div className="sm:col-span-2">
              <TextAreaField
                label={copy.home.subheadingLabel}
                value={hero.subheading}
                onChange={(value) => updatePage({ subheading: value })}
                maxLength={500}
                rows={3}
                required
              />
            </div>
            <div className="sm:col-span-2">
              <TextField
                label={copy.events.emptyLabelLabel}
                value={hero.emptyLabel}
                onChange={(value) => updatePage({ emptyLabel: value })}
                maxLength={200}
                required
              />
            </div>
          </div>
        </SectionCard>

        <SectionCard
          id="events-hire"
          icon={Megaphone}
          title={copy.hireLabel}
          body={copy.events.hireBody}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField
              label={copy.home.headingLabel}
              value={hire.heading}
              onChange={(value) => updateHire({ heading: value })}
              maxLength={200}
              required
            />
            <TextField
              label={copy.home.ctaLabel}
              value={hire.ctaLabel}
              onChange={(value) => updateHire({ ctaLabel: value })}
              maxLength={100}
              required
            />
            <div className="sm:col-span-2">
              <TextAreaField
                label={copy.home.bodyLabel}
                value={hire.body}
                onChange={(value) => updateHire({ body: value })}
                maxLength={1000}
                rows={3}
                required
              />
            </div>
          </div>
        </SectionCard>

        <SectionCard
          id="events-collections"
          icon={Layers}
          title={copy.collectionsLabel}
          body={copy.events.collectionsBody}
          count={draft.sections.reduce((total, section) => total + section.items.length, 0)}
          countLabel={copy.eventsLabel}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[12px] font-extrabold uppercase tracking-[0.12em] text-white/45">
              {copy.collectionsLabel}
            </h3>
            <AddButton
              label={copy.events.addSectionLabel}
              onClick={addSection}
              disabled={draft.sections.length >= 8}
              copy={copy}
            />
          </div>

          {draft.sections.length === 0 ? (
            <div className="mt-2 rounded-2xl border border-dashed border-white/10 px-4 py-6 text-center">
              <p className="text-[12px] font-bold text-white/40">{copy.events.noSectionsLabel}</p>
              <p className="mt-1 text-[11px] font-semibold text-white/30">
                {copy.events.addSectionFirstLabel}
              </p>
            </div>
          ) : (
            <div className="mt-2 space-y-3">
              {draft.sections.map((section, sectionIndex) => (
                <div
                  key={section.id}
                  className="rounded-[22px] border border-white/[0.08] bg-white/[0.02] p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[9px] font-extrabold uppercase tracking-[0.12em] text-white/30">
                      {copy.events.sectionLabel} {String(sectionIndex + 1).padStart(2, '0')}
                    </p>
                    <ItemActions
                      label={copy.events.sectionLabel}
                      index={sectionIndex}
                      total={draft.sections.length}
                      onMove={(delta) => moveSection(sectionIndex, delta)}
                      onRemove={() => removeSection(sectionIndex)}
                      removeDisabled={draft.sections.length <= 1}
                      copy={copy}
                    />
                  </div>
                  <div className="mt-2">
                    <TextField
                      label={copy.home.headingLabel}
                      value={section.heading}
                      onChange={(value) => updateSection(sectionIndex, { heading: value })}
                      maxLength={200}
                      required
                    />
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[10px] font-extrabold uppercase tracking-[0.1em] text-white/35">
                      {section.items.length} {copy.eventsLabel}
                    </p>
                    <AddButton
                      label={copy.events.addEventLabel}
                      onClick={() => addEvent(sectionIndex)}
                      disabled={section.items.length >= 20}
                      copy={copy}
                    />
                  </div>

                  <div className="mt-2 space-y-2">
                    {section.items.map((item, eventIndex) => {
                      const mediaTab = mediaTabs[item.id] ?? 'photos'
                      const bulkKey = `event-photo-bulk-${item.id}`
                      return (
                      <div
                        key={item.id}
                        className="rounded-2xl bg-black/20 ring-1 ring-white/[0.06]"
                      >
                        <details
                          open={Boolean(expandedEvents[item.id])}
                          onToggle={(toggleEvent) => {
                            const isOpen = toggleEvent.currentTarget.open
                            setExpandedEvents((current) =>
                              current[item.id] === isOpen
                                ? current
                                : { ...current, [item.id]: isOpen },
                            )
                          }}
                        >
                          <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 px-3 py-3 [&::-webkit-details-marker]:hidden">
                            <span className="flex min-w-0 items-center gap-2">
                              <CalendarDays aria-hidden className="h-4 w-4 shrink-0 text-white/30" />
                              <span className="truncate text-[12px] font-extrabold text-white/75">
                                {item.name || copy.events.eventLabel}
                              </span>
                              {item.date && (
                                <span className="shrink-0 text-[9px] font-bold text-white/30">
                                  {item.date}
                                </span>
                              )}
                            </span>
                            <span className="flex shrink-0 flex-wrap items-center gap-1">
                              <span className="rounded-full bg-white/[0.05] px-2 py-0.5 text-[8px] font-extrabold tabular-nums text-white/45 ring-1 ring-white/10">
                                {item.videos.length} {copy.videosLabel}
                              </span>
                              <span className="rounded-full bg-white/[0.05] px-2 py-0.5 text-[8px] font-extrabold tabular-nums text-white/45 ring-1 ring-white/10">
                                {item.photos.length} {copy.photosLabel}
                              </span>
                            </span>
                          </summary>

                          <div className="border-t border-white/[0.06] p-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="text-[9px] font-extrabold uppercase tracking-[0.12em] text-white/30">
                                {copy.events.eventLabel} {String(eventIndex + 1).padStart(2, '0')}
                              </p>
                              <ItemActions
                                label={copy.events.eventLabel}
                                index={eventIndex}
                                total={section.items.length}
                                onMove={(delta) => moveEvent(sectionIndex, eventIndex, delta)}
                                onRemove={() => removeEvent(sectionIndex, eventIndex)}
                                copy={copy}
                              />
                            </div>

                            <div className="mt-2 grid gap-2 sm:grid-cols-2">
                              <TextField
                                label={copy.events.eventNameLabel}
                                value={item.name}
                                onChange={(value) =>
                                  updateEvent(sectionIndex, eventIndex, { name: value })
                                }
                                maxLength={200}
                                required
                              />
                              <TextField
                                label={copy.events.dateLabel}
                                value={item.date}
                                onChange={(value) =>
                                  updateEvent(sectionIndex, eventIndex, { date: value })
                                }
                                maxLength={100}
                                required
                              />
                              <div className="sm:col-span-2">
                                <TextAreaField
                                  label={copy.events.detailsLabel}
                                  value={item.details}
                                  onChange={(value) =>
                                    updateEvent(sectionIndex, eventIndex, { details: value })
                                  }
                                  maxLength={1000}
                                  rows={3}
                                  required
                                />
                              </div>
                            </div>

                            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                              <div className="flex rounded-full bg-white/[0.05] p-1 ring-1 ring-white/10">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setMediaTabs((current) => ({
                                      ...current,
                                      [item.id]: 'photos',
                                    }))
                                  }
                                  aria-pressed={mediaTab === 'photos'}
                                  className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-full px-3 text-[10px] font-extrabold transition-all ${
                                    mediaTab === 'photos'
                                      ? 'bg-red text-white shadow-[0_4px_14px_rgba(220,38,38,0.35)]'
                                      : 'text-white/50 hover:text-white'
                                  }`}
                                >
                                  <Images aria-hidden className="h-3.5 w-3.5" />
                                  {copy.photosLabel}
                                  <span className="tabular-nums opacity-70">
                                    {item.photos.length}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setMediaTabs((current) => ({
                                      ...current,
                                      [item.id]: 'videos',
                                    }))
                                  }
                                  aria-pressed={mediaTab === 'videos'}
                                  className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-full px-3 text-[10px] font-extrabold transition-all ${
                                    mediaTab === 'videos'
                                      ? 'bg-red text-white shadow-[0_4px_14px_rgba(220,38,38,0.35)]'
                                      : 'text-white/50 hover:text-white'
                                  }`}
                                >
                                  <Video aria-hidden className="h-3.5 w-3.5" />
                                  {copy.videosLabel}
                                  <span className="tabular-nums opacity-70">
                                    {item.videos.length}
                                  </span>
                                </button>
                              </div>

                              {mediaTab === 'photos' ? (
                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    role="switch"
                                    aria-checked={compressImages}
                                    onClick={() => setCompressImages((value) => !value)}
                                    title={copy.events.compressHint}
                                    className={`inline-flex min-h-[34px] items-center gap-2 rounded-full px-2.5 text-[10px] font-extrabold ring-1 transition-all ${
                                      compressImages
                                        ? 'bg-emerald-400/[0.08] text-emerald-100 ring-emerald-400/25'
                                        : 'bg-white/[0.04] text-white/45 ring-white/10'
                                    }`}
                                  >
                                    <span
                                      aria-hidden
                                      className={`relative h-4 w-7 rounded-full transition-colors ${
                                        compressImages ? 'bg-emerald-400/70' : 'bg-white/15'
                                      }`}
                                    >
                                      <span
                                        className={`absolute top-0.5 h-3 w-3 rounded-full bg-white transition-all ${
                                          compressImages ? 'left-3.5' : 'left-0.5'
                                        }`}
                                      />
                                    </span>
                                    {copy.events.compressLabel}
                                    <span className="text-[8px] uppercase opacity-70">
                                      {compressImages
                                        ? copy.events.compressOnLabel
                                        : copy.events.compressOffLabel}
                                    </span>
                                  </button>

                                  <label
                                    className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3 text-[11px] font-extrabold ring-1 transition-all ${
                                      uploadingKey
                                        ? 'cursor-not-allowed bg-white/[0.03] text-white/30 ring-white/10'
                                        : 'cursor-pointer bg-blue/15 text-blue-100 ring-blue/30 hover:bg-blue/20 active:scale-[0.98]'
                                    }`}
                                  >
                                    {uploadingKey === bulkKey ? (
                                      <Loader2
                                        aria-hidden
                                        className="h-3.5 w-3.5 animate-spin"
                                      />
                                    ) : (
                                      <Upload aria-hidden className="h-3.5 w-3.5" />
                                    )}
                                    {copy.events.uploadImagesLabel}
                                    <input
                                      ref={(node) => {
                                        if (node) node.accept = IMAGE_ACCEPT
                                      }}
                                      type="file"
                                      multiple
                                      disabled={Boolean(uploadingKey)}
                                      suppressHydrationWarning
                                      className="sr-only"
                                      onChange={(event) => {
                                        const files = Array.from(event.target.files ?? [])
                                        event.target.value = ''
                                        if (files.length) {
                                          void uploadBulkPhotos(
                                            sectionIndex,
                                            eventIndex,
                                            files,
                                          )
                                        }
                                      }}
                                    />
                                  </label>
                                </div>
                              ) : (
                                <span className="rounded-full bg-white/[0.05] px-2.5 py-1 text-[9px] font-extrabold text-white/40 ring-1 ring-white/10">
                                  {copy.events.videoCountLabel}
                                </span>
                              )}
                            </div>
                            <p className="mt-1 text-[10px] font-semibold text-white/30">
                              {mediaTab === 'photos'
                                ? copy.events.uploadImagesHint
                                : copy.events.videosBody}
                            </p>

                            {mediaTab === 'photos' ? (
                              <>
                                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                                  <h4 className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-white/45">
                                    {copy.photosLabel}
                                  </h4>
                                  <span className="rounded-full bg-white/[0.05] px-2.5 py-1 text-[9px] font-extrabold tabular-nums text-white/40 ring-1 ring-white/10">
                                    {item.photos.filter((photo) => photo.image.trim()).length} / 6
                                    {' · '}
                                    {copy.events.assetsMaxLabel}
                                  </span>
                                </div>
                                <div className="mt-2 grid gap-2 sm:grid-cols-2 2xl:grid-cols-3">
                                  {item.photos.map((photo, photoIndex) => {
                                    const photoKey = `event-photo-${item.id}-${photoIndex}`
                                    const photoUploading = uploadingKey === photoKey
                                    return (
                                      <div
                                        key={`${item.id}-photo-${photoIndex}`}
                                        className="overflow-hidden rounded-2xl bg-black/20 ring-1 ring-white/[0.06]"
                                      >
                                        <div data-keep-dark className="relative aspect-[4/3] overflow-hidden bg-[#0B1F4D]">
                                          {photo.image ? (
                                            <AssetImage
                                              src={photo.image}
                                              alt=""
                                              aria-hidden
                                              baseWidth={480}
                                              quality={75}
                                              loading="lazy"
                                              decoding="async"
                                              className="absolute inset-0 h-full w-full object-cover"
                                            />
                                          ) : (
                                            <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-[radial-gradient(closest-side,rgba(31,58,147,0.35),transparent)]">
                                              <Images
                                                aria-hidden
                                                className="h-6 w-6 text-white/20"
                                              />
                                              <p className="text-[9px] font-extrabold uppercase tracking-[0.1em] text-white/25">
                                                {copy.events.emptyPhotoLabel}
                                              </p>
                                            </div>
                                          )}
                                          <span
                                            aria-hidden
                                            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/35"
                                          />
                                          <span className="absolute left-2 top-2 rounded-full bg-black/60 px-2 py-0.5 text-[8px] font-extrabold uppercase tracking-[0.1em] text-white/70 ring-1 ring-white/15">
                                            {copy.photosLabel}{' '}
                                            {String(photoIndex + 1).padStart(2, '0')}
                                          </span>
                                          {photoIndex === 0 && (
                                            <span className="absolute bottom-2 left-2 rounded-full bg-red px-2 py-0.5 text-[8px] font-extrabold uppercase tracking-[0.08em] text-white shadow-[0_4px_14px_rgba(220,38,38,0.35)]">
                                              {copy.events.coverPhotoLabel}
                                            </span>
                                          )}
                                          <div className="absolute right-2 top-2 rounded-full bg-black/55 p-0.5 ring-1 ring-white/15">
                                            <ItemActions
                                              label={copy.photosLabel}
                                              index={photoIndex}
                                              total={item.photos.length}
                                              onMove={(delta) =>
                                                movePhoto(
                                                  sectionIndex,
                                                  eventIndex,
                                                  photoIndex,
                                                  delta,
                                                )
                                              }
                                              onRemove={() =>
                                                clearPhoto(
                                                  sectionIndex,
                                                  eventIndex,
                                                  photoIndex,
                                                )
                                              }
                                              removeDisabled={!photo.image}
                                              copy={copy}
                                            />
                                          </div>
                                          <label
                                            className={`absolute bottom-2 right-2 inline-flex min-h-[32px] items-center gap-1.5 rounded-full px-2.5 text-[10px] font-extrabold ring-1 transition-all ${
                                              uploadingKey
                                                ? 'cursor-not-allowed bg-white/[0.08] text-white/35 ring-white/10'
                                                : 'cursor-pointer bg-white/15 text-white ring-white/25 backdrop-blur hover:bg-white/25 active:scale-[0.98]'
                                            }`}
                                          >
                                            {photoUploading ? (
                                              <Loader2
                                                aria-hidden
                                                className="h-3 w-3 animate-spin"
                                              />
                                            ) : (
                                              <Upload aria-hidden className="h-3 w-3" />
                                            )}
                                            {photo.image
                                              ? copy.events.replacePhotoLabel
                                              : copy.home.uploadLabel}
                                            <input
                                              ref={(node) => {
                                                if (node) node.accept = IMAGE_ACCEPT
                                              }}
                                              type="file"
                                              disabled={Boolean(uploadingKey)}
                                              suppressHydrationWarning
                                              className="sr-only"
                                              onChange={(event) => {
                                                const file = event.target.files?.[0]
                                                event.target.value = ''
                                                if (!file) return
                                                void uploadPhoto(file, photoKey, (url) =>
                                                  updatePhoto(
                                                    sectionIndex,
                                                    eventIndex,
                                                    photoIndex,
                                                    {
                                                      image: url,
                                                      ...(photo.caption.trim()
                                                        ? {}
                                                        : {
                                                            caption: captionFromFile(
                                                              file,
                                                              copy.events
                                                                .defaultPhotoCaption,
                                                            ),
                                                          }),
                                                    },
                                                  ),
                                                )
                                              }}
                                            />
                                          </label>
                                        </div>
                                        <div className="p-2.5">
                                          <TextField
                                            label={copy.home.captionLabel}
                                            value={photo.caption}
                                            onChange={(value) =>
                                              updatePhoto(
                                                sectionIndex,
                                                eventIndex,
                                                photoIndex,
                                                { caption: value },
                                              )
                                            }
                                            maxLength={300}
                                            required
                                          />
                                          <details className="mt-2 rounded-xl bg-black/30 ring-1 ring-white/10">
                                            <summary className="cursor-pointer list-none px-2.5 py-2 text-[9px] font-extrabold uppercase tracking-[0.1em] text-white/40 [&::-webkit-details-marker]:hidden">
                                              {copy.home.urlLabel}
                                            </summary>
                                            <div className="border-t border-white/[0.06] p-2">
                                              <input
                                                suppressHydrationWarning
                                                type="text"
                                                inputMode="url"
                                                autoComplete="off"
                                                spellCheck={false}
                                                value={photo.image}
                                                onChange={(event) =>
                                                  updatePhoto(
                                                    sectionIndex,
                                                    eventIndex,
                                                    photoIndex,
                                                    { image: event.target.value },
                                                  )
                                                }
                                                required
                                                placeholder="https:// or /path"
                                                aria-label={`${copy.photosLabel} ${photoIndex + 1} ${copy.home.urlLabel}`}
                                                className="min-h-[36px] w-full rounded-lg bg-black/30 px-2.5 text-[11px] font-bold text-white ring-1 ring-white/10 transition-all placeholder:font-normal placeholder:text-white/25 focus:bg-black/40 focus:outline-none focus:ring-2 focus:ring-red"
                                              />
                                              <p className="mt-1 text-[9px] font-semibold leading-snug text-white/25">
                                                {copy.home.urlHint}
                                              </p>
                                            </div>
                                          </details>
                                        </div>
                                      </div>
                                    )
                                  })}
                                </div>
                                {item.photos.some((photo) => !photo.image.trim()) && (
                                  <p className="mt-2 text-[10px] font-bold text-amber-200/60">
                                    {copy.events.photoMinimumLabel}
                                  </p>
                                )}
                                <p className="mt-2 text-[9px] font-semibold leading-snug text-white/25">
                                  {copy.events.compressHint}
                                </p>
                              </>
                            ) : (
                              <div className="mt-2 space-y-2">
                                {item.videos.map((video, videoIndex) => (
                                  <VideoSlot
                                    key={video.id}
                                    video={video}
                                    index={videoIndex}
                                    onChange={(patch) =>
                                      updateVideo(
                                        sectionIndex,
                                        eventIndex,
                                        videoIndex,
                                        patch,
                                      )
                                    }
                                    onMove={(delta) =>
                                      moveVideo(
                                        sectionIndex,
                                        eventIndex,
                                        videoIndex,
                                        delta,
                                      )
                                    }
                                    onUpload={(file) =>
                                      void uploadVideo(
                                        file,
                                        `event-video-${item.id}-${videoIndex}`,
                                        (patch) =>
                                          updateVideo(
                                            sectionIndex,
                                            eventIndex,
                                            videoIndex,
                                            patch,
                                          ),
                                      )
                                    }
                                    uploading={
                                      uploadingKey ===
                                      `event-video-${item.id}-${videoIndex}`
                                    }
                                    disabled={
                                      Boolean(uploadingKey) &&
                                      uploadingKey !==
                                        `event-video-${item.id}-${videoIndex}`
                                    }
                                    secondsLabel={gallery.secondsLabel}
                                    copy={copy}
                                  />
                                ))}
                              </div>
                            )}
                          </div>
                        </details>
                      </div>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </SectionCard>

        <SectionCard
          id="events-gallery"
          icon={Images}
          title={copy.labelsLabel}
          body={copy.events.galleryBody}
        >
          <h3 className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-white/35">
            {copy.events.galleryLabelsHeading}
          </h3>
          <div className="mt-2 grid gap-3 sm:grid-cols-2">
            <TextField
              label={copy.events.videosTabLabel}
              value={gallery.videosLabel}
              onChange={(value) => updateGallery({ videosLabel: value })}
              maxLength={50}
              required
            />
            <TextField
              label={copy.events.photosTabLabel}
              value={gallery.photosLabel}
              onChange={(value) => updateGallery({ photosLabel: value })}
              maxLength={50}
              required
            />
            <TextField
              label={copy.events.playLabel}
              value={gallery.playLabel}
              onChange={(value) => updateGallery({ playLabel: value })}
              maxLength={50}
              required
            />
            <TextField
              label={copy.events.videoLimitLabel}
              value={gallery.videoLimitLabel}
              onChange={(value) => updateGallery({ videoLimitLabel: value })}
              maxLength={50}
              required
            />
            <TextField
              label={copy.events.previousPhotoLabel}
              value={gallery.prevLabel}
              onChange={(value) => updateGallery({ prevLabel: value })}
              maxLength={50}
              required
            />
            <TextField
              label={copy.events.nextPhotoLabel}
              value={gallery.nextLabel}
              onChange={(value) => updateGallery({ nextLabel: value })}
              maxLength={50}
              required
            />
            <TextField
              label={copy.events.previousVideoLabel}
              value={gallery.prevVideoLabel}
              onChange={(value) => updateGallery({ prevVideoLabel: value })}
              maxLength={50}
              required
            />
            <TextField
              label={copy.events.nextVideoLabel}
              value={gallery.nextVideoLabel}
              onChange={(value) => updateGallery({ nextVideoLabel: value })}
              maxLength={50}
              required
            />
            <TextField
              label={copy.events.previousEventLabel}
              value={gallery.prevEventLabel}
              onChange={(value) => updateGallery({ prevEventLabel: value })}
              maxLength={50}
              required
            />
            <TextField
              label={copy.events.nextEventLabel}
              value={gallery.nextEventLabel}
              onChange={(value) => updateGallery({ nextEventLabel: value })}
              maxLength={50}
              required
            />
            <TextField
              label={copy.events.secondsLabel}
              value={gallery.secondsLabel}
              onChange={(value) => updateGallery({ secondsLabel: value })}
              maxLength={10}
              required
            />
            <TextField
              label={copy.events.viewLabelLabel}
              value={gallery.viewLabel}
              onChange={(value) => updateGallery({ viewLabel: value })}
              maxLength={50}
              required
            />
            <TextField
              label={copy.events.closeLabelLabel}
              value={gallery.closeLabel}
              onChange={(value) => updateGallery({ closeLabel: value })}
              maxLength={50}
              required
            />
          </div>
        </SectionCard>

        <SectionCard
          id="events-closer"
          icon={Flag}
          title={copy.closerLabel}
          body={copy.events.closerBody}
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
              required
            />
            <div className="sm:col-span-2">
              <TextAreaField
                label={copy.home.bodyLabel}
                value={closer.body}
                onChange={(value) => updateCloser({ body: value })}
                maxLength={500}
                rows={2}
                required
              />
            </div>
          </div>
        </SectionCard>

        {error && (
          <p
            role="alert"
            className="rounded-2xl bg-red/10 px-4 py-3 text-[12px] font-bold text-red-200 ring-1 ring-red/30"
          >
            {error}
          </p>
        )}

        <div className="sticky bottom-4 z-20 flex flex-wrap items-center justify-between gap-3 rounded-[22px] border border-white/10 bg-elevated/95 p-3 shadow-[0_18px_60px_rgba(0,0,0,0.55)] ring-1 ring-white/[0.04] backdrop-blur">
          <p className="px-1 text-[10px] font-extrabold uppercase tracking-[0.1em] text-white/35">
            {dirty ? copy.events.unsavedLabel : copy.events.cleanLabel}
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
              {copy.events.resetLabel}
            </button>
            <button
              suppressHydrationWarning
              type="submit"
              disabled={!dirty || busy || Boolean(uploadingKey)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-red px-3 text-[11px] font-extrabold text-white ring-1 ring-red/40 transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {busy ? (
                <Loader2 aria-hidden className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save aria-hidden className="h-3.5 w-3.5" />
              )}
              {busy ? copy.events.savingLabel : copy.events.saveLabel}
            </button>
          </div>
        </div>
      </form>

      <aside className="space-y-4 xl:sticky xl:top-6">
        <section className="overflow-hidden rounded-[26px] border border-white/[0.08] bg-white/[0.02] p-4 ring-1 ring-white/[0.03] sm:p-5">
          <div className="flex items-center gap-2">
            <Sparkles aria-hidden className="h-4 w-4 text-amber-200/70" />
            <div>
              <h2 className="text-lg font-extrabold tracking-tight text-white">
                {copy.previewHeading}
              </h2>
              <p className="mt-0.5 text-[11px] font-semibold text-white/40">
                {copy.previewBody}
              </p>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-1">
            {[
              ['#events-hero', copy.heroLabel],
              ['#events-hire', copy.hireLabel],
              ['#events-collections', copy.collectionsLabel],
              ['#events-gallery', copy.labelsLabel],
              ['#events-closer', copy.closerLabel],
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
              <p className="text-[7px] font-extrabold uppercase tracking-[0.18em] text-red-200/60">
                {hero.eyebrow}
              </p>
              <p className="mt-1 text-[15px] font-black leading-tight tracking-tight text-white">
                {hero.heading}
              </p>
              <p className="mt-1 line-clamp-3 text-[9px] font-semibold leading-relaxed text-white/60">
                {hero.subheading}
              </p>
              <p className="mt-2 line-clamp-1 text-[7px] font-semibold text-white/30">
                {hero.emptyLabel}
              </p>
              <span
                aria-hidden
                className="mt-2 block h-[2px] w-12 rounded-full bg-gradient-to-r from-blue via-[#7aa2ff] to-red"
              />
            </MiniSection>

            <MiniSection label={copy.hireLabel}>
              <div className="rounded-xl bg-gradient-to-r from-red/15 via-white/[0.04] to-blue/15 p-2 ring-1 ring-white/10">
                <p className="text-[11px] font-extrabold leading-tight text-white">
                  {hire.heading}
                </p>
                <p className="mt-0.5 line-clamp-2 text-[8px] font-semibold leading-snug text-white/55">
                  {hire.body}
                </p>
                <span className="mt-1 inline-block rounded-full bg-red px-2 py-0.5 text-[7px] font-bold text-white">
                  {hire.ctaLabel}
                </span>
              </div>
            </MiniSection>

            <MiniSection label={copy.collectionsLabel}>
              {firstEvent ? (
                <div className="overflow-hidden rounded-xl bg-white/[0.04] ring-1 ring-white/10">
                  <div data-keep-dark className="relative aspect-[16/10] w-full overflow-hidden bg-[#0B1F4D]">
                    {cover?.image ? (
                      <AssetImage
                        src={cover.image}
                        alt=""
                        aria-hidden
                        baseWidth={480}
                        quality={75}
                        className="absolute inset-0 h-full w-full object-cover"
                      />
                    ) : null}
                    <span
                      aria-hidden
                      className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-transparent"
                    />
                    <span className="absolute inset-x-0 top-0 flex items-start justify-between gap-1 p-1.5">
                      <span className="rounded-full bg-black/55 px-1.5 py-0.5 text-[7px] font-bold text-white ring-1 ring-white/20">
                        {firstEvent.date}
                      </span>
                      <span className="flex gap-1">
                        <span className="rounded-full bg-black/55 px-1.5 py-0.5 text-[7px] font-bold tabular-nums text-white/80 ring-1 ring-white/20">
                          {firstEvent.videos.length} {gallery.videosLabel}
                        </span>
                        <span className="rounded-full bg-black/55 px-1.5 py-0.5 text-[7px] font-bold tabular-nums text-white/80 ring-1 ring-white/20">
                          {firstEvent.photos.length} {gallery.photosLabel}
                        </span>
                      </span>
                    </span>
                    <p className="absolute inset-x-0 bottom-0 truncate p-2 text-[10px] font-extrabold text-white">
                      {firstEvent.name}
                    </p>
                  </div>
                  <div className="grid grid-cols-3 gap-1 p-1.5">
                    {firstEvent.videos.map((video) => (
                      <div
                        key={video.id}
                        data-keep-dark
                        className="relative flex aspect-[4/3] flex-col justify-between overflow-hidden rounded-lg bg-gradient-to-br from-[#16295e] via-[#0B1F4D] to-canvas p-1.5 ring-1 ring-white/10"
                      >
                        <Play aria-hidden className="h-2.5 w-2.5 fill-current text-red" />
                        <span className="line-clamp-1 text-[6px] font-bold text-white/55">
                          {video.caption}
                        </span>
                        <span className="absolute right-1 top-1 rounded-full bg-black/55 px-1 text-[6px] font-bold text-white/70">
                          {formatLength(video.duration, gallery.secondsLabel)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="rounded-lg bg-white/[0.04] p-2 text-[8px] font-semibold text-white/35">
                  {draft.sections.length === 0
                    ? copy.events.noSectionsLabel
                    : copy.events.noEventsLabel}
                </p>
              )}
              <div className="mt-1 flex flex-wrap gap-1">
                {draft.sections.map((section) => (
                  <span
                    key={section.id}
                    className="rounded-full bg-white/[0.05] px-1.5 py-0.5 text-[7px] font-bold text-white/45 ring-1 ring-white/10"
                  >
                    {section.heading || copy.events.sectionLabel} · {section.items.length}
                  </span>
                ))}
              </div>
            </MiniSection>

            <MiniSection label={copy.labelsLabel}>
              <div className="flex flex-wrap gap-1">
                <span className="rounded-full bg-red px-1.5 py-0.5 text-[7px] font-bold text-white">
                  {gallery.videosLabel}
                </span>
                <span className="rounded-full bg-white/[0.06] px-1.5 py-0.5 text-[7px] font-bold text-white/55 ring-1 ring-white/10">
                  {gallery.photosLabel}
                </span>
                <span className="rounded-full bg-white/[0.06] px-1.5 py-0.5 text-[7px] font-bold text-white/45 ring-1 ring-white/10">
                  {gallery.videoLimitLabel}
                </span>
              </div>
              <p className="mt-1 text-[7px] font-semibold text-white/30">
                {gallery.prevVideoLabel} · {gallery.nextVideoLabel} · {gallery.playLabel}
              </p>
            </MiniSection>

            <MiniSection label={copy.closerLabel}>
              <div className="rounded-xl bg-gradient-to-r from-amber-400/20 via-white/[0.04] to-blue/20 p-2 ring-1 ring-white/10">
                <p className="text-[11px] font-extrabold leading-tight text-white">
                  {closer.heading}
                </p>
                <p className="mt-0.5 text-[8px] font-semibold leading-snug text-white/55">
                  {closer.body}
                </p>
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
