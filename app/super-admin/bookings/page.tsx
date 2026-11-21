import Link from 'next/link'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import {
  getAvatars,
  getBookingDates,
  getBookingsPage,
  getCourts,
  getSports,
  getUi,
  getUsersByPhones,
} from '@/data/site'

export const dynamic = 'force-dynamic'

const PAGE_SIZE = 20
const TABS = {
  active: ['pending'],
  completed: ['paid', 'cancelled', 'refund-done'],
} as const

function fmtDay(iso: string) {
  const [y, m, d] = iso.split('-').map(Number)
  const dt = new Date(y!, m! - 1, d!)
  return {
    wd: dt.toLocaleDateString('en-GB', { weekday: 'short' }),
    day: String(dt.getDate()),
    mon: dt.toLocaleDateString('en-GB', { month: 'short' }),
  }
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

function dayHref(date: string | null, tab: string) {
  const q = new URLSearchParams()
  if (date) q.set('date', date)
  if (tab !== 'active') q.set('tab', tab)
  const s = q.toString()
  return s ? `/super-admin/bookings?${s}` : '/super-admin/bookings'
}

// Staff bookings home: day rail first, then Active vs Completed inside
// the day, cursor-paged. Days with zero bookings never appear; every
// query is indexed (date + status + _id), so thousands of rows stay
// instant.
export default async function SuperAdminBookingsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; cursor?: string; date?: string }>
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
  const cursor = typeof sp.cursor === 'string' && sp.cursor ? sp.cursor : null
  const dates = (await getBookingDates(60)) as string[]
  const wantDate = typeof sp.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : null
  const date = (wantDate && dates.includes(wantDate) ? wantDate : dates[0]) ?? null

  const [ui, sports] = await Promise.all([getUi(), getSports()])
  const page = date
    ? await getBookingsPage({ statuses: [...TABS[tab]], date, cursor, limit: PAGE_SIZE })
    : { items: [], nextCursor: null, total: 0 }
  const otherTab = tab === 'active' ? 'completed' : 'active'
  const otherTotal = date
    ? await getBookingsPage({ statuses: [...TABS[otherTab]], date, limit: 1 }).then((r) => r.total)
    : 0
  const counts = { [tab]: page.total, [otherTab]: otherTotal } as Record<string, number>
  const courtsBySport = await Promise.all(sports.map((s: { slug: string }) => getCourts(s.slug)))
  const courtName = new Map<string, string>()
  const sportName = new Map<string, string>()
  sports.forEach((s: { slug: string; name: string }, i: number) => {
    sportName.set(s.slug, s.name)
    for (const c of courtsBySport[i] as Array<{ id: string; name: string }>) courtName.set(c.id, c.name)
  })
  const [usersByPhone, avatars] = await Promise.all([
    getUsersByPhones(page.items.map((b: { userPhone: string }) => b.userPhone)),
    getAvatars(),
  ])
  const avatarPath = new Map<string, string>()
  for (const a of avatars as Array<{ id: string; path: string }>) avatarPath.set(a.id, a.path)

  const inr = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN')}`
  const s = ui.staff
  const tabs = [
    { id: 'active', label: s.bookingsTabActiveLabel, count: counts.active ?? 0 },
    { id: 'completed', label: s.bookingsTabCompletedLabel, count: counts.completed ?? 0 },
  ]
  const pageHref = (extra: { cursor?: string }) => {
    const q = new URLSearchParams()
    if (date) q.set('date', date)
    if (tab !== 'active') q.set('tab', tab)
    if (extra.cursor) q.set('cursor', extra.cursor)
    return `/super-admin/bookings?${q.toString()}`
  }

  return (
    <section className="mx-auto max-w-5xl px-4 py-6">
      <h1 className="text-3xl font-black tracking-tight text-white">{s.bookingsHeading}</h1>
      <p className="mt-1 text-sm text-white/60">{s.bookingsBody}</p>

      {dates.length > 0 && (
        <>
          <p className="mt-5 text-[11px] font-extrabold uppercase tracking-[0.18em] text-white/45">
            {s.bookingsDayLabel}
          </p>
          <div className="no-scrollbar mt-2 flex gap-2 overflow-x-auto px-0.5 py-1" role="listbox" aria-label={s.bookingsDayLabel}>
            {dates.map((d) => {
              const f = fmtDay(d)
              const selected = d === date
              return (
                <Link
                  key={d}
                  href={dayHref(d, tab)}
                  role="option"
                  aria-selected={selected}
                  className={`flex min-h-[68px] min-w-[64px] shrink-0 flex-col items-center justify-center rounded-2xl px-3 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-[0.97] ${
                    selected
                      ? 'bg-red text-white shadow-[0_8px_28px_rgba(220,38,38,0.45)]'
                      : 'bg-white/[0.04] text-white ring-1 ring-white/10 hover:bg-white/[0.09] hover:ring-white/20'
                  }`}
                >
                  <span className={`text-[10px] font-extrabold uppercase tracking-widest ${selected ? 'text-white/80' : 'text-red-300/90'}`}>{f.wd}</span>
                  <span className="text-[22px] font-black leading-none">{f.day}</span>
                  <span className={`text-[10px] font-bold ${selected ? 'text-white/80' : 'text-white/55'}`}>{f.mon}</span>
                </Link>
              )
            })}
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2 rounded-2xl bg-white/[0.03] p-1.5 ring-1 ring-white/10" role="tablist" aria-label={s.bookingsHeading}>
            {tabs.map((t) => {
              const on = t.id === tab
              return (
                <Link
                  key={t.id}
                  href={dayHref(date, t.id)}
                  role="tab"
                  aria-selected={on}
                  className={`flex min-h-[48px] items-center justify-center gap-2 rounded-xl text-[14px] font-extrabold tabular-nums transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-[0.99] ${
                    on ? 'bg-red text-white shadow-[0_8px_28px_rgba(220,38,38,0.45)]' : 'text-white/55 hover:text-white'
                  }`}
                >
                  {t.label}
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-black tabular-nums ${
                      on ? 'bg-black/25 text-white' : 'bg-white/[0.06] text-white/55'
                    }`}
                  >
                    {t.count}
                  </span>
                </Link>
              )
            })}
          </div>
        </>
      )}

      {date === null ? (
        <p className="mt-4 rounded-2xl bg-white/[0.03] px-4 py-3.5 text-center text-sm font-bold text-white/60 ring-1 ring-white/10">
          {s.bookingsEmptyLabel}
        </p>
      ) : page.items.length === 0 ? (
        <p className="mt-4 rounded-2xl bg-white/[0.03] px-4 py-3.5 text-center text-sm font-bold text-white/60 ring-1 ring-white/10">
          {s.bookingsEmptyLabel}
        </p>
      ) : (
        <>
          <ul className="mt-4 space-y-3 sm:grid sm:grid-cols-2 sm:items-start sm:gap-4 sm:space-y-0">
            {page.items.map(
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
                    className="overflow-hidden rounded-2xl bg-white/[0.03] ring-1 ring-white/10 transition-all hover:ring-white/25 active:scale-[0.99]"
                  >
                    <Link href={`/super-admin/bookings/${b.id}`} className="block px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        {face ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={face}
                            alt=""
                            aria-hidden
                            className="h-11 w-11 shrink-0 rounded-full bg-white/[0.05] object-cover ring-2 ring-red/60"
                          />
                        ) : (
                          <span
                            aria-hidden
                            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-red/15 text-lg font-black text-red-200 ring-2 ring-red/60"
                          >
                            {initials(name)}
                          </span>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[15px] font-extrabold text-white">{name}</p>
                          <p className="truncate text-[11px] font-semibold text-white/45 tabular-nums">{b.userPhone}</p>
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-black ${
                            b.status === 'paid'
                              ? 'bg-emerald-400/15 text-emerald-200 ring-1 ring-emerald-400/40'
                              : b.status === 'pending'
                                ? 'bg-red/15 text-red-200 ring-1 ring-red/40'
                                : 'bg-white/[0.06] text-white/50 ring-1 ring-white/15'
                          }`}
                        >
                          {b.status === 'paid'
                            ? s.bookingsPaidLabel
                            : b.status === 'pending'
                              ? s.bookingsPendingLabel
                              : s.bookingsCancelledLabel}
                        </span>
                      </div>
                      <div className="mt-2.5 flex items-end justify-between gap-3 border-t border-dashed border-white/10 pt-2.5">
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-extrabold text-white tabular-nums">
                            {fmtDay(b.date).day} {fmtDay(b.date).mon} · {fmtRange(b.slotStart, b.slotEnd)}
                          </p>
                          <p className="mt-0.5 truncate text-[11px] font-semibold text-white/45">
                            {sportName.get(b.sportSlug) ?? b.sportSlug} · {courtName.get(b.courtId) ?? ''}
                          </p>
                        </div>
                        <p className="shrink-0 text-[16px] font-black text-white tabular-nums">{inr(b.amountPaise)}</p>
                      </div>
                    </Link>
                  </li>
                )
              },
            )}
          </ul>
          <div className="mt-5 flex items-center justify-center gap-2">
            {cursor && (
              <Link
                href={pageHref({})}
                className="flex min-h-[48px] items-center rounded-full px-5 text-[13px] font-bold text-white/70 ring-1 ring-white/15 transition-all hover:bg-white/[0.05] hover:text-white"
              >
                {s.bookingsNewestLabel}
              </Link>
            )}
            {page.nextCursor && (
              <Link
                href={pageHref({ cursor: page.nextCursor })}
                className="flex min-h-[48px] items-center rounded-full bg-red px-6 text-[13px] font-extrabold text-white shadow-[0_8px_28px_rgba(220,38,38,0.45)] transition-all hover:brightness-110 active:scale-[0.98]"
              >
                {s.bookingsNextLabel}
              </Link>
            )}
          </div>
        </>
      )}
    </section>
  )
}
