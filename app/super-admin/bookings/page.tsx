import Link from 'next/link'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import {
  getAvatars,
  getBookingMonthCounts,
  getBookingsPage,
  getCourts,
  getSports,
  getUi,
  getUsersByPhones,
} from '@/data/site'

export const dynamic = 'force-dynamic'

const PAGE_SIZE = 5
const TABS = {
  active: ['pending'],
  completed: ['paid', 'cancelled', 'refund-done'],
} as const

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

function isoDay(y: number, m: number, d: number) {
  return `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

function fmtDay(iso: string) {
  const [y, m, d] = iso.split('-').map(Number)
  const dt = new Date(y!, m! - 1, d!)
  return {
    wd: dt.toLocaleDateString('en-GB', { weekday: 'short' }),
    day: String(dt.getDate()),
    mon: dt.toLocaleDateString('en-GB', { month: 'short' }),
  }
}

function monthTitle(year: number, month: number) {
  return new Date(year, month, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
}

function shiftMonth(year: number, month: number, delta: number) {
  const d = new Date(year, month + delta, 1)
  return { year: d.getFullYear(), month: d.getMonth() }
}

function monthKey(year: number, month: number) {
  return `${year}-${String(month + 1).padStart(2, '0')}`
}

function fmtRange(start: string, end: string) {
  const t = (x: string) => {
    const [h, m] = x.split(':').map(Number)
    const ap = h! >= 12 ? 'PM' : 'AM'
    const hh = h! % 12 === 0 ? 12 : h! % 12
    return { text: `${hh}:${String(m).padStart(2, '0')}`, ap }
  }
  const a = t(start)
  const b = t(end)
  if (a.ap === b.ap) return `${a.text} – ${b.text} ${b.ap}`
  return `${a.text} ${a.ap} – ${b.text} ${b.ap}`
}

function initials(name: string) {
  const clean = (name ?? '').trim()
  return clean ? clean.slice(0, 1).toUpperCase() : '?'
}

function todayIso() {
  const n = new Date()
  return isoDay(n.getFullYear(), n.getMonth(), n.getDate())
}

// Staff bookings home: month calendar first (any day, booking dots),
// then Active vs Completed inside the picked day, numbered pages.
// Every query is indexed; page size is one constant.
export default async function SuperAdminBookingsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; page?: string; date?: string; month?: string; picker?: string }>
}) {
  const jar = await cookies()
  const { sessionUser, refreshBoost, refreshCookieName } = await import('@/lib/auth.js')
  const session =
    (await sessionUser(jar.get('saif_access')?.value)) ?? (await refreshBoost(jar.get(refreshCookieName())?.value))
  if (!session || (session.role !== 'admin' && session.role !== 'super-admin')) {
    redirect(session ? '/dashboard' : '/super-admin/login')
  }

  const sp = await searchParams
  const tab = sp.tab === 'completed' ? 'completed' : 'active'
  const date = typeof sp.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : null
  const pickerOpen = sp.picker === '1'
  const [my, mm] = typeof sp.month === 'string' && /^\d{4}-\d{2}$/.test(sp.month) ? sp.month.split('-').map(Number) : []
  const base = date ? date.split('-').map(Number) : null
  const now = new Date()
  const viewYear = my ?? base?.[0] ?? now.getFullYear()
  const viewMonth = (mm !== undefined ? mm - 1 : (base?.[1] ?? now.getMonth() + 1) - 1) as number
  const monthStart = isoDay(viewYear, viewMonth, 1)
  const monthEnd = isoDay(viewYear, viewMonth + 1, 0)

  const [ui, sports, counts] = await Promise.all([
    getUi(),
    getSports(),
    getBookingMonthCounts({ from: monthStart, to: monthEnd }),
  ])
  const [activeCount, completedCount] = date
    ? await Promise.all([
        getBookingsPage({ statuses: [...TABS.active], date, limit: 1 }).then((r) => r.total),
        getBookingsPage({ statuses: [...TABS.completed], date, limit: 1 }).then((r) => r.total),
      ])
    : [0, 0]
  const rawPage = typeof sp.page === 'string' ? parseInt(sp.page, 10) : 1
  const booked = date
    ? await getBookingsPage({ statuses: [...TABS[tab]], date, page: rawPage, limit: PAGE_SIZE })
    : { items: [], total: 0, page: 1 }
  const courtsBySport = await Promise.all(sports.map((s: { slug: string }) => getCourts(s.slug)))
  const courtName = new Map<string, string>()
  const sportName = new Map<string, string>()
  sports.forEach((s: { slug: string; name: string }, i: number) => {
    sportName.set(s.slug, s.name)
    for (const c of courtsBySport[i] as Array<{ id: string; name: string }>) courtName.set(c.id, c.name)
  })
  const [usersByPhone, avatars] = await Promise.all([
    getUsersByPhones(booked.items.map((b: { userPhone: string }) => b.userPhone)),
    getAvatars(),
  ])
  const avatarPath = new Map<string, string>()
  for (const a of avatars as Array<{ id: string; path: string }>) avatarPath.set(a.id, a.path)

  const inr = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN')}`
  const s = ui.staff
  const tabs = [
    { id: 'active', label: s.bookingsTabActiveLabel, count: date ? activeCount : 0 },
    { id: 'completed', label: s.bookingsTabCompletedLabel, count: date ? completedCount : 0 },
  ]
  const linkFor = (extra: { date?: string | null; tab?: string; page?: number; month?: string; picker?: boolean }) => {
    const q = new URLSearchParams()
    const m = extra.month ?? monthKey(viewYear, viewMonth)
    q.set('month', m)
    const d = extra.date === undefined ? date : extra.date
    if (d) q.set('date', d)
    const t = extra.tab ?? tab
    if (t !== 'active') q.set('tab', t)
    if (extra.page && extra.page > 1) q.set('page', String(extra.page))
    if (extra.picker) q.set('picker', '1')
    return `/super-admin/bookings?${q.toString()}`
  }
  const pickerHref = pickerOpen ? linkFor({}) : linkFor({ picker: true })
  const prevM = shiftMonth(viewYear, viewMonth, -1)
  const nextM = shiftMonth(viewYear, viewMonth, 1)
  const leadBlanks = (new Date(viewYear, viewMonth, 1).getDay() + 6) % 7
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate()
  const today = todayIso()
  const pages = Math.max(1, Math.ceil(booked.total / PAGE_SIZE))
  const pageNum = Math.min(booked.page, pages)
  const pageNums = (() => {
    const set = new Set([1, pages, pageNum - 1, pageNum, pageNum + 1])
    return [...set].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b)
  })()

  return (
    <section className="mx-auto max-w-5xl px-4 py-6">
      <h1 className="text-3xl font-black tracking-tight text-white">{s.bookingsHeading}</h1>
      <p className="mt-1 text-sm text-white/60">{s.bookingsBody}</p>

      <div className="mt-5 overflow-hidden rounded-[20px] bg-white/[0.02] ring-1 ring-white/[0.08]">
        <div className="flex items-center justify-between gap-2 px-2 pb-0.5 pt-2.5">
          <Link
            href={linkFor({ month: monthKey(prevM.year, prevM.month), date: null, picker: pickerOpen || undefined })}
            aria-label={s.bookingsPrevMonthLabel}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-white/60 ring-1 ring-white/10 transition-all hover:bg-white/[0.06] hover:text-white active:scale-[0.97]"
          >
            <span aria-hidden className="text-lg font-black leading-none">‹</span>
          </Link>
          <Link
            href={pickerHref}
            aria-expanded={pickerOpen}
            aria-label={s.bookingsMonthPickerLabel}
            className={`rounded-xl px-3 py-1.5 text-center transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-[0.98] ${pickerOpen ? 'bg-white/[0.06] ring-1 ring-white/15' : 'hover:bg-white/[0.04]'}`}
          >
            <span className="block text-[10px] font-extrabold uppercase tracking-[0.22em] text-red-300/80">
              {s.bookingsCalendarLabel}
            </span>
            <span className="mt-0.5 block text-[17px] font-black tracking-tight text-white">
              {monthTitle(viewYear, viewMonth)}
            </span>
          </Link>
          <Link
            href={linkFor({ month: monthKey(nextM.year, nextM.month), date: null, picker: pickerOpen || undefined })}
            aria-label={s.bookingsNextMonthLabel}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-white/60 ring-1 ring-white/10 transition-all hover:bg-white/[0.06] hover:text-white active:scale-[0.97]"
          >
            <span aria-hidden className="text-lg font-black leading-none">›</span>
          </Link>
        </div>
        {pickerOpen && (
          <div className="mx-2.5 mb-2.5 rounded-2xl bg-black/20 px-2.5 pb-3 pt-2.5 ring-1 ring-white/[0.08]">
            <div className="flex items-center justify-between gap-2">
              <Link
                href={linkFor({ month: monthKey(viewYear - 1, viewMonth), date: null, picker: true })}
                aria-label={s.bookingsPrevYearLabel}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-white/60 ring-1 ring-white/10 transition-all hover:bg-white/[0.06] hover:text-white active:scale-[0.97]"
              >
                <span aria-hidden className="text-base font-black leading-none">«</span>
              </Link>
              <p className="text-[22px] font-black tracking-tight text-white tabular-nums">{viewYear}</p>
              <Link
                href={linkFor({ month: monthKey(viewYear + 1, viewMonth), date: null, picker: true })}
                aria-label={s.bookingsNextYearLabel}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-white/60 ring-1 ring-white/10 transition-all hover:bg-white/[0.06] hover:text-white active:scale-[0.97]"
              >
                <span aria-hidden className="text-base font-black leading-none">»</span>
              </Link>
            </div>
            <div className="mt-2.5 grid grid-cols-3 gap-1.5" role="listbox" aria-label={s.bookingsMonthPickerLabel}>
              {Array.from({ length: 12 }).map((_, m) => {
                const current = m === viewMonth
                const mon = new Date(viewYear, m, 1).toLocaleDateString('en-GB', { month: 'short' })
                return (
                  <Link
                    key={m}
                    href={linkFor({ month: monthKey(viewYear, m), date: null })}
                    role="option"
                    aria-selected={current}
                    className={`flex min-h-[48px] items-center justify-center rounded-xl text-[13px] font-extrabold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-[0.97] ${
                      current
                        ? 'bg-red text-white shadow-[0_8px_28px_rgba(220,38,38,0.45)]'
                        : 'text-white/60 ring-1 ring-white/10 hover:bg-white/[0.06] hover:text-white'
                    }`}
                  >
                    {mon}
                  </Link>
                )
              })}
            </div>
          </div>
        )}
        <div className="grid grid-cols-7 gap-0.5 px-2.5 pb-1 pt-1.5" aria-hidden>
          {WEEKDAYS.map((w) => (
            <p key={w} className="py-0.5 text-center text-[9px] font-extrabold uppercase tracking-[0.14em] text-white/30">
              {w}
            </p>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-0.5 px-2.5 pb-3" role="listbox" aria-label={s.bookingsCalendarLabel}>
          {Array.from({ length: leadBlanks }).map((_, i) => (
            <span key={`blank-${i}`} aria-hidden />
          ))}
          {Array.from({ length: daysInMonth }).map((_, i) => {
            const iso = isoDay(viewYear, viewMonth, i + 1)
            const c = counts.get(iso)
            const selected = iso === date
            const isToday = iso === today
            const weekend = (leadBlanks + i) % 7 >= 5
            return (
              <Link
                key={iso}
                href={linkFor({ date: iso })}
                role="option"
                aria-selected={selected}
                className={`flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-xl transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-[0.96] ${
                  selected
                    ? 'bg-red text-white shadow-[0_6px_20px_rgba(220,38,38,0.45)]'
                    : 'text-white hover:bg-white/[0.05]'
                } ${isToday && !selected ? 'ring-1 ring-red/50' : ''}`}
              >
                <span className={`text-[13px] font-extrabold tabular-nums ${selected ? '' : weekend ? 'text-white/45' : isToday ? 'text-red-200' : 'text-white/85'}`}>
                  {i + 1}
                </span>
                <span className="flex h-1.5 items-center gap-1" aria-hidden>
                  {c && c.active > 0 && (
                    <span className={`h-1.5 w-1.5 rounded-full ${selected ? 'bg-white shadow-[0_0_6px_rgba(255,255,255,0.9)]' : 'bg-red shadow-[0_0_6px_rgba(220,38,38,0.9)]'}`} />
                  )}
                  {c && c.completed > 0 && (
                    <span className={`h-1.5 w-1.5 rounded-full ${selected ? 'bg-white/70' : 'bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.9)]'}`} />
                  )}
                </span>
              </Link>
            )
          })}
        </div>
      </div>

      {date && (
        <div className="mt-3.5 grid grid-cols-2 gap-1.5 rounded-xl bg-white/[0.02] p-1 ring-1 ring-white/[0.08]" role="tablist" aria-label={s.bookingsHeading}>
          {tabs.map((t) => {
            const on = t.id === tab
            return (
              <Link
                key={t.id}
                href={linkFor({ date, tab: t.id })}
                role="tab"
                aria-selected={on}
                className={`flex min-h-[44px] items-center justify-center gap-2 rounded-lg text-[13px] font-extrabold tabular-nums transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-[0.99] ${
                  on ? 'bg-red text-white shadow-[0_6px_20px_rgba(220,38,38,0.4)]' : 'text-white/50 hover:text-white'
                }`}
              >
                {t.label}
                <span
                  className={`rounded-full px-1.5 py-px text-[10px] font-extrabold tabular-nums ${
                    on ? 'bg-black/25 text-white' : 'bg-white/[0.05] text-white/50'
                  }`}
                >
                  {t.count}
                </span>
              </Link>
            )
          })}
        </div>
      )}

      {!date ? (
        <p className="mt-4 rounded-2xl bg-white/[0.03] px-4 py-3.5 text-center text-sm font-bold text-white/60 ring-1 ring-white/10">
          {s.bookingsEmptyLabel}
        </p>
      ) : booked.items.length === 0 ? (
        <p className="mt-4 rounded-2xl bg-white/[0.03] px-4 py-3.5 text-center text-sm font-bold text-white/60 ring-1 ring-white/10">
          {s.bookingsEmptyLabel}
        </p>
      ) : (
        <>
          <ul className="mt-4 space-y-3 sm:grid sm:grid-cols-2 sm:items-start sm:gap-4 sm:space-y-0">
            {booked.items.map(
              (b: {
                id: string
                userPhone: string
                customerName: string
                sportSlug: string
                courtId: string
                date: string
                slotStart: string
                slotEnd: string
                status: string
                amountPaise: number
                paidPaise: number
              }) => {
                const who = usersByPhone.get(b.userPhone) as
                  | { username?: string; avatarId?: string | null }
                  | undefined
                const face = (who?.avatarId && avatarPath.get(who.avatarId)) || null
                const name = who?.username || b.customerName
                return (
                  <li
                    key={b.id}
                    className="overflow-hidden rounded-xl bg-white/[0.02] ring-1 ring-white/[0.08] transition-all hover:ring-white/20 active:scale-[0.99]"
                  >
                    <Link href={`/super-admin/bookings/${b.id}`} className="block px-3.5 py-3">
                      <div className="flex items-center gap-3">
                        {face ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={face}
                            alt=""
                            aria-hidden
                            className="h-10 w-10 shrink-0 rounded-full bg-white/[0.05] object-cover ring-1 ring-red/50"
                          />
                        ) : (
                          <span
                            aria-hidden
                            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red/10 text-base font-black text-red-200 ring-1 ring-red/50"
                          >
                            {initials(name)}
                          </span>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[15px] font-extrabold text-white">{name}</p>
                          <p className="truncate text-[11px] font-semibold text-white/45 tabular-nums">{b.userPhone}</p>
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide ${
                            b.status === 'paid'
                              ? 'bg-emerald-400/10 text-emerald-200 ring-1 ring-emerald-400/30'
                              : b.status === 'pending'
                                ? 'bg-red/10 text-red-200 ring-1 ring-red/30'
                                : 'bg-white/[0.05] text-white/45 ring-1 ring-white/10'
                          }`}
                        >
                          {b.status === 'paid'
                            ? s.bookingsPaidLabel
                            : b.status === 'pending'
                              ? s.bookingsPendingLabel
                              : s.bookingsCancelledLabel}
                        </span>
                      </div>
                      <div className="mt-2 flex items-end justify-between gap-3 border-t border-white/[0.07] pt-2">
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-bold text-white tabular-nums">
                            {fmtRange(b.slotStart, b.slotEnd)}
                          </p>
                          <p className="mt-0.5 truncate text-[11px] font-medium text-white/40">
                            {sportName.get(b.sportSlug) ?? b.sportSlug} · {courtName.get(b.courtId) ?? ''}
                          </p>
                        </div>
                        <p className="shrink-0 text-[15px] font-extrabold text-white tabular-nums">{inr(b.amountPaise)}</p>
                      </div>
                    </Link>
                  </li>
                )
              },
            )}
          </ul>
          {pages > 1 && (
            <nav className="mt-5 flex items-center justify-center gap-1.5" aria-label={s.bookingsCalendarLabel}>
              <Link
                href={pageNum > 1 ? linkFor({ date, tab, page: pageNum - 1 }) : linkFor({ date, tab, page: 1 })}
                aria-label={s.bookingsPrevPageLabel}
                aria-disabled={pageNum <= 1}
                className={`flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full ring-1 transition-all active:scale-[0.97] ${
                  pageNum <= 1 ? 'text-white/25 ring-white/[0.08]' : 'text-white/65 ring-white/10 hover:bg-white/[0.05] hover:text-white'
                }`}
              >
                <span aria-hidden className="text-lg font-black leading-none">‹</span>
              </Link>
              {pageNums.map((n, i) => {
                const showGap = i > 0 && n - pageNums[i - 1]! > 1
                return (
                  <span key={n} className="flex items-center gap-1.5">
                    {showGap && (
                      <span aria-hidden className="px-0.5 text-[12px] font-black text-white/30">
                        …
                      </span>
                    )}
                    <Link
                      href={linkFor({ date, tab, page: n })}
                      aria-label={`${n}`}
                      aria-current={n === pageNum ? 'page' : undefined}
                      className={`flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-[12px] font-extrabold tabular-nums transition-all active:scale-[0.97] ${
                        n === pageNum
                          ? 'bg-red text-white shadow-[0_6px_20px_rgba(220,38,38,0.4)]'
                          : 'text-white/55 ring-1 ring-white/[0.08] hover:bg-white/[0.04] hover:text-white'
                      }`}
                    >
                      {n}
                    </Link>
                  </span>
                )
              })}
              <Link
                href={pageNum < pages ? linkFor({ date, tab, page: pageNum + 1 }) : linkFor({ date, tab, page: pages })}
                aria-label={s.bookingsNextPageLabel}
                aria-disabled={pageNum >= pages}
                className={`flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full ring-1 transition-all active:scale-[0.97] ${
                  pageNum >= pages ? 'text-white/25 ring-white/[0.08]' : 'text-white/65 ring-white/10 hover:bg-white/[0.06] hover:text-white'
                }`}
              >
                <span aria-hidden className="text-lg font-black leading-none">›</span>
              </Link>
            </nav>
          )}
        </>
      )}
    </section>
  )
}
