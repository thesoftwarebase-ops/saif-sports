'use client'

/*
 * Saif Sports navbar — rebuilt from scratch as a single self-contained
 * navigation system. One file owns the whole top-of-page experience:
 *
 *   1. BrandBlock      — glowing logo mark, brand name, venue area.
 *   2. DesktopNav      — centre pill links with a sliding red indicator
 *                        that measures and follows the active route.
 *   3. LoginCta        — desktop login pill with hover arrow nudge.
 *   4. NavbarInstallButton — compact (44px) mobile-only install button in
 *                        the hero pill's visual language: gradient ring,
 *                        glass core, pinging download glyph. Same
 *                        beforeinstallprompt logic, same guide fallback.
 *   5. BurgerButton    — 44px circular menu trigger, mock-driven labels.
 *   6. MobileDrawer    — full overlay sheet: staggered links with index
 *                        numerals, the actual hero PwaInstallButton,
 *                        login CTA, Escape/backdrop/route-change close,
 *                        body scroll-lock, focus return to the trigger.
 *   7. Navbar          — sticky glass orchestrator that deepens on scroll.
 *
 * Every word on screen arrives via props from `data/site.js` (mock today,
 * CMS rows tomorrow). No hardcoded copy. All touch targets are >= 44px.
 */

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'
import { ArrowRight, ArrowUpRight, Menu, X } from 'lucide-react'
import { PwaInstallButton } from '@/components/hero/pwa-install-button'
import { getMe } from '@/components/lib/me'
import { AssetImage } from '@/components/ui/asset-image'
import { ThemeToggle } from '@/components/theme/theme-toggle'

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

export interface NavLink {
  href: string
  label: string
}

interface NavbarProps {
  brandName: string
  brandLogo: string
  links: NavLink[]
  ctaHref: string
  ctaLabel: string
  dashboardHref: string
  dashboardLabel: string
  menuOpenLabel: string
  menuCloseLabel: string
  publicPagesLabel: string
  installTitle: string
  installCaption: string
}

interface DesktopNavProps {
  links: NavLink[]
  activeHref: string
  navLabel: string
}

interface BrandBlockProps {
  brandName: string
  brandLogo: string
}

interface BurgerButtonProps {
  open: boolean
  onToggle: () => void
  openLabel: string
  closeLabel: string
  buttonRef: RefObject<HTMLButtonElement | null>
}

interface DrawerProps {
  open: boolean
  onClose: () => void
  brandLogo: string
  links: NavLink[]
  activeHref: string
  ctaHref: string
  ctaLabel: string
  menuLabel: string
  closeLabel: string
  publicPagesLabel: string
  installTitle: string
  installCaption: string
  closeButtonRef: RefObject<HTMLButtonElement | null>
  triggerRef: RefObject<HTMLButtonElement | null>
}

/* ------------------------------------------------------------------ */
/* Hooks                                                               */
/* ------------------------------------------------------------------ */

/**
 * True once the page scrolls past `threshold`. rAF-throttled, passive —
 * drives the header's glass-deepening without re-rendering on every pixel.
 */
function useScrolled(threshold = 8) {
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    let ticking = false
    const update = () => {
      ticking = false
      setScrolled(window.scrollY > threshold)
    }
    const onScroll = () => {
      if (!ticking) {
        ticking = true
        requestAnimationFrame(update)
      }
    }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [threshold])

  return scrolled
}

/**
 * Locks document scroll while the mobile drawer is open, restoring the
 * previous overflow value on close or unmount.
 */
function useLockBody(locked: boolean) {
  useEffect(() => {
    if (!locked) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
    }
  }, [locked])
}

/* ------------------------------------------------------------------ */
/* PWA prompt plumbing (shared shape with the hero install pill)       */
/* ------------------------------------------------------------------ */

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

/**
 * Subscribes to the browser install lifecycle. Returns the deferred
 * prompt (when the browser offers one) and the installed flag.
 */
function useInstallPrompt() {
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

  return { deferred, installed, dismiss: () => setDeferred(null) }
}

/* ------------------------------------------------------------------ */
/* BrandBlock — glowing logo mark only                                 */
/* ------------------------------------------------------------------ */

function BrandBlock({ brandName, brandLogo }: BrandBlockProps) {
  return (
    <Link
      href="/"
      aria-label={`${brandName} home`}
      className="group flex shrink-0 items-center rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
    >
      <span aria-hidden className="relative shrink-0">
        <span className="block h-28 w-28 overflow-hidden rounded-full bg-white p-2 ring-2 ring-blue-400/80 shadow-[0_0_30px_rgba(37,99,235,0.45)] transition-transform duration-300 group-hover:scale-105 group-active:scale-95">
          <AssetImage
            src={brandLogo}
            alt=""
            width={160}
            height={160}
            baseWidth={224}
            quality={85}
            className="h-full w-full object-contain"
          />
        </span>
      </span>
    </Link>
  )
}

/* ------------------------------------------------------------------ */
/* DesktopNav — centre links with a sliding active indicator           */
/* ------------------------------------------------------------------ */

function DesktopNav({ links, activeHref, navLabel }: DesktopNavProps) {
  const barRef = useRef<HTMLDivElement | null>(null)
  const linkRefs = useRef(new Map<string, HTMLAnchorElement>())
  const [frame, setFrame] = useState({ left: 0, width: 0, ready: false })

  const measure = useCallback(() => {
    const bar = barRef.current
    const active = linkRefs.current.get(activeHref)
    if (!bar || !active) {
      setFrame((previous) => ({ ...previous, ready: false }))
      return
    }
    setFrame({ left: active.offsetLeft, width: active.offsetWidth, ready: true })
  }, [activeHref])

  useLayoutEffect(() => {
    measure()
    if (typeof document !== 'undefined' && document.fonts) {
      document.fonts.ready.then(() => measure()).catch(() => undefined)
    }
  }, [measure, links])

  useEffect(() => {
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [measure])

  return (
    <nav aria-label={navLabel} className="absolute left-1/2 hidden -translate-x-1/2 items-center md:flex">
      <div ref={barRef} className="relative flex items-center gap-8">
        {links.map(({ href, label }) => {
          const active = href === activeHref
          return (
            <Link
              key={href}
              href={href}
              ref={(node) => {
                if (node) linkRefs.current.set(href, node)
                else linkRefs.current.delete(href)
              }}
              aria-current={active ? 'page' : undefined}
              className={`group/link relative px-1 py-2.5 text-base font-extrabold tracking-tight transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 ${
                active
                  ? 'text-white [text-shadow:0_0_22px_rgba(122,162,255,0.65)]'
                  : 'text-white/55 hover:-translate-y-px hover:text-white hover:[text-shadow:0_0_18px_rgba(255,255,255,0.5)] active:scale-95'
              }`}
            >
              {label}
              <span
                aria-hidden
                className={`absolute inset-x-1 -bottom-0.5 h-[2px] origin-left rounded-full bg-gradient-to-r from-blue to-blue-400 transition-transform duration-300 ${
                  active ? 'scale-x-0' : 'scale-x-0 group-hover/link:scale-x-100'
                }`}
              />
            </Link>
          )
        })}
        <span
          aria-hidden
          style={{
            left: frame.left + 4,
            width: Math.max(frame.width - 8, 12),
            opacity: frame.ready ? 1 : 0,
          }}
          className="absolute bottom-[3px] h-[2px] rounded-full bg-gradient-to-r from-blue via-blue-400 to-blue-400 shadow-[0_0_12px_rgba(37,99,235,0.9)] transition-all duration-300 ease-out"
        />
      </div>
    </nav>
  )
}

/* ------------------------------------------------------------------ */
/* LoginCta — desktop login pill                                       */
/* ------------------------------------------------------------------ */

function LoginCta({ label, href }: { label: string; href: string }) {
  return (
    <Link
      href={href}
      className="group hidden shrink-0 items-center gap-1.5 rounded-full bg-blue py-2.5 pl-6 pr-5 text-sm font-bold text-white shadow-[0_8px_28px_rgba(31,58,147,0.45)] transition-all duration-300 hover:scale-[1.04] hover:shadow-[0_8px_36px_rgba(37,99,235,0.5)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white active:scale-[0.97] md:inline-flex"
    >
      {label}
      <ArrowUpRight
        aria-hidden
        className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
      />
    </Link>
  )
}

/* ------------------------------------------------------------------ */
/* NavbarInstallButton — hero pill language, 44px, mobile only         */
/* ------------------------------------------------------------------ */

function NavbarInstallButton({ title }: { title: string }) {
  const { deferred, installed, dismiss } = useInstallPrompt()

  if (installed) return null

  const glyph = (
    <>
      <span className="install-ping absolute inset-0 rounded-full bg-white/25" aria-hidden />
      <span
        aria-hidden
        className="relative flex h-7 w-7 items-center justify-center rounded-full bg-white text-base font-extrabold leading-none text-navy shadow-[0_0_16px_rgba(255,255,255,0.4)]"
      >
        ↓
      </span>
    </>
  )

  const shell =
    'relative flex h-11 w-11 items-center justify-center rounded-full bg-card transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400'

  if (deferred) {
    return (
      <span className="block rounded-full bg-gradient-to-r from-blue via-[#7aa2ff] to-blue-400 p-[1.5px] shadow-[0_8px_28px_rgba(31,58,147,0.55)]">
        <button
          type="button"
          onClick={async () => {
            await deferred.prompt()
            await deferred.userChoice
            dismiss()
          }}
          suppressHydrationWarning
          aria-label={title}
          className={shell}
        >
          {glyph}
        </button>
      </span>
    )
  }

  return (
    <span className="block rounded-full bg-gradient-to-r from-blue via-[#7aa2ff] to-blue-400 p-[1.5px] shadow-[0_8px_28px_rgba(31,58,147,0.55)]">
      <Link href="/about#install-app" aria-label={title} className={shell}>
        {glyph}
      </Link>
    </span>
  )
}

/* ------------------------------------------------------------------ */
/* BurgerButton — circular mobile menu trigger                         */
/* ------------------------------------------------------------------ */

function BurgerButton({ open, onToggle, openLabel, closeLabel, buttonRef }: BurgerButtonProps) {
  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={onToggle}
      suppressHydrationWarning
      aria-expanded={open}
      aria-label={open ? closeLabel : openLabel}
      className="flex h-11 w-11 items-center justify-center rounded-full bg-white/5 text-white ring-1 ring-white/15 backdrop-blur transition-all duration-300 hover:bg-white/10 hover:ring-white/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 active:scale-95"
    >
      <span className="relative block h-5 w-5" aria-hidden>
        <Menu
          className={`absolute inset-0 h-5 w-5 transition-all duration-300 ${
            open ? 'rotate-90 opacity-0' : 'rotate-0 opacity-100'
          }`}
        />
        <X
          className={`absolute inset-0 h-5 w-5 transition-all duration-300 ${
            open ? 'rotate-0 opacity-100' : '-rotate-90 opacity-0'
          }`}
        />
      </span>
    </button>
  )
}

/* ------------------------------------------------------------------ */
/* MobileDrawer — full overlay sheet                                   */
/* ------------------------------------------------------------------ */

function MobileDrawer({
  open,
  onClose,
  brandLogo,
  links,
  activeHref,
  ctaHref,
  ctaLabel,
  menuLabel,
  closeLabel,
  publicPagesLabel,
  installTitle,
  installCaption,
  closeButtonRef,
  triggerRef,
}: DrawerProps) {
  useLockBody(open)

  /* Focus the close control as soon as the sheet opens. */
  useEffect(() => {
    if (open) closeButtonRef.current?.focus()
  }, [open, closeButtonRef])

  /* Escape closes and returns focus to the trigger. */
  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
        triggerRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose, triggerRef, closeButtonRef])

  /* A successful navigation closes the sheet behind the new page. */
  const firstRender = useRef(true)
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false
      return
    }
    onClose()
  }, [activeHref, onClose])

  return (
    <div
      className={`fixed inset-0 z-50 transition-[visibility] md:hidden ${
        open ? 'visible' : 'invisible delay-300'
      }`}
    >
      {/* Backdrop */}
      <button
        type="button"
        tabIndex={open ? 0 : -1}
        aria-label={closeLabel}
        suppressHydrationWarning
        onClick={onClose}
        className={`absolute inset-0 bg-black/65 backdrop-blur-sm transition-opacity duration-300 ${
          open ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Sheet */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={menuLabel}
        className={`safe-top safe-bottom absolute right-0 top-0 flex h-dvh w-[86%] max-w-sm flex-col overflow-hidden bg-gradient-to-b from-card via-canvas to-chrome shadow-[-24px_0_80px_rgba(0,0,0,0.6)] ring-1 ring-white/10 transition-transform duration-300 ease-out motion-safe:duration-300 ${
          open ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        {/* Signature stroke */}
        <span
          aria-hidden
          className="block h-[3px] w-full shrink-0 bg-gradient-to-r from-blue via-[#7aa2ff] to-blue-400"
        />

        {/* Sheet header: logo mark + close */}
        <div className="flex shrink-0 items-center justify-between px-5 pb-4 pt-5">
          <span aria-hidden className="relative shrink-0">
            <span className="block h-12 w-12 overflow-hidden rounded-full bg-white p-0.5 ring-2 ring-blue-400/80 shadow-[0_0_20px_rgba(37,99,235,0.4)]">
              <AssetImage
                src={brandLogo}
                alt=""
                width={96}
                height={96}
                baseWidth={96}
                quality={85}
                className="h-full w-full object-contain"
              />
            </span>
          </span>
          <div className="flex shrink-0 items-center gap-2">
            <ThemeToggle />
            <button
              ref={closeButtonRef}
              type="button"
              suppressHydrationWarning
              onClick={() => {
                onClose()
                triggerRef.current?.focus()
              }}
              aria-label={closeLabel}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/5 text-white ring-1 ring-white/15 transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 active:scale-95"
            >
              <X className="h-5 w-5" aria-hidden />
            </button>
          </div>
        </div>

        {/* Links: staggered entrance, index numerals, active red bar */}
        <nav aria-label={publicPagesLabel} className="min-h-0 flex-1 overflow-y-auto px-3">
          {links.map(({ href, label }, index) => {
            const active = href === activeHref
            return (
              <Link
                key={href}
                href={href}
                onClick={onClose}
                aria-current={active ? 'page' : undefined}
                tabIndex={open ? 0 : -1}
                style={{ transitionDelay: open ? `${100 + index * 55}ms` : '0ms' }}
                className={`flex min-h-[56px] items-center justify-between rounded-2xl px-4 transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 motion-safe:transition-all ${
                  open ? 'translate-x-0 opacity-100' : 'translate-x-8 opacity-0'
                } ${
                  active
                    ? 'bg-white/10 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]'
                    : 'text-white/70 hover:bg-white/5 hover:text-white active:scale-[0.98]'
                }`}
              >
                <span className="flex items-center gap-3">
                  <span
                    aria-hidden
                    className="w-7 shrink-0 text-xs font-extrabold tabular-nums tracking-widest text-white/25"
                  >
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <span
                    aria-hidden
                    className={`h-6 w-1 rounded-full transition-colors ${
                      active
                        ? 'bg-blue-400 shadow-[0_0_12px_rgba(37,99,235,0.9)]'
                        : 'bg-white/10'
                    }`}
                  />
                  <span className="text-base font-extrabold tracking-tight">{label}</span>
                </span>
                <ArrowRight
                  aria-hidden
                  className={`h-4 w-4 shrink-0 transition-all ${
                    active ? 'translate-x-0 text-blue-400 opacity-100' : '-translate-x-1 text-white/20 opacity-60'
                  }`}
                />
              </Link>
            )
          })}
        </nav>

        {/* Footer: the hero install pill itself, then login */}
        <div
          className={`shrink-0 space-y-3 px-5 pb-6 pt-4 transition-all delay-300 duration-300 ${
            open ? 'translate-y-0 opacity-100' : 'translate-y-4 opacity-0'
          }`}
        >
          <PwaInstallButton title={installTitle} caption={installCaption} />
          <Link
            href={ctaHref}
            onClick={onClose}
            tabIndex={open ? 0 : -1}
            className="block rounded-full bg-blue px-4 py-4 text-center text-[15px] font-bold text-white shadow-[0_8px_32px_rgba(31,58,147,0.45)] transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white active:scale-[0.98]"
          >
            {ctaLabel}
          </Link>
        </div>
      </aside>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Navbar — sticky glass orchestrator                                  */
/* ------------------------------------------------------------------ */

export function Navbar({
  brandName,
  brandLogo,
  links,
  ctaHref,
  ctaLabel,
  dashboardHref,
  dashboardLabel,
  menuOpenLabel,
  menuCloseLabel,
  publicPagesLabel,
  installTitle,
  installCaption,
}: NavbarProps) {
  const activeHref = usePathname()
  const scrolled = useScrolled()
  const [menuOpen, setMenuOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const closeButtonRef = useRef<HTMLButtonElement | null>(null)

  const closeMenu = useCallback(() => setMenuOpen(false), [])
  const toggleMenu = useCallback(() => setMenuOpen((value) => !value), [])

  /*
   * Signed-in players get the dashboard CTA instead of login/register.
   * Checked client-side so the root layout never touches cookies.
   */
  const [authed, setAuthed] = useState(false)
  const [staff, setStaff] = useState(false)
  useEffect(() => {
    // Hidden on app routes — no probe where no CTA renders.
    const hidden =
      activeHref === '/dashboard' ||
      activeHref.startsWith('/dashboard/') ||
      activeHref === '/pending' ||
      activeHref.startsWith('/orders/') ||
      activeHref === '/profile' ||
      activeHref === '/login' ||
      activeHref === '/register' ||
      activeHref === '/super-admin' ||
      activeHref.startsWith('/super-admin/') ||
      activeHref === '/admin' ||
      activeHref.startsWith('/admin/')
    if (hidden) return
    let live = true
    getMe()
      .then((me) => {
        if (!live || !me) return
        setAuthed(true)
        if (me.role === 'admin' || me.role === 'super-admin') setStaff(true)
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [activeHref])
  // Staff home is the console — same pill, correct door.
  const cta = authed
    ? { href: staff ? '/super-admin' : dashboardHref, label: dashboardLabel }
    : { href: ctaHref, label: ctaLabel }

  /*
   * The logo IS the home link, so Home never appears as a tab —
   * the bar only carries real destinations.
   */
  const pageLinks = links.filter((link) => link.href !== '/')

  /*
   * App screens (player tab trio) hide the public navbar — client-side,
   * so client navigations swap chrome instantly (the layout flag only
   * covers full loads). BottomNav owns these routes.
   */
  const inApp =
    activeHref === '/dashboard' ||
    activeHref.startsWith('/dashboard/') ||
    activeHref === '/pending' ||
    activeHref.startsWith('/orders/') ||
    activeHref === '/profile'
  // Staff consoles own their own hamburger chrome - the public bar stays out.
  const inStaff =
    activeHref === '/super-admin' ||
    activeHref.startsWith('/super-admin/') ||
    activeHref === '/admin' ||
    activeHref.startsWith('/admin/')
  // The player doors (login, register) are clean form screens - no public bar above them.
  const inDoor = activeHref === '/login' || activeHref === '/register'
  if (inApp || inStaff || inDoor) return null

  return (
    <>
      <header
        className={`safe-top sticky top-0 z-40 text-white transition-all duration-300 ${
          scrolled
            ? 'border-b border-white/10 bg-canvas/92 shadow-[0_12px_40px_rgba(0,0,0,0.45)] backdrop-blur-xl'
            : 'border-b border-white/5 bg-canvas/70 backdrop-blur-md'
        }`}
      >
        {/* Ambient crown glow, stronger once the bar floats over content */}
        <span
          aria-hidden
          className={`pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#7aa2ff]/60 to-transparent transition-opacity duration-300 ${
            scrolled ? 'opacity-100' : 'opacity-40'
          }`}
        />

        <div className="relative mx-auto flex h-32 max-w-5xl items-center gap-4 px-4">
          <BrandBlock brandName={brandName} brandLogo={brandLogo} />

          <DesktopNav links={pageLinks} activeHref={activeHref} navLabel={publicPagesLabel} />

          <div className="ml-auto hidden shrink-0 items-center gap-2 md:flex">
            <ThemeToggle />
            <LoginCta label={cta.label} href={cta.href} />
          </div>

          {/* Mobile cluster: hero-language install button + burger.
              Install stays mobile-only — desktop players book, they
              do not need a download prompt in the chrome. */}
          <div className="ml-auto flex items-center gap-2 md:hidden">
            <NavbarInstallButton title={installTitle} />
            <ThemeToggle />
            <BurgerButton
              open={menuOpen}
              onToggle={toggleMenu}
              openLabel={menuOpenLabel}
              closeLabel={menuCloseLabel}
              buttonRef={triggerRef}
            />
          </div>
        </div>
      </header>

      <MobileDrawer
        open={menuOpen}
        onClose={closeMenu}
        brandLogo={brandLogo}
        links={links}
        activeHref={activeHref}
        ctaHref={cta.href}
        ctaLabel={cta.label}
        publicPagesLabel={publicPagesLabel}
        menuLabel={menuOpenLabel}
        closeLabel={menuCloseLabel}
        installTitle={installTitle}
        installCaption={installCaption}
        closeButtonRef={closeButtonRef}
        triggerRef={triggerRef}
      />
    </>
  )
}
