'use client'

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { TouchEvent, SyntheticEvent } from 'react'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { usePrefersReducedMotion, useCoarsePointer } from '../ui/media-hooks'
import { PwaInstallButton } from './pwa-install-button'
import { SectionEyebrow } from '../ui/section-eyebrow'
import { assetUrl } from '@/lib/asset-url.js'

export interface HeroSlide {
  id: string
  caption: string
  accent: string
  poster: string | null
  videoWebm: string | null
  videoMp4: string | null
}

interface HeroCarouselProps {
  eyebrow: string
  pre: string
  post: string
  subheading: string
  ctaLabel: string
  secondaryCtaLabel: string
  carouselLabel: string
  highlightsLabel: string
  showLabel: string
  prevLabel: string
  nextLabel: string
  slides: HeroSlide[]
  installTitle: string
  installCaption: string
  slideSeconds?: number
  wordSeconds?: number
  clipSeconds?: number
}

function hasVideo(slide: HeroSlide) {
  return Boolean(slide.videoWebm ?? slide.videoMp4)
}

export function HeroCarousel({
  eyebrow,
  pre,
  post,
  subheading,
  ctaLabel,
  secondaryCtaLabel,
  carouselLabel,
  highlightsLabel,
  showLabel,
  prevLabel,
  nextLabel,
  installTitle,
  installCaption,
  slides,
  slideSeconds = 7,
  wordSeconds = 3,
  clipSeconds = 10,
}: HeroCarouselProps) {
  const count = slides.length
  const [index, setIndex] = useState(0)
  const [wordIdx, setWordIdx] = useState(0)
  const [held, setHeld] = useState(false)
  const [inView, setInView] = useState(true)
  // Real video lengths once metadata loads: { [slideId]: seconds }.
  const [lengths, setLengths] = useState<Record<string, number>>({})
  const touchX = useRef<number | null>(null)
  const rootRef = useRef<HTMLElement | null>(null)

  const reducedMotion = usePrefersReducedMotion()
  const coarse = useCoarsePointer()
  const motionOK = !reducedMotion
  // No auto-advance on touch devices (NN/g: users scroll past anyway).
  const autoOK = !coarse

  // Effective play length for a slide: real video length capped at
  // `clipSeconds`, defaulting to `clipSeconds` until metadata loads.
  // Gradient slides use `slideSeconds`.
  const effective = useCallback(
    (i: number) => {
      const slide = slides[i]
      if (!slide) return slideSeconds
      if (!hasVideo(slide)) return slideSeconds
      const real = lengths[slide.id]
      if (!real || !Number.isFinite(real)) return clipSeconds
      return Math.min(clipSeconds, real)
    },
    [slides, lengths, slideSeconds, clipSeconds],
  )

  const go = useCallback(
    (dir: 1 | -1) => setIndex((i) => (i + dir + count) % count),
    [count],
  )

  useEffect(() => {
    const el = rootRef.current
    if (!el) return
    const io = new IntersectionObserver(([entry]) => setInView(Boolean(entry?.isIntersecting)), {
      threshold: 0.15,
    })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  // Slide rotation (desktop only, pauses while touched) — follows the
  // effective play length so the progress bar and the cut stay in sync.
  useEffect(() => {
    if (!motionOK || !autoOK || held || !inView || count < 2) return
    const t = setTimeout(() => go(1), effective(index) * 1000)
    return () => clearTimeout(t)
  }, [index, held, inView, motionOK, autoOK, count, go, effective])

  // Accent-word loop: independent 3s timer, not tied to slides or videos.
  useEffect(() => {
    if (!motionOK || !inView || count < 2) return
    const t = setInterval(() => setWordIdx((w) => (w + 1) % count), wordSeconds * 1000)
    return () => clearInterval(t)
  }, [inView, motionOK, count, wordSeconds])

  const onTouchStart = (e: TouchEvent) => {
    touchX.current = e.touches[0]?.clientX ?? null
    setHeld(true)
  }
  const onTouchEnd = (e: TouchEvent) => {
    const start = touchX.current
    touchX.current = null
    setHeld(false)
    const end = e.changedTouches[0]?.clientX
    if (start == null || end == null) return
    const dx = start - end
    if (dx > 40) go(1)
    else if (dx < -40) go(-1)
  }

  const onLoadedMetadata = (e: SyntheticEvent<HTMLVideoElement>) => {
    const v = e.currentTarget
    const id = v.dataset.slideId
    if (id && Number.isFinite(v.duration)) {
      setLengths((prev) => (prev[id] === v.duration ? prev : { ...prev, [id]: v.duration }))
    }
  }

  const onTimeUpdate = (e: SyntheticEvent<HTMLVideoElement>) => {
    // Play only the effective length, then move on — never repeat.
    const v = e.currentTarget
    if (v.currentTime >= effective(index)) go(1)
  }

  const onEnded = () => go(1)

  const active = slides[index] ?? slides[0]
  const word = wordIdx % count
  if (!active) return null
  const fade = motionOK && count > 1

  return (
    <section
      ref={rootRef}
      data-keep-dark
      aria-roledescription="carousel"
      aria-label={carouselLabel}
      className="relative overflow-hidden bg-navy text-white"
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      {/* Slides: stacked crossfade (fluid) — transform + opacity only. */}
      <div className="relative min-h-[92svh]">
        {slides.map((slide, i) => (
          <div
            key={slide.id}
            aria-hidden={i !== index}
            aria-roledescription="slide"
            aria-label={`${i + 1} of ${count}: ${slide.caption}`}
            className="absolute inset-0 overflow-hidden"
            style={{
              opacity: i === index ? 1 : 0,
              pointerEvents: i === index ? 'auto' : 'none',
              transition: fade ? 'opacity 1000ms ease-out' : 'none',
            }}
          >
            {/* Poster flat (videos layer on top when clips exist) */}
            <div
              aria-hidden
              className="hero-drift absolute inset-0"
              style={{
                background: `linear-gradient(180deg, #16295e 0%, #0B1F4D 55%, #060f28 100%)`,
              }}
            />
            <span
              aria-hidden
              className="pointer-events-none absolute -bottom-6 left-0 select-none whitespace-nowrap text-[22vw] font-extrabold leading-none text-white/[0.04] md:text-[10rem]"
            >
              {slide.caption}
            </span>
            {i === index && inView && hasVideo(slide) && (
              <video
                key={slide.id}
                className="hero-drift absolute inset-0 h-full w-full object-cover brightness-[0.95]"
                autoPlay
                muted
                playsInline
                preload="auto"
                poster={slide.poster ? assetUrl(slide.poster, { width: 1280, quality: 75 }) : undefined}
                data-slide-id={slide.id}
                onLoadedMetadata={onLoadedMetadata}
                onTimeUpdate={onTimeUpdate}
                onEnded={onEnded}
              >
                {slide.videoWebm ? <source src={slide.videoWebm} type="video/webm" /> : null}
                {slide.videoMp4 ? <source src={slide.videoMp4} type="video/mp4" /> : null}
              </video>
            )}
          </div>
        ))}
      </div>

      {/* Cinematic grade: whisper of navy so footage matches the hero. */}
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-navy/5" />

      {/* Readability scrims: strong only where text sits, sheer elsewhere. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-canvas/95 via-canvas/20 to-transparent"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-gradient-to-r from-canvas/80 via-canvas/30 to-transparent"
      />

      {/* Content */}
      <div className="absolute inset-0 flex items-end">
        <div className="mx-auto w-full max-w-5xl px-5 pb-28 pt-28 md:pb-28">
          <SectionEyebrow>
            {`${eyebrow} · ${active.caption}`}
          </SectionEyebrow>
          <h1 className="mt-3 max-w-3xl text-[clamp(2.75rem,12vw,4rem)] font-extrabold leading-[1.02] tracking-tight drop-shadow-[0_2px_16px_rgba(6,15,40,0.9)] md:text-6xl">
            {pre}{' '}
            <span
              aria-hidden
              className="relative inline-grid overflow-hidden text-left align-bottom text-red"
            >
              {slides.map((slide, i) => (
                <span
                  key={slide.id}
                  aria-hidden={i !== word}
                  className={`col-start-1 row-start-1 whitespace-nowrap transition-opacity duration-300 ${
                    i === word ? 'visible opacity-100' : 'invisible opacity-0'
                  }`}
                >
                  {slide.accent}
                </span>
              ))}
            </span>{' '}
            {post}
          </h1>
          <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-white/75 md:text-base">
            {subheading}
          </p>
          <div className="mt-6 grid gap-3 sm:flex sm:flex-wrap">
            <Link
              href="/dashboard"
              className="rounded-full bg-blue px-6 py-3.5 text-center text-sm font-bold text-white transition-transform hover:scale-[1.02] active:scale-[0.98]"
            >
              {ctaLabel}
            </Link>
            <Link
              href="/about"
              className="hidden rounded-full border border-white/40 bg-white/10 px-6 py-3.5 text-center text-sm font-bold text-white backdrop-blur transition-colors hover:bg-white/20 sm:inline-block"
            >
              {secondaryCtaLabel}
            </Link>
            <div className="sm:hidden">
              <PwaInstallButton
                title={installTitle}
                caption={installCaption}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Controls */}
      {count > 1 && (
        <div className="absolute inset-x-0 bottom-0">
          <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 pb-6">
            <div className="flex flex-1 gap-2" role="tablist" aria-label={highlightsLabel}>
              {slides.map((slide, i) => (
                <button
                  key={slide.id}
                  type="button"
                  role="tab"
                  suppressHydrationWarning
                  aria-selected={i === index}
                  aria-label={`${showLabel} ${slide.caption}`}
                  onClick={() => setIndex(i)}
                  className="h-11 flex-1 rounded-full py-4"
                >
                  <span className="relative block h-1 overflow-hidden rounded-full bg-white/20">
                    {i === index ? (
                      <>
                        {/* Always-visible red base: the diagonal reads on every
                            device, even where the progress sweep is paused. */}
                        <span
                          aria-hidden
                          className="absolute inset-0 rounded-full bg-gradient-to-r from-blue/70 via-[#7aa2ff]/70 to-red/70"
                        />
                        <span
                          key={`bar-${index}-${held}-${autoOK}-${effective(index)}`}
                          className="hero-progress absolute inset-0 block origin-left rounded-full bg-gradient-to-r from-blue via-[#7aa2ff] to-red"
                          style={{
                            animationDuration: `${effective(i)}s`,
                            animationPlayState: held || !autoOK || !motionOK ? 'paused' : 'running',
                          }}
                        />
                      </>
                    ) : (
                      <span
                        className={`block h-full rounded-full ${i < index ? 'bg-white/60' : 'bg-transparent'}`}
                      />
                    )}
                  </span>
                </button>
              ))}
            </div>
            <div className="hidden items-center gap-3 sm:flex">
              <span aria-hidden className="text-xs font-bold tabular-nums text-white/60">
                {String(index + 1).padStart(2, '0')} / {String(count).padStart(2, '0')}
              </span>
              <button
                type="button"
                onClick={() => go(-1)}
                suppressHydrationWarning
                aria-label={prevLabel}
                className="flex h-11 w-11 items-center justify-center rounded-full border border-white/25 text-white transition-colors hover:bg-white/10"
              >
                <ArrowLeft className="h-5 w-5" aria-hidden />
              </button>
              <button
                type="button"
                onClick={() => go(1)}
                suppressHydrationWarning
                aria-label={nextLabel}
                className="flex h-11 w-11 items-center justify-center rounded-full border border-white/25 text-white transition-colors hover:bg-white/10"
              >
                <ArrowRight className="h-5 w-5" aria-hidden />
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
