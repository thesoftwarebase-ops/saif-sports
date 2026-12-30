'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

function AndroidGlyph({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden>
      <path d="M17.5 9.1c.1-.1.2-.3.1-.5l-1-1.7c-.1-.2-.4-.3-.6-.2-.2.1-.3.4-.2.6l1 1.7h-2.5v-.5c0-.3-.2-.5-.5-.5h-3.6c-.3 0-.5.2-.5.5v.5H6.2l1-1.7c.1-.2 0-.5-.2-.6-.2-.1-.5 0-.6.2l-1 1.7c-.1.2 0 .4.1.5C3.9 10 3 11.9 3 14v5.5c0 .8.7 1.5 1.5 1.5h15c.8 0 1.5-.7 1.5-1.5V14c0-2.1-.9-4-2.5-4.9zM8.5 15.5c-.8 0-1.5-.7-1.5-1.5s.7-1.5 1.5-1.5 1.5.7 1.5 1.5-.7 1.5-1.5 1.5zm7 0c-.8 0-1.5-.7-1.5-1.5s.7-1.5 1.5-1.5 1.5.7 1.5 1.5-.7 1.5-1.5 1.5z" />
    </svg>
  )
}

function AppleGlyph({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden>
      <path d="M17.05 12.54c0-2.4 1.96-3.55 2.05-3.82-1.12-1.64-2.86-1.86-3.48-1.89-1.48-.15-2.89.87-3.64.87-.75 0-1.9-.85-3.13-.83-1.61.02-3.1.94-3.93 2.38-1.68 2.9-.43 7.2 1.2 9.56.8 1.15 1.75 2.45 3 2.4 1.2-.05 1.66-.78 3.12-.78s1.87.78 3.14.76c1.3-.02 2.12-1.18 2.91-2.34.92-1.34 1.3-2.64 1.32-2.7-.03-.02-2.63-1.01-2.66-3.61zM14.16 5.4c.66-.8 1.1-1.91 1.08-3.02-1.05.04-2.32.7-3.07 1.58-.68.78-1.27 2.03-1.11 3.23 1.17.09 2.37-.6 3.1-1.79z" />
    </svg>
  )
}

/**
 * Single PWA install pill (mobile hero): full-width rounded pill carrying
 * both OS glyphs and a two-line label. One app, one button.
 * Fires the install prompt when the browser offers one,
 * otherwise opens the install guide.
 */
export function PwaInstallButton({
  className = '',
  title,
  caption,
}: {
  className?: string
  title: string
  caption: string
}) {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null)
  const [installed, setInstalled] = useState(false)

  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault()
      setDeferred(event as BeforeInstallPromptEvent)
    }
    const onInstalled = () => {
      setInstalled(true)
      setDeferred(null)
    }
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  if (installed) return null

  const inner = (
    <>
      <span className="flex shrink-0 items-center gap-2 rounded-xl bg-white/10 px-2.5 py-2 ring-1 ring-white/15" aria-hidden>
        <AndroidGlyph className="h-[22px] w-[22px] text-white drop-shadow-[0_0_8px_rgba(255,255,255,0.35)]" />
        <span className="h-5 w-px bg-gradient-to-b from-transparent via-white/40 to-transparent" aria-hidden />
        <AppleGlyph className="h-[20px] w-[20px] text-white drop-shadow-[0_0_8px_rgba(255,255,255,0.35)]" />
      </span>
      <span className="text-left leading-tight">
        <span className="block text-[15px] font-extrabold tracking-wide text-white drop-shadow-[0_1px_8px_rgba(6,15,40,0.8)]">
          {title}
        </span>
        <span className="mt-0.5 block text-[11px] font-semibold tracking-wider text-white/65">
          {caption}
        </span>
      </span>
      <span aria-hidden className="relative ml-auto flex h-9 w-9 shrink-0 items-center justify-center">
        <span className="install-ping absolute inset-0 rounded-full bg-white/40" aria-hidden />
        <span className="relative flex h-9 w-9 items-center justify-center rounded-full bg-white text-sm font-extrabold text-navy shadow-[0_0_20px_rgba(255,255,255,0.35)]">
          ↓
        </span>
      </span>
    </>
  )

  const cls = `flex w-full items-center gap-3 rounded-full bg-card/90 p-2 pl-2 backdrop-blur-md transition-all active:scale-[0.99]`

  if (deferred) {
    return (
      <span className="block rounded-full bg-gradient-to-r from-blue via-[#7aa2ff] to-blue-400 p-[1.5px] shadow-[0_8px_32px_rgba(31,58,147,0.55)]">
        <button
          type="button"
          onClick={async () => {
            await deferred.prompt()
            await deferred.userChoice
            setDeferred(null)
          }}
          suppressHydrationWarning
          aria-label={title}
          className={cls}
        >
          {inner}
        </button>
      </span>
    )
  }

  return (
    <span className="block rounded-full bg-gradient-to-r from-blue via-[#7aa2ff] to-blue-400 p-[1.5px] shadow-[0_8px_32px_rgba(31,58,147,0.55)]">
      <Link
        href="/about#install-app"
        aria-label={title}
        className={cls}
      >
        {inner}
      </Link>
    </span>
  )
}
