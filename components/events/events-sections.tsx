'use client'

/*
 * Events sections: hire banner, per-event cards, per-event lightbox. One
 * self-contained component owns everything below the hero:
 *
 *   1. HireBanner   — rent-the-turf card with an Enquire CTA (/enquiry).
 *   2. EventSection — one block per section, ALWAYS rendered: heading,
 *                     then event cards — or an honest empty line when the
 *                     section holds nothing (Ongoing stays visible).
 *   3. EventCard    — one event: cover photo, name, date chip, photo
 *                     count. Opens the lightbox on THAT EVENT'S photos.
 *   4. Lightbox     — fullscreen gallery over the open event's photos:
 *                     caption + details, arrows, counter, Escape/arrow
 *                     keys, backdrop close, scroll-lock, focus management.
 *
 * Every word arrives via props from `data/site.js` — nothing hardcoded.
 */

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, Images, Megaphone, X } from 'lucide-react'
import { Reveal } from '@/components/ui/reveal'

export interface EventsPhoto {
  image: string
  caption: string
}

export interface EventsItem {
  id: string
  name: string
  date: string
  details: string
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
}

interface EventsSectionsProps {
  emptyLabel: string
  hire: EventsHire
  sections: EventsSectionData[]
  gallery: EventsGalleryLabels
}

/* ------------------------------------------------------------------ */
/* HireBanner — rent the turf                                          */
/* ------------------------------------------------------------------ */

function HireBanner({ hire }: { hire: EventsHire }) {
  return (
    <Reveal>
      <div className="relative overflow-hidden rounded-3xl bg-white/[0.04] p-6 ring-1 ring-white/10 transition-colors hover:ring-white/20 md:p-8">
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-10 top-0 h-[2px] rounded-full bg-gradient-to-r from-transparent via-red to-transparent"
        />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
          <span
            aria-hidden
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-red/15 ring-1 ring-red/50"
          >
            <Megaphone className="h-7 w-7 text-red" />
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
            className="inline-flex min-h-[52px] shrink-0 items-center justify-center rounded-full bg-red px-8 text-[15px] font-bold text-white shadow-[0_8px_32px_rgba(220,38,38,0.5)] transition-all hover:scale-[1.03] active:scale-[0.98]"
          >
            {hire.ctaLabel}
          </Link>
        </div>
      </div>
    </Reveal>
  )
}

/* ------------------------------------------------------------------ */
/* EventCard — one event: cover, name, date, count                     */
/* ------------------------------------------------------------------ */

function EventCard({
  event,
  viewLabel,
  onOpen,
}: {
  event: EventsItem
  viewLabel: string
  onOpen: () => void
}) {
  // Title image = first photo, by backend contract. Nothing to show —
  // the card simply opens on it.
  const cover = event.photos[0]
  if (!cover) return null
  return (
    <button
      type="button"
      onClick={onOpen}
      suppressHydrationWarning
      aria-label={`${event.name}, ${event.date}, ${event.photos.length} photos`}
      className="group relative block aspect-[4/3] w-full overflow-hidden rounded-2xl bg-white/[0.04] text-left ring-1 ring-white/10 transition-all hover:ring-white/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-[0.99]"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={cover.image}
        alt=""
        loading="lazy"
        decoding="async"
        className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.05]"
      />
      <span
        aria-hidden
        className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-transparent"
      />
      <span className="absolute inset-x-0 top-0 flex items-center justify-between p-4">
        <span className="flex items-center gap-1.5 rounded-full bg-black/55 px-3 py-1.5 text-xs font-extrabold text-white ring-1 ring-white/20 backdrop-blur">
          <CalendarDays aria-hidden className="h-3.5 w-3.5 text-red" />
          {event.date}
        </span>
        <span className="flex items-center gap-1.5 rounded-full bg-black/55 px-3 py-1.5 text-xs font-extrabold tabular-nums text-white/80 ring-1 ring-white/20 backdrop-blur">
          <Images aria-hidden className="h-3.5 w-3.5" />
          {event.photos.length}
        </span>
      </span>
      <span className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-5">
        <span className="min-w-0 text-lg font-extrabold tracking-tight text-white">
          {event.name}
        </span>
        <span
          aria-hidden
          className="shrink-0 rounded-full bg-red px-4 py-2 text-[13px] font-extrabold text-white opacity-0 shadow-[0_8px_24px_rgba(220,38,38,0.5)] transition-all duration-300 group-hover:opacity-100"
        >
          {viewLabel}
        </span>
      </span>
    </button>
  )
}

/* ------------------------------------------------------------------ */
/* EventSection — always rendered; empty shows the honest line         */
/* ------------------------------------------------------------------ */

function EventSection({
  section,
  emptyLabel,
  viewLabel,
  onOpenEvent,
}: {
  section: EventsSectionData
  emptyLabel: string
  viewLabel: string
  onOpenEvent: (eventId: string) => void
}) {
  return (
    <div>
      <Reveal>
        <h2 className="flex items-center gap-2.5 text-xs font-extrabold uppercase tracking-[0.24em] text-white/45">
          <span
            aria-hidden
            className="h-4 w-1 rounded-full bg-red shadow-[0_0_12px_rgba(220,38,38,0.9)]"
          />
          {section.heading}
        </h2>
      </Reveal>
      {section.items.length === 0 ? (
        <Reveal>
          <p className="mt-4 rounded-2xl bg-white/[0.03] px-5 py-6 text-center text-sm font-semibold text-white/45 ring-1 ring-white/8">
            {emptyLabel}
          </p>
        </Reveal>
      ) : (
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {section.items.map((event, i) => (
            <Reveal key={event.id} delayMs={i * 80}>
              <EventCard event={event} viewLabel={viewLabel} onOpen={() => onOpenEvent(event.id)} />
            </Reveal>
          ))}
        </div>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Lightbox — one event's photos + details                             */
/* ------------------------------------------------------------------ */

function Lightbox({
  event,
  labels,
  onClose,
}: {
  event: EventsItem
  labels: EventsGalleryLabels
  onClose: () => void
}) {
  const closeRef = useRef<HTMLButtonElement | null>(null)
  const [photo, setPhoto] = useState(0)
  const closeHandler = useRef(onClose)
  const current = event.photos[photo]

  useEffect(() => {
    closeHandler.current = onClose
    closeRef.current?.focus()
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeHandler.current()
      else if (e.key === 'ArrowRight') setPhoto((p) => (p + 1) % event.photos.length)
      else if (e.key === 'ArrowLeft')
        setPhoto((p) => (p - 1 + event.photos.length) % event.photos.length)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = previous
      window.removeEventListener('keydown', onKey)
    }
  }, [event.photos.length, onClose])

  if (!current) return null

  return (
    <div className="fixed inset-0 z-[80]" role="dialog" aria-modal="true" aria-label={event.name}>
      <button
        type="button"
        aria-label={labels.closeLabel}
        onClick={onClose}
        suppressHydrationWarning
        className="absolute inset-0 cursor-zoom-out bg-black/92 backdrop-blur-sm"
      />
      <button
        ref={closeRef}
        type="button"
        onClick={onClose}
        suppressHydrationWarning
        aria-label={labels.closeLabel}
        className="absolute right-4 top-4 z-10 flex h-12 w-12 items-center justify-center rounded-full bg-white/10 text-white ring-1 ring-white/25 backdrop-blur transition-all hover:bg-red hover:ring-red focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white active:scale-95"
      >
        <X className="h-5 w-5" aria-hidden />
      </button>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        key={current.image}
        src={current.image}
        alt={current.caption}
        className="absolute inset-0 m-auto max-h-[68svh] w-auto max-w-[92vw] rounded-2xl object-contain shadow-[0_30px_100px_rgba(0,0,0,0.7)]"
      />
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-transparent px-5 pb-6 pt-14">
        <p className="text-base font-extrabold tracking-tight text-white">
          {event.name} · {event.date}
        </p>
        <p className="mt-1 max-w-2xl text-sm leading-relaxed text-white/65">{event.details}</p>
        <div className="mt-3 flex items-center justify-between gap-3">
          <p className="text-[13px] font-semibold text-white/60">
            {current.caption} · {photo + 1} / {event.photos.length}
          </p>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setPhoto((p) => (p - 1 + event.photos.length) % event.photos.length)}
              suppressHydrationWarning
              aria-label={labels.prevLabel}
              className="flex h-12 w-12 items-center justify-center rounded-full bg-white/10 text-white ring-1 ring-white/25 backdrop-blur transition-all hover:bg-white/20 active:scale-95"
            >
              <ChevronLeft className="h-5 w-5" aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => setPhoto((p) => (p + 1) % event.photos.length)}
              suppressHydrationWarning
              aria-label={labels.nextLabel}
              className="flex h-12 w-12 items-center justify-center rounded-full bg-white/10 text-white ring-1 ring-white/25 backdrop-blur transition-all hover:bg-white/20 active:scale-95"
            >
              <ChevronRight className="h-5 w-5" aria-hidden />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* EventsSections — page orchestrator                                  */
/* ------------------------------------------------------------------ */

export function EventsSections({ hire, sections, gallery, emptyLabel }: EventsSectionsProps) {
  const [openId, setOpenId] = useState<string | null>(null)
  const openEvent =
    sections.flatMap((section) => section.items).find((event) => event.id === openId) ?? null

  return (
    <div className="space-y-12 md:space-y-16">
      <HireBanner hire={hire} />
      {sections.map((section) => (
        <EventSection
          key={section.id}
          section={section}
          emptyLabel={emptyLabel}
          viewLabel={gallery.viewLabel}
          onOpenEvent={(eventId) => setOpenId(eventId)}
        />
      ))}
      {openEvent && (
        <Lightbox event={openEvent} labels={gallery} onClose={() => setOpenId(null)} />
      )}
    </div>
  )
}
