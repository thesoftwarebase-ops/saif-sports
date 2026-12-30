'use client'

/*
 * About video ("Inside the turf"): owner walkthrough, paused by default.
 * One self-contained component owns the whole section:
 *
 *   1. Copy column  — eyebrow, accent heading, body, red-tick checklist.
 *   2. VideoFrame   — portrait 9:16 panel in a gradient ring, local poster
 *                     frame and `preload="none"` so the 4MB file never
 *                     downloads until play and the frame never collapses.
 *   3. CenterPlay   — oversized play button over the paused frame.
 *   4. ControlBar   — play/pause pill, mute/unmute pill, elapsed/total
 *                     time, and a thin progress sweep.
 *
 * Performance: no autoplay, `preload="none"` beneath the play button,
 * transform/opacity-only motion, timer-free progress
 * (driven by `timeupdate`). Starts muted; sound is one explicit tap away
 * (browsers require the gesture anyway).
 *
 * Every word arrives via props from `data/site.js` — nothing hardcoded.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import type { SyntheticEvent } from 'react'
import { Clock, Pause, Play, Volume2, VolumeX } from 'lucide-react'
import { Reveal } from '@/components/ui/reveal'
import { SectionEyebrow } from '@/components/ui/section-eyebrow'
import { AccentHeading } from '@/components/ui/accent-heading'

/**
 * Poster frame captured from the portrait walkthrough (576x1024). ImageKit
 * used to derive this on the CDN; local media has no thumbnail service, so
 * the frame ships beside the default video and reserves its 9:16 box.
 */
const VIDEO_POSTER = '/videos/about/about-portrait-poster.webp'

export interface AboutVideoSection {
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

/** Seconds → "m:ss" for the elapsed/total readout. */
function formatTime(total: number) {
  if (!Number.isFinite(total) || total < 0) return '0:00'
  const minutes = Math.floor(total / 60)
  const seconds = Math.floor(total % 60)
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}

/* ------------------------------------------------------------------ */
/* CenterPlay — oversized button over the paused frame                 */
/* ------------------------------------------------------------------ */

function CenterPlay({ label, onPlay }: { label: string; onPlay: () => void }) {
  return (
    <button
      type="button"
      onClick={onPlay}
      aria-label={label}
      suppressHydrationWarning
      className="group absolute inset-0 flex items-center justify-center focus-visible:outline-none"
    >
      <span className="relative flex h-24 w-24 items-center justify-center">
        <span
          aria-hidden
          className="absolute inset-0 animate-ping rounded-full bg-blue-400/30 [animation-duration:2.4s]"
        />
        <span
          aria-hidden
          className="absolute inset-2 animate-ping rounded-full bg-blue-400/20 [animation-duration:2.4s] [animation-delay:0.4s]"
        />
        <span
          aria-hidden
          className="absolute inset-0 rounded-full bg-gradient-to-br from-blue via-[#7aa2ff] to-blue-400 p-[2px] shadow-[0_0_60px_rgba(37,99,235,0.5)]"
        >
          <span className="flex h-full w-full items-center justify-center rounded-full bg-blue transition-transform duration-300 group-hover:scale-105 group-active:scale-95" />
        </span>
        <Play aria-hidden className="relative ml-1 h-9 w-9 fill-white text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.5)]" />
      </span>
    </button>
  )
}

/* ------------------------------------------------------------------ */
/* AboutVideo — section orchestrator                                   */
/* ------------------------------------------------------------------ */

export function AboutVideo({ section }: { section: AboutVideoSection }) {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const [playing, setPlaying] = useState(false)
  const [muted, setMuted] = useState(true)
  const [elapsed, setElapsed] = useState(0)
  const [total, setTotal] = useState(0)

  // Keep the element's muted flag in sync (React mutes via property).
  useEffect(() => {
    if (videoRef.current) videoRef.current.muted = muted
  }, [muted])

  const togglePlay = useCallback(() => {
    const video = videoRef.current
    if (!video) return
    if (video.paused) void video.play().catch(() => undefined)
    else video.pause()
  }, [])

  const toggleMute = useCallback(() => setMuted((m) => !m), [])

  const seekTo = useCallback(
    (ratio: number) => {
      const video = videoRef.current
      if (!video || !Number.isFinite(video.duration)) return
      video.currentTime = Math.min(Math.max(ratio, 0), 1) * video.duration
    },
    [],
  )

  const onSeekClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    const track = e.currentTarget.getBoundingClientRect()
    if (track.width <= 0) return
    seekTo((e.clientX - track.left) / track.width)
  }

  const onSeekKey = (e: React.KeyboardEvent) => {
    const video = videoRef.current
    if (!video) return
    if (e.key === 'ArrowRight') {
      e.preventDefault()
      video.currentTime = Math.min(video.currentTime + 5, video.duration || video.currentTime + 5)
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault()
      video.currentTime = Math.max(video.currentTime - 5, 0)
    }
  }

  const onTimeUpdate = (e: SyntheticEvent<HTMLVideoElement>) => {
    const video = e.currentTarget
    setElapsed(video.currentTime)
    if (Number.isFinite(video.duration)) setTotal(video.duration)
  }

  const progress = total > 0 ? Math.min(elapsed / total, 1) : 0

  return (
    <section
      aria-label={section.videoLabel}
      className="relative overflow-hidden bg-canvas py-16 text-white md:py-24"
    >
      {/* Ambient stage */}
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(50%_40%_at_85%_20%,rgba(31,58,147,0.4),transparent_70%),radial-gradient(35%_30%_at_10%_85%,rgba(37,99,235,0.14),transparent_70%)]"
      />
      <div className="relative mx-auto grid max-w-5xl items-center gap-10 px-4 md:grid-cols-2 md:gap-12">
        {/* Copy column */}
        <div>
          <Reveal>
            <SectionEyebrow>{section.eyebrow}</SectionEyebrow>
          </Reveal>
          <Reveal delayMs={80}>
            <AccentHeading
              text={section.heading}
              accent={section.accent}
              dark
              size="text-3xl md:text-4xl"
            />
          </Reveal>
          <Reveal delayMs={140}>
            <p className="mt-4 text-[15px] leading-relaxed text-white/70 md:text-base">
              {section.body}
            </p>
          </Reveal>
          <Reveal delayMs={200}>
            <ul className="mt-6">
              {section.points.map((point, i) => (
                <li
                  key={point}
                  className="flex min-h-[52px] items-center gap-3 border-b border-white/8 text-[15px] font-bold"
                >
                  <span
                    aria-hidden
                    className="w-7 shrink-0 text-xs font-extrabold tabular-nums tracking-widest text-white/25"
                  >
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <span
                    aria-hidden
                    className="h-5 w-1 shrink-0 rounded-full bg-blue-400 shadow-[0_0_12px_rgba(37,99,235,0.9)]"
                  />
                  {point}
                </li>
              ))}
            </ul>
          </Reveal>
        </div>

        {/* Video column */}
        <Reveal delayMs={120}>
          <div data-keep-dark className="group/frame relative mx-auto w-full max-w-[340px]">
            {/* Back slab: folded navy sheet for depth */}
            <span
              aria-hidden
              className="absolute -inset-2 rotate-2 rounded-[30px] bg-gradient-to-br from-[#16295e] to-chrome ring-1 ring-white/10 transition-transform duration-500 group-hover/frame:rotate-3"
            />
            <div className="relative rounded-[26px] bg-gradient-to-br from-blue via-[#7aa2ff] to-blue-400 p-[2px] shadow-[0_20px_80px_rgba(31,58,147,0.45)] transition-transform duration-500 group-hover/frame:scale-[1.01]">
              <div className="relative overflow-hidden rounded-[24px] bg-black">
                <video
                  ref={videoRef}
                  src={section.video.src}
                  aria-label={section.videoLabel}
                  playsInline
                  preload="none"
                  poster={VIDEO_POSTER}
                  onPlay={() => setPlaying(true)}
                  onPause={() => setPlaying(false)}
                  onEnded={() => setPlaying(false)}
                  onTimeUpdate={onTimeUpdate}
                  onLoadedMetadata={(e) => {
                    const duration = e.currentTarget.duration
                    if (Number.isFinite(duration)) setTotal(duration)
                  }}
                  className="aspect-[9/16] h-auto max-h-[72svh] w-full object-contain"
                />
                {!playing && <CenterPlay label={section.playLabel} onPlay={togglePlay} />}

                {/* Duration badge: live from metadata, no mock needed */}
                {total > 0 && (
                  <span
                    aria-hidden
                    className="absolute right-3 top-3 flex items-center gap-1.5 rounded-full bg-black/60 px-3 py-1.5 text-xs font-extrabold tabular-nums text-white backdrop-blur ring-1 ring-white/20"
                  >
                    <Clock className="h-3.5 w-3.5 text-blue-400" />
                    {formatTime(total)}
                  </span>
                )}

                {/* Bottom control bar */}
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent px-4 pb-3 pt-10">
                  <button
                    type="button"
                    onClick={onSeekClick}
                    onKeyDown={onSeekKey}
                    suppressHydrationWarning
                    aria-label={`${section.seekLabel}, ${formatTime(elapsed)} of ${formatTime(total)}`}
                    className="mb-3 block h-5 w-full cursor-pointer rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
                  >
                    <span aria-hidden className="block h-1 overflow-hidden rounded-full bg-white/20">
                      <span
                        className="block h-full origin-left rounded-full bg-gradient-to-r from-blue via-[#7aa2ff] to-blue-400"
                        style={{ transform: `scaleX(${progress})` }}
                      />
                    </span>
                  </button>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={togglePlay}
                      suppressHydrationWarning
                      aria-label={playing ? section.pauseLabel : section.playLabel}
                      className="flex h-11 min-w-11 items-center justify-center gap-2 rounded-full bg-white px-4 text-sm font-extrabold text-navy shadow-[0_0_20px_rgba(255,255,255,0.3)] transition-transform hover:scale-[1.04] active:scale-95"
                    >
                      {playing ? (
                        <Pause aria-hidden className="h-4 w-4 fill-navy" />
                      ) : (
                        <Play aria-hidden className="ml-0.5 h-4 w-4 fill-navy" />
                      )}
                      {playing ? section.pauseLabel : section.playLabel}
                    </button>
                    <button
                      type="button"
                      onClick={toggleMute}
                      suppressHydrationWarning
                      aria-label={muted ? section.unmuteLabel : section.muteLabel}
                      aria-pressed={muted}
                      className={`flex h-11 items-center gap-2 rounded-full px-4 text-sm font-extrabold backdrop-blur transition-all active:scale-95 ${
                        muted
                          ? 'bg-white/10 text-white ring-1 ring-white/25 hover:bg-white/20'
                          : 'bg-white text-navy shadow-[0_0_20px_rgba(255,255,255,0.3)] hover:scale-[1.04]'
                      }`}
                    >
                      {muted ? (
                        <VolumeX aria-hidden className="h-4 w-4" />
                      ) : (
                        <Volume2 aria-hidden className="h-4 w-4" />
                      )}
                      {muted ? section.unmuteLabel : section.muteLabel}
                    </button>
                    <span
                      aria-hidden
                      className="ml-auto text-xs font-bold tabular-nums text-white/70"
                    >
                      {formatTime(elapsed)} / {formatTime(total)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  )
}
