'use client'

/*
 * Theme toggle: binary light (default) / dark, persisted in localStorage
 * under `saif-theme`. All mounted instances read and write the same
 * `data-theme` attribute on <html>; icon visibility is CSS-driven so the
 * SSR and client markup are identical (zero hydration mismatch).
 *
 * Accessible icon-only button: 44px touch target, static aria-label,
 * aria-hidden icons, visible focus ring, native Enter/Space activation.
 */

import { Moon, Sun } from 'lucide-react'

const STORAGE_KEY = 'saif-theme'

function applyTheme(next: 'dark' | 'light') {
  const root = document.documentElement
  if (next === 'light') {
    root.setAttribute('data-theme', 'light')
  } else {
    root.removeAttribute('data-theme')
  }
  root.style.colorScheme = next
  try {
    localStorage.setItem(STORAGE_KEY, next)
  } catch {
    // Blocked storage: the switch still works for this page view.
  }
}

export function ThemeToggle({ className = '' }: { className?: string }) {
  const onToggle = () => {
    const current = document.documentElement.getAttribute('data-theme')
    applyTheme(current === 'light' ? 'dark' : 'light')
  }

  return (
    <button
      type="button"
      suppressHydrationWarning
      onClick={onToggle}
      aria-label="Toggle light and dark theme"
      title="Toggle light and dark theme"
      className={`theme-toggle flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/5 text-white ring-1 ring-white/15 backdrop-blur transition-all duration-300 hover:bg-white/10 hover:ring-white/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-95 ${className}`}
    >
      <Sun aria-hidden className="theme-icon-sun h-5 w-5" />
      <Moon aria-hidden className="theme-icon-moon h-5 w-5" />
    </button>
  )
}
