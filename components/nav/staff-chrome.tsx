'use client'

/*
 * Staff console chrome for /super-admin routes — the player dashboard
 * split, hamburger edition. Desktop (md+) gets the same sidebar language
 * as players (identity card + icon-chip tabs + logout); small screens get
 * a hamburger top bar + left drawer with the same identity card inside.
 * No bottom tab bar here — the drawer is the only menu.
 * Every word arrives via props — nothing hardcoded.
 */

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import {
  CalendarDays,
  ClipboardList,
  Globe2,
  IndianRupee,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  Settings,
  ShieldCheck,
  Trophy,
  UserCog,
  UserRound,
  Users,
  X,
} from 'lucide-react'
import { toast } from '@/components/ui/toaster'
import { authedFetch } from '@/components/lib/authed-fetch'
import { getMe } from '@/components/lib/me'
import { ThemeToggle } from '@/components/theme/theme-toggle'

const ICONS = {
  console: LayoutDashboard,
  sports: Trophy,
  bookings: ClipboardList,
  money: IndianRupee,
  players: Users,
  enquiries: Mail,
  admins: UserCog,
  superAdmins: ShieldCheck,
  settings: Settings,
  siteConfig: Globe2,
  profile: UserRound,
  calendar: CalendarDays,
} as const

export interface StaffTab {
  href: string
  label: string
  icon: keyof typeof ICONS
  mainOnly?: boolean
  superOnly?: boolean
  adminOnly?: boolean
}

export interface StaffChromeCopy {
  title: string
  menuOpenLabel: string
  menuCloseLabel: string
  drawerLabel: string
  roleAdminLabel: string
  roleSuperAdminLabel: string
  roleMainSuperAdminLabel: string
  logoutLabel: string
  logoutToastTitle: string
  logoutToastBody: string
}

interface StaffMe {
  username: string
  role: string
  main: boolean
}

function useStaffMe(active: boolean) {
  const [me, setMe] = useState<StaffMe | null>(null)

  // Cache paints post-hydration so server + first client render match.
  // The hook only probes while a staff route is on screen: the login page
  // mounts the same persistent root layout, so a mount-only fetch would
  // cache the logged-out state and hide every super-admin tab until reload.
  useEffect(() => {
    if (!active) return
    let live = true
    const readCache = () => {
      try {
        const raw = window.sessionStorage.getItem('saif-me')
        if (raw) {
          const parsed = JSON.parse(raw)
          if (typeof parsed?.username === 'string') {
            return {
              username: parsed.username,
              role: typeof parsed?.role === 'string' ? parsed.role : '',
              main: parsed?.main === true,
            }
          }
        }
      } catch {
        // Corrupt cache reads as loading; the fetch below recovers.
      }
      return null
    }
    const cached = readCache()
    if (cached) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setMe(cached)
    }
    const onChanged = () => {
      if (!live) return
      const next = readCache()
      if (next) setMe(next)
    }
    window.addEventListener('saif-me-changed', onChanged)
    // Force the probe when a staff route becomes active: login just set
    // new cookies, and the 30s cache may still hold the signed-out state.
    getMe(true)
      .then((me) => {
        if (!live || !me) return
        const next = { username: me.username, role: me.role, main: me.main }
        setMe(next)
        try {
          const prev = readCache()
          window.sessionStorage.setItem('saif-me', JSON.stringify({ ...(prev ?? {}), ...next }))
        } catch {
          // Private mode: fresh fetch every mount still works.
        }
      })
      .catch(() => {})
    return () => {
      live = false
      window.removeEventListener('saif-me-changed', onChanged)
    }
  }, [active])

  return me
}

function useStaffLogout(copy: StaffChromeCopy, role: string | undefined) {
  const router = useRouter()
  const pathname = usePathname()
  const [busy, setBusy] = useState(false)
  const onLogout = async () => {
    if (busy) return
    setBusy(true)
    try {
      await authedFetch('/api/logout', { method: 'POST', session: true })
    } catch {
      // Cookies clear server-side regardless — the browser signs out anyway.
    }
    try {
      window.sessionStorage.removeItem('saif-me')
    } catch {
      // Nothing cached — nothing to clear.
    }
    toast.show({ title: copy.logoutToastTitle, body: copy.logoutToastBody, tone: 'success' })
    // Each door gets its own login. Role is authoritative; the path is a
    // fallback for the first paint before /api/me answers.
    const adminDoor =
      role === 'admin' ||
      (role !== 'super-admin' && (pathname === '/admin' || pathname.startsWith('/admin/')))
    router.push(adminDoor ? '/admin/login' : '/super-admin/login')
  }
  return { onLogout, busy }
}

function IdentityCard({ me, roleLabel }: { me: StaffMe | null; roleLabel: string }) {
  if (!me) {
    return (
      <span className="flex items-center gap-4 px-4 py-4">
        <span aria-hidden className="h-16 w-16 shrink-0 animate-pulse rounded-full bg-white/10 ring-1 ring-white/10" />
        <span className="min-w-0 flex-1">
          <span aria-hidden className="block h-4 w-28 animate-pulse rounded-full bg-white/10" />
          <span aria-hidden className="mt-2 block h-3 w-16 animate-pulse rounded-full bg-white/[0.07]" />
        </span>
      </span>
    )
  }
  return (
    <span className="relative flex items-center gap-4 px-4 py-4">
      <span
        aria-hidden
        className="pointer-events-none absolute -left-10 top-1/2 h-32 w-32 -translate-y-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(220,38,38,0.25),transparent)] blur-2xl"
      />
      <span className="relative shrink-0">
        <span
          aria-hidden
          className="absolute -inset-1.5 rounded-full bg-[conic-gradient(from_180deg,rgba(220,38,38,0.75),rgba(31,58,147,0.75),rgba(245,158,11,0.5),rgba(220,38,38,0.75))] blur-[7px] opacity-80"
        />
        <span
          aria-hidden
          className="relative flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-red to-[#a31212] text-2xl font-extrabold text-white shadow-[0_10px_32px_rgba(220,38,38,0.5)] ring-1 ring-white/30"
        >
          {me.username.slice(0, 1).toUpperCase()}
        </span>
        <span
          aria-hidden
          className="absolute -bottom-0.5 -right-0.5 h-4 w-4 rounded-full border-[3px] border-panel bg-[#22c55e] shadow-[0_0_12px_rgba(34,197,94,0.9)]"
        />
      </span>
      <span className="relative min-w-0 flex-1">
        <span className="block truncate text-[17px] font-extrabold tracking-tight text-white">{me.username}</span>
        <span className="mt-1.5 inline-block rounded-full bg-red/15 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.18em] text-red-200 ring-1 ring-red/40">
          {roleLabel}
        </span>
      </span>
    </span>
  )
}

function TabList({
  tabs,
  pathname,
  main,
  superAdmin,
  admin,
}: {
  tabs: StaffTab[]
  pathname: string
  main: boolean
  superAdmin: boolean
  admin: boolean
}) {
  return (
    <>
      {tabs
        .filter((tab) => (!tab.mainOnly || main) && (!tab.superOnly || superAdmin) && (!tab.adminOnly || admin))
        .map(({ href, label, icon }) => {
        const Icon = ICONS[icon]
        // The console roots match exactly only — prefix matching here
        // would light them up on every staff page at once.
        const active =
          pathname === href ||
          (!['/super-admin', '/admin'].includes(href) && pathname.startsWith(`${href}/`))
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? 'page' : undefined}
            suppressHydrationWarning
            className={`group flex min-h-[54px] items-center gap-3 rounded-2xl px-3 text-[15px] font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-[0.99] ${
              active
                ? 'bg-gradient-to-r from-red to-[#a31212] text-white shadow-[0_10px_32px_rgba(220,38,38,0.5)]'
                : 'text-white/60 ring-1 ring-transparent hover:bg-white/[0.06] hover:text-white hover:ring-white/10 hover:shadow-[0_8px_24px_rgba(0,0,0,0.35)]'
            }`}
          >
            <span
              aria-hidden
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors ${
                active ? 'bg-white/20 shadow-inner' : 'bg-white/[0.06] ring-1 ring-white/10 group-hover:bg-white/[0.1]'
              }`}
            >
              <Icon aria-hidden className="h-[18px] w-[18px]" />
            </span>
            {label}
          </Link>
        )
      })}
    </>
  )
}

function LogoutRow({
  copy,
  onLogout,
  busy,
}: {
  copy: StaffChromeCopy
  onLogout: () => void
  busy: boolean
}) {
  return (
    <button
      type="button"
      onClick={onLogout}
      disabled={busy}
      suppressHydrationWarning
      className="relative flex min-h-[54px] w-full items-center gap-3 rounded-2xl px-3 text-[15px] font-bold text-white/60 ring-1 ring-transparent transition-all hover:bg-red-500/10 hover:text-red-200 hover:ring-red/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-[0.99] disabled:opacity-70"
    >
      <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/[0.06] ring-1 ring-white/10">
        <LogOut aria-hidden className="h-[18px] w-[18px]" />
      </span>
      {copy.logoutLabel}
    </button>
  )
}

function roleLabelFor(me: StaffMe | null, copy: StaffChromeCopy) {
  if (!me) return copy.roleSuperAdminLabel
  if (me.role === 'admin') return copy.roleAdminLabel
  if (me.main) return copy.roleMainSuperAdminLabel
  return copy.roleSuperAdminLabel
}

/*
 * Desktop staff sidebar (md+): the player sidebar's twin — gradient-border
 * identity card, icon-chip tabs, logout at the foot.
 */
export function StaffSidebar({ tabs, copy }: { tabs: StaffTab[]; copy: StaffChromeCopy }) {
  const pathname = usePathname()

  // The staff door (/super-admin/login) is chrome-free — focused entry.
  const inStaff =
    pathname === '/super-admin' ||
    (pathname.startsWith('/super-admin/') && pathname !== '/super-admin/login') ||
    pathname === '/admin' ||
    (pathname.startsWith('/admin/') && pathname !== '/admin/login')

  const me = useStaffMe(inStaff)
  const { onLogout, busy } = useStaffLogout(copy, me?.role)

  if (!inStaff) return null

  return (
    <aside className="sticky top-0 hidden h-dvh w-72 shrink-0 flex-col overflow-hidden border-r border-white/10 bg-gradient-to-b from-sidebar-top via-chrome to-sidebar-bottom px-4 py-6 md:flex">
      <span
        aria-hidden
        className="pointer-events-none absolute -top-24 left-1/2 h-56 w-72 -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(220,38,38,0.16),transparent)] blur-2xl"
      />
      <span
        aria-hidden
        className="pointer-events-none absolute -bottom-28 left-1/2 h-56 w-72 -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(31,58,147,0.22),transparent)] blur-2xl"
      />
      <div className="group relative rounded-[20px] bg-gradient-to-br from-white/20 via-white/[0.06] to-red/40 p-px shadow-[0_16px_48px_rgba(0,0,0,0.5)]">
        <div className="relative overflow-hidden rounded-[19px] bg-panel/95 backdrop-blur">
          <IdentityCard me={me} roleLabel={roleLabelFor(me, copy)} />
        </div>
      </div>
      <span aria-hidden className="mx-2 mb-4 mt-5 block h-px bg-gradient-to-r from-transparent via-white/15 to-transparent" />
      <nav
        aria-label={copy.drawerLabel}
        className="relative -mr-1 flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto overscroll-contain pr-1"
      >
        <TabList
          tabs={tabs}
          pathname={pathname}
          main={me?.main === true}
          superAdmin={me?.role === 'super-admin'}
          admin={me?.role === 'admin'}
        />
      </nav>
      <span aria-hidden className="mx-2 mb-4 mt-4 block h-px bg-gradient-to-r from-transparent via-white/15 to-transparent" />
      <div className="relative flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <LogoutRow copy={copy} onLogout={onLogout} busy={busy} />
        </div>
        <ThemeToggle />
      </div>
      <span
        aria-hidden
        className="pointer-events-none absolute inset-x-8 bottom-0 h-px bg-gradient-to-r from-transparent via-red/60 to-transparent"
      />
    </aside>
  )
}

/*
 * Small-screen staff chrome: hamburger top bar + left drawer carrying the
 * same identity card and tabs as the desktop sidebar. No bottom tab bar
 * here — the drawer is the only menu.
 */
export function StaffChrome({ tabs, copy }: { tabs: StaffTab[]; copy: StaffChromeCopy }) {
  const pathname = usePathname()

  // The staff door (/super-admin/login) is chrome-free — focused entry.
  const inStaff =
    pathname === '/super-admin' ||
    (pathname.startsWith('/super-admin/') && pathname !== '/super-admin/login') ||
    pathname === '/admin' ||
    (pathname.startsWith('/admin/') && pathname !== '/admin/login')

  const me = useStaffMe(inStaff)
  const { onLogout, busy } = useStaffLogout(copy, me?.role)
  const [open, setOpen] = useState(false)

  // Drawer hygiene: Escape/backdrop close, scroll-lock, route-change close.
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = previous
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  useEffect(() => {
    // Close the drawer on navigation — intentional mount-sync.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOpen(false)
  }, [pathname])

  if (!inStaff) return null

  return (
    <>
      <div className="safe-top sticky top-0 z-40 border-b border-white/10 bg-chrome/95 backdrop-blur-xl md:hidden">
        <div className="flex items-center gap-3 px-4 py-2.5">
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label={copy.menuOpenLabel}
            aria-expanded={open}
            suppressHydrationWarning
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/[0.06] text-white ring-1 ring-white/10 transition-all hover:bg-white/[0.1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-95"
          >
            <Menu aria-hidden className="h-5 w-5" />
          </button>
          <span className="min-w-0 flex-1 truncate text-[17px] font-extrabold tracking-tight text-white">
            {me ? (me.role === 'admin' ? copy.roleAdminLabel : copy.title) : null}
          </span>
          {me ? (
            <span className="shrink-0 rounded-full bg-red/15 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.18em] text-red-200 ring-1 ring-red/40">
              {roleLabelFor(me, copy)}
            </span>
          ) : (
            // Never name a role we have not read yet - an Admin must not
            // see "Super Admin" flash before /api/me answers.
            <span aria-hidden className="h-5 w-20 shrink-0 animate-pulse rounded-full bg-white/[0.07]" />
          )}
          <ThemeToggle />
          <span
            aria-hidden
            className="pointer-events-none absolute inset-x-8 bottom-0 h-px bg-gradient-to-r from-transparent via-red/60 to-transparent"
          />
        </div>
      </div>

      <div className={open ? 'visible' : 'invisible delay-300'} aria-hidden={!open}>
        <button
          type="button"
          tabIndex={open ? 0 : -1}
          aria-label={copy.menuCloseLabel}
          onClick={() => setOpen(false)}
          suppressHydrationWarning
          className={`fixed inset-0 z-50 bg-black/65 backdrop-blur-sm transition-opacity duration-300 ${
            open ? 'opacity-100' : 'opacity-0'
          }`}
        />
        <aside
          role="dialog"
          aria-modal="true"
          aria-label={copy.drawerLabel}
          className={`safe-top safe-bottom fixed left-0 top-0 z-50 flex h-dvh w-[86%] max-w-xs flex-col overflow-hidden bg-gradient-to-b from-sidebar-top via-chrome to-sidebar-bottom shadow-[24px_0_80px_rgba(0,0,0,0.6)] ring-1 ring-white/10 transition-transform duration-300 ease-out motion-safe:duration-300 ${
            open ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          <span
            aria-hidden
            className="block h-[3px] w-full shrink-0 bg-gradient-to-r from-red via-[#7aa2ff] to-blue"
          />
          <div className="group relative mx-4 mt-4 rounded-[20px] bg-gradient-to-br from-white/20 via-white/[0.06] to-red/40 p-px shadow-[0_16px_48px_rgba(0,0,0,0.5)]">
            <div className="relative flex items-center gap-3 overflow-hidden rounded-[19px] bg-panel/95 px-1 backdrop-blur">
              <div className="min-w-0 flex-1">
                <IdentityCard me={me} roleLabel={roleLabelFor(me, copy)} />
              </div>
              <div className="mr-3 flex shrink-0 items-center gap-2">
                <ThemeToggle />
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label={copy.menuCloseLabel}
                  suppressHydrationWarning
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/[0.06] text-white ring-1 ring-white/10 transition-all hover:bg-white/[0.1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-95"
                >
                  <X aria-hidden className="h-5 w-5" />
                </button>
              </div>
            </div>
          </div>
          <nav
            aria-label={copy.drawerLabel}
            className="mt-4 flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto overscroll-contain px-4 pb-2"
          >
            <TabList
              tabs={tabs}
              pathname={pathname}
              main={me?.main === true}
              superAdmin={me?.role === 'super-admin'}
              admin={me?.role === 'admin'}
            />
          </nav>
          <div className="mt-auto px-4 pb-6 pt-4">
            <span aria-hidden className="mb-4 block h-px bg-gradient-to-r from-transparent via-white/15 to-transparent" />
            <LogoutRow copy={copy} onLogout={onLogout} busy={busy} />
          </div>
        </aside>
      </div>
    </>
  )
}
