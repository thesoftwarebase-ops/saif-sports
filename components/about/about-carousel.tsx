'use client'

/*
 * About hero carousel: image-only counterpart to the home video hero.
 * One self-contained component owns the whole first-impression block:
 *
 *   1. AboutSlide  — one stacked image panel with a caption plate.
 *   2. AboutCarousel — crossfade stage, auto-rotation on desktop only,
 *                      swipe on touch, arrows + tab bars on desktop,
 *                      progress sweep that pauses while held, and an
 *                      accent word that cross-fades with the slides.
 *
 * Optimizations: transform/opacity only; non-active slides are
 * pointer-events:none and aria-hidden; images preload; autoplay is
 * disabled for coarse pointers and reduced motion; the timer pauses
 * when the section leaves the viewport.
 *
 * Every word arrives via props from `data/site.js` — nothing hardcoded.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import type { TouchEvent } from 'react'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { usePrefersReducedMotion, useCoarsePointer } from '../ui/media-hooks'
import { SectionEyebrow } from '../ui/section-eyebrow'
import { AssetImage } from '@/components/ui/asset-image'

export interface AboutSlide {
  id: string
  caption: string
  accent: string
  image: string
}

interface AboutCarouselProps {
  eyebrow: string
  pre: string
  post: string
  subheading: string
  slides: AboutSlide[]
  carouselLabel: string
  slidesLabel: string
  showLabel: string
  prevLabel: string
  nextLabel: string
  slideSeconds?: number
}

/* ------------------------------------------------------------------ */
/* AboutSlide — one stacked image panel                                */
/* ------------------------------------------------------------------ */

function AboutSlide({ slide, active, position }: { slide: AboutSlide; active: boolean; position: number }) {
  return (
    <div
      aria-hidden={!active}
      aria-roledescription="slide"
      aria-label={`${position} of ${slide.caption}`}
      className="absolute inset-0 overflow-hidden"
      style={{
        opacity: active ? 1 : 0,
        pointerEvents: active ? 'auto' : 'none',
        transition: 'opacity 900ms ease-out',
      }}
    >
      {/* Full-bleed cover, biased to the top of frame so faces stay in.
          Delivery transform only — the owner's original file is untouched. */}
      <AssetImage
        src={slide.image}
        alt={slide.caption}
        widths={[640, 960, 1280, 1600]}
        sizes="100vw"
        baseWidth={1280}
        quality={75}
        loading={active ? 'eager' : 'lazy'}
        fetchPriority={active ? 'high' : undefined}
        decoding="async"
        className="hero-media absolute inset-0 h-full w-full object-cover [object-position:center_20%]"
      />
      {/* Readability scrims: sheer wash + floor + side anchors */}
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-navy/10" />
      <div
        aria-hidden
        className="hero-scrim-bottom pointer-events-none absolute inset-0 bg-gradient-to-t from-canvas/95 via-canvas/20 to-transparent"
      />
      <div
        aria-hidden
        className="hero-scrim-left pointer-events-none absolute inset-0 bg-gradient-to-r from-canvas/80 via-canvas/35 to-canvas/10"
      />
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* AboutCarousel — stage + controls                                    */
/* ------------------------------------------------------------------ */

export function AboutCarousel({
  eyebrow,
  pre,
  post,
  subheading,
  slides,
  carouselLabel,
  slidesLabel,
  showLabel,
  prevLabel,
  nextLabel,
  slideSeconds = 7,
}: AboutCarouselProps) {
  const count = slides.length
  const [index, setIndex] = useState(0)
  const [held, setHeld] = useState(false)
  const [inView, setInView] = useState(true)
  const rootRef = useRef<HTMLElement | null>(null)
  const touchX = useRef<number | null>(null)

  const reducedMotion = usePrefersReducedMotion()
  const coarse = useCoarsePointer()
  const motionOK = !reducedMotion
  // No auto-advance on touch devices — users scroll past anyway.
  const autoOK = !coarse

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

  useEffect(() => {
    if (!motionOK || !autoOK || held || !inView || count < 2) return
    const t = setTimeout(() => go(1), slideSeconds * 1000)
    return () => clearTimeout(t)
  }, [index, held, inView, motionOK, autoOK, count, go, slideSeconds])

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

  const active = slides[index] ?? slides[0]
  if (!active) return null

  return (
    <section
      ref={rootRef}
      data-keep-dark
      aria-roledescription="carousel"
      aria-label={carouselLabel}
      className="public-hero about-hero relative overflow-hidden bg-canvas text-white"
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      {/* Stacked slides */}
      <div className="relative min-h-[88svh]">
        {slides.map((slide, i) => (
          <AboutSlide key={slide.id} slide={slide} active={i === index} position={i + 1} />
        ))}
      </div>

      {/* Content block: docked just above the controls */}
      <div className="pointer-events-none absolute inset-0 flex items-end">
        <div className="hero-copy mx-auto w-full max-w-5xl px-5 pb-28 pt-16">
          <SectionEyebrow>{eyebrow}</SectionEyebrow>
          <h1 className="mt-3 max-w-3xl text-[clamp(2.5rem,10vw,3.75rem)] font-extrabold leading-[1.04] tracking-tight drop-shadow-[0_2px_16px_rgba(6,15,40,0.9)] md:text-5xl">
            {pre}{' '}
            <span
              aria-hidden
              className="relative inline-block text-left align-bottom text-blue-400"
            >
              {slides.map((slide, i) => (
                <span
                  key={slide.id}
                  aria-hidden={i !== index}
                  className={`transition-opacity duration-500 ${
                    i === index
                      ? 'relative visible opacity-100'
                      : 'absolute inset-0 invisible opacity-0'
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
        </div>
      </div>

      {/* Controls: tab bars (all sizes) + arrows/counter (desktop) */}
      {count > 1 && (
        <div className="absolute inset-x-0 bottom-0">
          <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 pb-10">
            <div className="flex flex-1 gap-2" role="tablist" aria-label={slidesLabel}>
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
                        <span
                          aria-hidden
                          className="absolute inset-0 rounded-full bg-gradient-to-r from-blue/70 via-[#7aa2ff]/70 to-blue-400/70"
                        />
                        <span
                          key={`bar-${index}-${held}-${autoOK}`}
                          className="hero-progress absolute inset-0 block origin-left rounded-full bg-gradient-to-r from-blue via-[#7aa2ff] to-blue-400"
                          style={{
                            animationDuration: `${slideSeconds}s`,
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
            <div className="flex shrink-0 items-center gap-2 sm:gap-3">
              <span aria-hidden className="hidden text-xs font-bold tabular-nums text-white/60 min-[380px]:inline">
                {String(index + 1).padStart(2, '0')} / {String(count).padStart(2, '0')}
              </span>
              <button
                type="button"
                onClick={() => go(-1)}
                suppressHydrationWarning
                aria-label={prevLabel}
                className="flex h-10 w-10 items-center justify-center rounded-full border border-white/25 text-white transition-colors hover:bg-white/10 sm:h-11 sm:w-11"
              >
                <ArrowLeft className="h-5 w-5" aria-hidden />
              </button>
              <button
                type="button"
                onClick={() => go(1)}
                suppressHydrationWarning
                aria-label={nextLabel}
                className="flex h-10 w-10 items-center justify-center rounded-full border border-white/25 text-white transition-colors hover:bg-white/10 sm:h-11 sm:w-11"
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
