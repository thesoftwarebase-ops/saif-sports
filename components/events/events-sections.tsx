'use client'

/*
 * Events sections: hire banner, per-event cards, per-event media viewer. One
 * self-contained component owns everything below the hero:
 *
 *   1. HireBanner   — rent-the-turf card with an Enquire CTA (/enquiry).
 *   2. EventSection — one block per section, ALWAYS rendered: heading,
 *                     then event cards — or an honest empty line when the
 *                     section holds nothing (Ongoing stays visible).
 *   3. EventFeature — one wide event panel: cover photo, story, media counts
 *                     and its three short reels. Only the cover is fetched
 *                     here; all other assets wait for the viewer.
 *   4. MediaViewer  — fullscreen Videos / Photos viewer for ONE event:
 *                     three reels capped at 10 seconds, a six-photo gallery,
 *                     tabs, progressive thumbnails, arrows, counter,
 *                     Escape/arrow keys, backdrop close and scroll-lock.
 *
 * Every word arrives via props from `data/site.js` — nothing hardcoded.
 */

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import {
  ArrowUpRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Images,
  Megaphone,
  Play,
  Video,
  X,
} from 'lucide-react'
import { Reveal } from '@/components/ui/reveal'
import { AssetImage } from '@/components/ui/asset-image'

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

interface EventsSectionsProps {
  emptyLabel: string
  hire: EventsHire
  sections: EventsSectionData[]
  gallery: EventsGalleryLabels
}

type MediaTab = 'videos' | 'photos'

function formatDuration(duration: number) {
  return (Math.round(duration * 10) / 10).toFixed(1)
}

/* ------------------------------------------------------------------ */
/* HireBanner — rent the turf                                          */
/* ------------------------------------------------------------------ */

function HireBanner({ hire }: { hire: EventsHire }) {
  return (
    <Reveal>
      <div className="relative overflow-hidden rounded-[30px] border border-white/[0.08] bg-gradient-to-br from-white/[0.06] via-white/[0.02] to-blue-400/[0.08] p-6 transition-colors hover:border-blue-400/40 md:p-8">
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-10 top-0 h-[2px] rounded-full bg-gradient-to-r from-transparent via-blue-400 to-transparent"
        />
        <span
          aria-hidden
          className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-[radial-gradient(closest-side,rgba(37,99,235,0.18),transparent)] blur-2xl"
        />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
          <span
            aria-hidden
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-blue-400/15 ring-1 ring-blue-400/40"
          >
            <Megaphone className="h-7 w-7 text-blue-400" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-2xl font-extrabold tracking-tight text-white md:text-3xl">
              {hire.heading}
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-white/65 md:text-[15px]">
              {hire.body}
            </p>
          </div>
          <Link
            href="/enquiry"
            className="inline-flex min-h-[52px] shrink-0 items-center justify-center rounded-full bg-blue px-8 text-[15px] font-bold text-white shadow-[0_8px_32px_rgba(31,58,147,0.45)] transition-all hover:scale-[1.03] active:scale-[0.98]"
          >
            {hire.ctaLabel}
          </Link>
        </div>
      </div>
    </Reveal>
  )
}

/* ------------------------------------------------------------------ */
/* EventFeature — one wide event panel: cover + story + three reels     */
/* ------------------------------------------------------------------ */

function EventFeature({
  event,
  labels,
  loadCover,
  onOpenPhotos,
  onOpenVideo,
}: {
  event: EventsItem
  labels: EventsGalleryLabels
  loadCover: boolean
  onOpenPhotos: () => void
  onOpenVideo: (index: number) => void
}) {
  // Title image = first photo, by backend contract. Only this cover is
  // fetched on the page; every other asset waits for the viewer to open.
  const cover = event.photos[0]
  if (!cover) return null
  const lead = event.videos[0]
  const supporting = event.videos.slice(1, 3)
  return (
    <article className="group relative overflow-hidden rounded-[30px] border border-white/[0.08] bg-elevated/80 shadow-[0_24px_80px_rgba(0,0,0,0.35)] transition-all duration-500 hover:border-blue-400/30">
      <span
        aria-hidden
        className="pointer-events-none absolute inset-x-10 top-0 z-10 h-[2px] rounded-full bg-gradient-to-r from-transparent via-blue-400 to-transparent"
      />
      <div className="grid md:grid-cols-[1.15fr_0.85fr]">
        <button
          type="button"
          onClick={onOpenPhotos}
          suppressHydrationWarning
          data-keep-dark
          aria-label={`${event.name}, ${event.date}, ${event.videos.length} ${labels.videosLabel}, ${event.photos.length} ${labels.photosLabel}`}
          className="relative block aspect-[16/10] w-full overflow-hidden text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 md:aspect-auto md:min-h-[390px]"
        >
          {loadCover ? (
            <AssetImage
              src={cover.image}
              alt=""
              width={1200}
              height={800}
              baseWidth={960}
              quality={80}
              loading="lazy"
              decoding="async"
              className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
            />
          ) : (
            <span
              aria-hidden
              className="absolute inset-0 flex items-center justify-center bg-[radial-gradient(closest-side,rgba(31,58,147,0.35),transparent)]"
            >
              <Images className="h-8 w-8 text-white/10" />
            </span>
          )}
          <span
            aria-hidden
            className="absolute inset-0 bg-gradient-to-t from-chrome via-chrome/20 to-transparent md:bg-gradient-to-r md:from-transparent md:via-transparent md:to-elevated/90"
          />
          <span className="absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-4 sm:p-5">
            <span className="flex items-center gap-1.5 rounded-full bg-black/55 px-3 py-1.5 text-xs font-extrabold text-white ring-1 ring-white/20 backdrop-blur">
              <CalendarDays aria-hidden className="h-3.5 w-3.5 text-blue-400" />
              {event.date}
            </span>
            <span className="flex flex-wrap justify-end gap-1.5">
              <span className="flex items-center gap-1.5 rounded-full bg-black/55 px-3 py-1.5 text-xs font-extrabold tabular-nums text-white/80 ring-1 ring-white/20 backdrop-blur">
                <Video aria-hidden className="h-3.5 w-3.5 text-blue-400" />
                {event.videos.length}
              </span>
              <span className="flex items-center gap-1.5 rounded-full bg-black/55 px-3 py-1.5 text-xs font-extrabold tabular-nums text-white/80 ring-1 ring-white/20 backdrop-blur">
                <Images aria-hidden className="h-3.5 w-3.5" />
                {event.photos.length}
              </span>
            </span>
          </span>
          <span className="absolute inset-x-0 bottom-0 flex justify-end p-4 sm:p-5">
            <span className="rounded-full bg-blue px-4 py-2 text-[13px] font-extrabold text-white shadow-[0_8px_24px_rgba(31,58,147,0.5)]">
              {labels.viewLabel}
            </span>
          </span>
        </button>

        <div className="relative flex flex-col p-5 sm:p-6 md:p-7">
          <span
            aria-hidden
            className="block h-[3px] w-12 rounded-full bg-gradient-to-r from-blue-400 via-blue-400/60 to-transparent"
          />
          <h3 className="mt-4 text-2xl font-extrabold leading-tight tracking-tight text-white md:text-[28px]">
            {event.name}
          </h3>
          <p className="mt-2 text-[13px] leading-relaxed text-white/60">{event.details}</p>

          <div className="mt-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-white/40">
                {labels.videosLabel}
              </p>
              <p className="text-[9px] font-extrabold uppercase tracking-[0.1em] text-white/25">
                {labels.videoLimitLabel}
              </p>
            </div>

            {/* Cinematic still-mosaic. Each tile uses a different crop of the
                already-loaded cover, so it reads like a frame from the reel
                without fetching the actual video until it is played. */}
            <div className="mt-2 grid aspect-[16/9] grid-cols-3 grid-rows-2 gap-1.5">
              {lead && (
                <button
                  type="button"
                  onClick={() => onOpenVideo(0)}
                  suppressHydrationWarning
                  aria-label={`${labels.playLabel}: ${lead.caption}`}
                  data-keep-dark
                  className="group/reel relative col-span-2 row-span-2 min-w-0 overflow-hidden rounded-2xl bg-[#0B1F4D] ring-1 ring-white/10 transition-all hover:ring-blue-400/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 active:scale-[0.99]"
                >
                  {loadCover ? (
                    <AssetImage
                      src={cover.image}
                      alt=""
                      aria-hidden
                      baseWidth={960}
                      quality={80}
                      loading="lazy"
                      decoding="async"
                      className="absolute inset-0 h-full w-full object-cover object-[50%_38%] brightness-[0.72] saturate-[1.08] transition-transform duration-700 ease-out group-hover/reel:scale-[1.04]"
                    />
                  ) : (
                    <span
                      aria-hidden
                      className="absolute inset-0 bg-[radial-gradient(closest-side,rgba(31,58,147,0.55),transparent),linear-gradient(150deg,#16295e,#040b1e)]"
                    />
                  )}
                  <span
                    aria-hidden
                    className="absolute inset-0 bg-gradient-to-t from-chrome via-chrome/20 to-black/10"
                  />
                  <span className="absolute left-3 top-3 flex items-center gap-1.5 text-[8px] font-extrabold uppercase tracking-[0.18em] text-white/60">
                    <span aria-hidden className="h-[2px] w-4 rounded-full bg-blue-400" />
                    01
                  </span>
                  <span className="absolute right-3 top-3 rounded-full bg-black/55 px-2 py-0.5 text-[9px] font-extrabold tabular-nums text-white/80 ring-1 ring-white/15 backdrop-blur">
                    {formatDuration(lead.duration)}
                    {labels.secondsLabel}
                  </span>
                  <span className="absolute inset-x-3 bottom-3 flex items-end gap-2">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue text-white shadow-[0_8px_24px_rgba(31,58,147,0.5)] ring-1 ring-white/30 transition-transform group-hover/reel:scale-110">
                      <Play aria-hidden className="h-3.5 w-3.5 fill-current" />
                    </span>
                    <span className="line-clamp-1 min-w-0 pb-0.5 text-[12px] font-extrabold leading-tight text-white">
                      {lead.caption}
                    </span>
                  </span>
                </button>
              )}

              {supporting.map((video, index) => (
                <button
                  key={video.id}
                  type="button"
                  onClick={() => onOpenVideo(index + 1)}
                  suppressHydrationWarning
                  aria-label={`${labels.playLabel}: ${video.caption}`}
                  data-keep-dark
                  className="group/reel relative min-w-0 overflow-hidden rounded-xl bg-[#0B1F4D] ring-1 ring-white/10 transition-all hover:ring-blue-400/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 active:scale-[0.99]"
                >
                  {loadCover ? (
                    <AssetImage
                      src={cover.image}
                      alt=""
                      aria-hidden
                      baseWidth={960}
                      quality={80}
                      loading="lazy"
                      decoding="async"
                      className={`absolute inset-0 h-full w-full object-cover brightness-[0.62] saturate-[1.14] transition-transform duration-700 ease-out group-hover/reel:scale-[1.06] ${
                        index === 0 ? 'object-[18%_55%]' : 'object-[82%_45%]'
                      }`}
                    />
                  ) : (
                    <span
                      aria-hidden
                      className="absolute inset-0 bg-[radial-gradient(closest-side,rgba(31,58,147,0.5),transparent),linear-gradient(150deg,#16295e,#040b1e)]"
                    />
                  )}
                  <span
                    aria-hidden
                    className={`absolute inset-0 ${
                      index === 0
                        ? 'bg-gradient-to-t from-[#0B1F4D]/95 via-[#0B1F4D]/15 to-transparent'
                        : 'bg-gradient-to-t from-[#0B1F4D]/95 via-[#1F3A93]/25 to-transparent'
                    }`}
                  />
                  <span className="absolute left-2 top-2 text-[8px] font-extrabold uppercase tracking-[0.14em] text-white/55">
                    {String(index + 2).padStart(2, '0')}
                  </span>
                  <span className="absolute right-2 top-2 rounded-full bg-black/55 px-1.5 py-0.5 text-[8px] font-extrabold tabular-nums text-white/75 ring-1 ring-white/15 backdrop-blur">
                    {formatDuration(video.duration)}
                    {labels.secondsLabel}
                  </span>
                  <span className="absolute inset-x-2 bottom-2 flex items-center gap-1.5">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue/90 text-white ring-1 ring-white/25 transition-transform group-hover/reel:scale-110">
                      <Play aria-hidden className="h-2.5 w-2.5 fill-current" />
                    </span>
                    <span className="line-clamp-1 text-[8px] font-bold leading-tight text-white/70">
                      {video.caption}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenPhotos}
            suppressHydrationWarning
            className="mt-5 inline-flex min-h-[44px] w-full items-center gap-2 rounded-full bg-white/[0.05] px-4 text-[12px] font-extrabold text-white/75 ring-1 ring-white/10 transition-all hover:bg-white/[0.08] hover:text-white active:scale-[0.99] md:mt-auto"
          >
            <Images aria-hidden className="h-4 w-4 text-blue-400" />
            {labels.photosLabel}
            <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[10px] tabular-nums text-white/50 ring-1 ring-white/10">
              {event.photos.length}
            </span>
            <ArrowUpRight aria-hidden className="ml-auto h-4 w-4 text-white/35" />
          </button>
        </div>
      </div>
    </article>
  )
}

/* ------------------------------------------------------------------ */
/* EventSection — always rendered; empty shows the honest line         */
/* ------------------------------------------------------------------ */

function EventSection({
  section,
  emptyLabel,
  labels,
  onOpenPhotos,
  onOpenVideo,
}: {
  section: EventsSectionData
  emptyLabel: string
  labels: EventsGalleryLabels
  onOpenPhotos: (eventId: string) => void
  onOpenVideo: (eventId: string, index: number) => void
}) {
  const [active, setActive] = useState(0)
  const touchStart = useRef<number | null>(null)
  const total = section.items.length
  const index = total === 0 ? 0 : Math.min(active, total - 1)
  const go = (delta: number) => {
    if (total <= 1) return
    setActive((current) => {
      const normalized = Math.min(current, total - 1)
      return (normalized + delta + total) % total
    })
  }

  return (
    <div>
      <Reveal>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="flex items-center gap-3 text-2xl font-extrabold tracking-tight text-white md:text-3xl">
            <span
              aria-hidden
              className="h-7 w-1.5 rounded-full bg-blue-400 shadow-[0_0_16px_rgba(37,99,235,0.9)]"
            />
            {section.heading}
          </h2>
          {total > 1 && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => go(-1)}
                suppressHydrationWarning
                aria-label={labels.prevEventLabel}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/[0.05] text-white/55 ring-1 ring-white/10 transition-all hover:bg-white/[0.1] hover:text-white active:scale-95"
              >
                <ChevronLeft aria-hidden className="h-4 w-4" />
              </button>
              <span
                aria-live="polite"
                className="min-w-[3.5rem] text-center text-[10px] font-extrabold tabular-nums text-white/40"
              >
                {index + 1} / {total}
              </span>
              <button
                type="button"
                onClick={() => go(1)}
                suppressHydrationWarning
                aria-label={labels.nextEventLabel}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/[0.05] text-white/55 ring-1 ring-white/10 transition-all hover:bg-white/[0.1] hover:text-white active:scale-95"
              >
                <ChevronRight aria-hidden className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
        <span
          aria-hidden
          className="mt-4 block h-px w-full bg-gradient-to-r from-white/15 via-white/5 to-transparent"
        />
      </Reveal>
      {total === 0 ? (
        <Reveal>
          <div className="mt-5 rounded-[26px] border border-dashed border-white/10 bg-white/[0.02] px-6 py-10 text-center">
            <CalendarDays aria-hidden className="mx-auto h-6 w-6 text-white/20" />
            <p className="mt-3 text-sm font-semibold text-white/45">{emptyLabel}</p>
          </div>
        </Reveal>
      ) : total === 1 ? (
        <Reveal>
          <div className="mt-5">
            <EventFeature
              event={section.items[0]!}
              labels={labels}
              loadCover
              onOpenPhotos={() => onOpenPhotos(section.items[0]!.id)}
              onOpenVideo={(videoIndex) => onOpenVideo(section.items[0]!.id, videoIndex)}
            />
          </div>
        </Reveal>
      ) : (
        <div className="mt-5">
          <div
            role="region"
            aria-roledescription="carousel"
            aria-label={section.heading}
            className="touch-pan-y overflow-hidden"
            onTouchStart={(event) => {
              touchStart.current = event.touches[0]?.clientX ?? null
            }}
            onTouchEnd={(event) => {
              const start = touchStart.current
              const end = event.changedTouches[0]?.clientX
              touchStart.current = null
              if (start == null || end == null) return
              const delta = end - start
              if (Math.abs(delta) < 48) return
              go(delta < 0 ? 1 : -1)
            }}
          >
            <div
              className="flex transition-transform duration-500 ease-out"
              style={{ transform: `translateX(-${index * 100}%)` }}
            >
              {section.items.map((event, i) => (
                <div
                  key={event.id}
                  role="group"
                  aria-roledescription="slide"
                  aria-label={`${section.heading} ${i + 1}`}
                  aria-hidden={i !== index}
                  inert={i !== index}
                  className="w-full shrink-0"
                >
                  <EventFeature
                    event={event}
                    labels={labels}
                    loadCover={Math.abs(i - index) <= 1}
                    onOpenPhotos={() => onOpenPhotos(event.id)}
                    onOpenVideo={(videoIndex) => onOpenVideo(event.id, videoIndex)}
                  />
                </div>
              ))}
            </div>
          </div>
          <div className="mt-3 flex items-center justify-center gap-1.5">
            {section.items.map((event, i) => (
              <button
                key={event.id}
                type="button"
                onClick={() => setActive(i)}
                suppressHydrationWarning
                aria-label={`${section.heading} ${i + 1}`}
                aria-current={i === index ? 'true' : undefined}
                className={`h-1.5 rounded-full transition-all ${
                  i === index ? 'w-6 bg-blue-400' : 'w-1.5 bg-white/20 hover:bg-white/40'
                }`}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* MediaViewer — one event's reels + photos                            */
/* ------------------------------------------------------------------ */

function MediaViewer({
  event,
  labels,
  initialTab,
  initialVideo,
  initialPhoto,
  onClose,
}: {
  event: EventsItem
  labels: EventsGalleryLabels
  initialTab: MediaTab
  initialVideo: number
  initialPhoto: number
  onClose: () => void
}) {
  const closeRef = useRef<HTMLButtonElement | null>(null)
  const [tab, setTab] = useState<MediaTab>(initialTab)
  const [videoIndex, setVideoIndex] = useState(initialVideo)
  const [photoIndex, setPhotoIndex] = useState(initialPhoto)
  const closeHandler = useRef(onClose)
  const currentVideo = event.videos[videoIndex]
  const currentPhoto = event.photos[photoIndex]
  const videoCount = event.videos.length
  const photoCount = event.photos.length

  const step = (delta: number) => {
    if (tab === 'videos') {
      setVideoIndex((index) => (index + delta + videoCount) % videoCount)
    } else {
      setPhotoIndex((index) => (index + delta + photoCount) % photoCount)
    }
  }

  useEffect(() => {
    closeHandler.current = onClose
    closeRef.current?.focus()
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (keyEvent: KeyboardEvent) => {
      if (keyEvent.key === 'Escape') closeHandler.current()
      else if (keyEvent.key === 'ArrowRight') step(1)
      else if (keyEvent.key === 'ArrowLeft') step(-1)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = previous
      window.removeEventListener('keydown', onKey)
    }
    // `step` is intentionally read through the current closure below so arrow
    // keys always move inside the active tab.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, videoCount, photoCount])

  // The data layer already stores a verified duration, but playback is capped
  // again here so no source can ever play past ten seconds.
  const capPlayback = (element: HTMLVideoElement) => {
    if (element.currentTime >= 10) {
      element.pause()
      element.currentTime = 10
    }
  }

  if (!currentVideo || !currentPhoto) return null

  return (
    <div data-keep-dark className="fixed inset-0 z-[80]" role="dialog" aria-modal="true" aria-label={event.name}>
      <button
        type="button"
        aria-label={labels.closeLabel}
        onClick={onClose}
        suppressHydrationWarning
        className="absolute inset-0 cursor-zoom-out bg-black/92 backdrop-blur-sm"
      />
      <div className="relative z-10 mx-auto flex h-full max-w-6xl flex-col px-3 pb-3 pt-4 sm:px-6 sm:pb-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.14em] text-blue-300/80">
              <CalendarDays aria-hidden className="h-3.5 w-3.5" />
              {event.date}
            </p>
            <h2 className="mt-1 text-xl font-black tracking-tight text-white sm:text-2xl">
              {event.name}
            </h2>
            <p className="mt-1 line-clamp-2 max-w-2xl text-[12px] leading-relaxed text-white/55">
              {event.details}
            </p>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            suppressHydrationWarning
            aria-label={labels.closeLabel}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/10 text-white ring-1 ring-white/25 backdrop-blur transition-all hover:bg-blue hover:ring-blue focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white active:scale-95"
          >
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex rounded-full bg-white/[0.06] p-1 ring-1 ring-white/10">
            <button
              type="button"
              onClick={() => setTab('videos')}
              suppressHydrationWarning
              aria-pressed={tab === 'videos'}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-3 text-[11px] font-extrabold transition-all ${
                tab === 'videos' ? 'bg-blue text-white shadow-[0_4px_16px_rgba(31,58,147,0.45)]' : 'text-white/55 hover:text-white'
              }`}
            >
              <Video aria-hidden className="h-3.5 w-3.5" />
              {labels.videosLabel}
              <span className="tabular-nums opacity-70">{videoCount}</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('photos')}
              suppressHydrationWarning
              aria-pressed={tab === 'photos'}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-3 text-[11px] font-extrabold transition-all ${
                tab === 'photos' ? 'bg-blue text-white shadow-[0_4px_16px_rgba(31,58,147,0.45)]' : 'text-white/55 hover:text-white'
              }`}
            >
              <Images aria-hidden className="h-3.5 w-3.5" />
              {labels.photosLabel}
              <span className="tabular-nums opacity-70">{photoCount}</span>
            </button>
          </div>
          {tab === 'videos' && (
            <span className="rounded-full bg-white/[0.05] px-2.5 py-1 text-[9px] font-extrabold uppercase tracking-[0.1em] text-white/45 ring-1 ring-white/10">
              {labels.videoLimitLabel}
            </span>
          )}
        </div>

        <div className="relative mt-3 flex min-h-0 flex-1 items-center justify-center">
          <button
            type="button"
            onClick={() => step(-1)}
            suppressHydrationWarning
            aria-label={tab === 'videos' ? labels.prevVideoLabel : labels.prevLabel}
            className="absolute left-0 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-black/55 text-white ring-1 ring-white/25 backdrop-blur transition-all hover:bg-white/20 active:scale-95 sm:-left-2"
          >
            <ChevronLeft className="h-5 w-5" aria-hidden />
          </button>

          {tab === 'videos' ? (
            <video
              key={currentVideo.id}
              src={currentVideo.src}
              controls
              autoPlay
              playsInline
              preload="metadata"
              onTimeUpdate={(event) => capPlayback(event.currentTarget)}
              onLoadedMetadata={(event) => capPlayback(event.currentTarget)}
              onPlay={(event) => capPlayback(event.currentTarget)}
              className="max-h-[min(56svh,640px)] max-w-full rounded-2xl bg-black shadow-[0_30px_100px_rgba(0,0,0,0.7)] ring-1 ring-white/10"
            />
          ) : (
            <AssetImage
              key={currentPhoto.image}
              src={currentPhoto.image}
              alt={currentPhoto.caption}
              widths={[640, 960, 1280]}
              sizes="(min-width: 1024px) 1024px, 100vw"
              baseWidth={960}
              quality={80}
              decoding="async"
              className="max-h-[min(56svh,640px)] max-w-full rounded-2xl object-contain shadow-[0_30px_100px_rgba(0,0,0,0.7)]"
            />
          )}

          <button
            type="button"
            onClick={() => step(1)}
            suppressHydrationWarning
            aria-label={tab === 'videos' ? labels.nextVideoLabel : labels.nextLabel}
            className="absolute right-0 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-black/55 text-white ring-1 ring-white/25 backdrop-blur transition-all hover:bg-white/20 active:scale-95 sm:-right-2"
          >
            <ChevronRight className="h-5 w-5" aria-hidden />
          </button>
        </div>

        <div className="mt-2 flex items-center justify-between gap-3">
          <p className="min-w-0 truncate text-[13px] font-semibold text-white/65">
            {tab === 'videos' ? currentVideo.caption : currentPhoto.caption}
          </p>
          <p className="shrink-0 text-[12px] font-extrabold tabular-nums text-white/45">
            {tab === 'videos' ? videoIndex + 1 : photoIndex + 1} /{' '}
            {tab === 'videos' ? videoCount : photoCount}
          </p>
        </div>

        <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
          {tab === 'videos'
            ? event.videos.map((video, index) => (
                <button
                  key={video.id}
                  type="button"
                  onClick={() => setVideoIndex(index)}
                  suppressHydrationWarning
                  aria-label={`${labels.playLabel}: ${video.caption}`}
                  aria-current={index === videoIndex ? 'true' : undefined}
                  className={`relative flex h-14 min-w-[128px] flex-1 flex-col justify-between overflow-hidden rounded-xl bg-gradient-to-br from-[#16295e] via-[#0B1F4D] to-canvas p-2 text-left ring-1 transition-all ${
                    index === videoIndex ? 'ring-blue-400' : 'ring-white/10 hover:ring-white/25'
                  }`}
                >
                  <span className="flex items-center gap-1 text-[8px] font-extrabold uppercase tracking-[0.08em] text-white/65">
                    <Play aria-hidden className="h-2.5 w-2.5 fill-current text-blue-400" />
                    {formatDuration(video.duration)}
                    {labels.secondsLabel}
                  </span>
                  <span className="line-clamp-1 text-[9px] font-bold text-white/60">
                    {video.caption}
                  </span>
                </button>
              ))
            : event.photos.map((photo, index) => {
                // Progressive rail: only the active photo and its immediate
                // neighbours fetch an image. The rest are numbered placeholders
                // until the visitor moves towards them.
                const near = Math.abs(index - photoIndex) <= 1
                return (
                  <button
                    key={`${photo.image}-${index}`}
                    type="button"
                    onClick={() => setPhotoIndex(index)}
                    suppressHydrationWarning
                    aria-label={`${labels.photosLabel} ${index + 1}: ${photo.caption}`}
                    aria-current={index === photoIndex ? 'true' : undefined}
                    className={`relative h-14 min-w-16 flex-1 overflow-hidden rounded-xl ring-1 transition-all ${
                      index === photoIndex ? 'ring-blue-400' : 'ring-white/10 hover:ring-white/25'
                    }`}
                  >
                    {near ? (
                      <AssetImage
                        src={photo.image}
                        alt=""
                        baseWidth={160}
                        quality={70}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span className="flex h-full w-full items-center justify-center bg-white/[0.04] text-[10px] font-extrabold tabular-nums text-white/30">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                    )}
                  </button>
                )
              })}
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* EventsSections — page orchestrator                                  */
/* ------------------------------------------------------------------ */

interface OpenState {
  eventId: string
  tab: MediaTab
  videoIndex: number
  photoIndex: number
}

export function EventsSections({ hire, sections, gallery, emptyLabel }: EventsSectionsProps) {
  const [open, setOpen] = useState<OpenState | null>(null)
  const openEvent =
    sections.flatMap((section) => section.items).find((event) => event.id === open?.eventId) ?? null

  return (
    <div className="space-y-12 md:space-y-16">
      <HireBanner hire={hire} />
      {sections.map((section) => (
        <EventSection
          key={section.id}
          section={section}
          emptyLabel={emptyLabel}
          labels={gallery}
          onOpenPhotos={(eventId) =>
            setOpen({ eventId, tab: 'photos', videoIndex: 0, photoIndex: 0 })
          }
          onOpenVideo={(eventId, index) =>
            setOpen({ eventId, tab: 'videos', videoIndex: index, photoIndex: 0 })
          }
        />
      ))}
      {open && openEvent && (
        <MediaViewer
          event={openEvent}
          labels={gallery}
          initialTab={open.tab}
          initialVideo={open.videoIndex}
          initialPhoto={open.photoIndex}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  )
}
