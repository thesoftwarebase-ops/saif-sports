'use client'

/*
 * Player directory: searchable, sortable, server-paginated. Safe fields only
 * — never passwords, security answers or payment secrets.
 */

import { useState, useTransition } from 'react'
import type { FormEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ArrowDownUp,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  HandCoins,
  Loader2,
  Mail,
  Phone,
  Search,
  Sparkles,
  UserCheck,
  UserPlus,
  Users,
  UserX,
  X,
} from 'lucide-react'

export interface PlayerRow {
  id: string
  kind: 'registered' | 'manual' | 'unregistered'
  username: string
  phone: string
  email: string
  tagline: string
  avatarId: string | null
  avatarBg: string | null
  avatarBgSwatch: string | null
  avatarPath: string | null
  createdAt: string | null
  manualCount: number
  lastManualDate: string | null
}

export interface PlayersCopy {
  heading: string
  body: string
  directoryLabel: string
  liveLabel: string
  counterCustomerLabel: string
  searchPlaceholder: string
  searchLabel: string
  emptyLabel: string
  countLabel: string
  joinedLabel: string
  phoneLabel: string
  emailLabel: string
  noEmailLabel: string
  clearLabel: string
  totalLabel: string
  newThisMonthLabel: string
  matchingLabel: string
  sortLabel: string
  sortNewestLabel: string
  sortOldestLabel: string
  sortNameLabel: string
  sortNameDescLabel: string
  sortPhoneLabel: string
  showingLabel: string
  ofLabel: string
  prevLabel: string
  nextLabel: string
  pageLabel: string
  noMatchLabel: string
  clearSearchLabel: string
  playerRoleLabel: string
  allLabel: string
  registeredLabel: string
  manualLabel: string
  manualBadgeLabel: string
  unregisteredLabel: string
  unregisteredBadgeLabel: string
  manualBookingsLabel: string
  lastBookingLabel: string
  addPlayerLabel: string
  openPlayerLabel: string
}

const dateFmt = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
})

function joined(value: string | null) {
  if (!value) return ''
  const date = new Date(value)
  return Number.isFinite(date.getTime()) ? dateFmt.format(date) : ''
}

function hrefFor(query: string, sort: string, page: number, kind: string) {
  const params = new URLSearchParams()
  if (query) params.set('q', query)
  if (sort !== 'newest') params.set('sort', sort)
  if (kind !== 'all') params.set('kind', kind)
  if (page > 1) params.set('page', String(page))
  const qs = params.toString()
  return `/super-admin/players${qs ? `?${qs}` : ''}`
}

function pageList(current: number, pages: number): Array<number | '…'> {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1)
  const keep = new Set([1, pages, current - 1, current, current + 1])
  const ordered = [...keep].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b)
  const out: Array<number | '…'> = []
  ordered.forEach((n, i) => {
    const previous = ordered[i - 1] ?? n
    if (i > 0 && n - previous > 1) out.push('…')
    out.push(n)
  })
  return out
}

export function PlayersDirectory({
  players,
  copy,
  total,
  allTotal,
  registeredTotal,
  manualTotal,
  unregisteredTotal,
  newThisMonth,
  page,
  pages,
  pageSize,
  query,
  sort,
  kind,
  canManage,
}: {
  players: PlayerRow[]
  copy: PlayersCopy
  canManage: boolean
  total: number
  allTotal: number
  registeredTotal: number
  manualTotal: number
  unregisteredTotal: number
  newThisMonth: number
  page: number
  pages: number
  pageSize: number
  query: string
  sort: string
  kind: string
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  // Keep the typed draft alongside the query it belongs to. A new URL query
  // (back/forward, category change) falls back to the committed value without
  // an effect and without losing unsaved typing for the current query.
  const [searchDraft, setSearchDraft] = useState({ value: query, query })
  const term = searchDraft.query === query ? searchDraft.value : query
  const setTerm = (value: string) => setSearchDraft({ value, query })

  const submitSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (pending) return
    // Read the DOM value too: it keeps Enter/button submissions reliable even
    // if the controlled input update has not committed yet.
    const submitted = String(new FormData(event.currentTarget).get('q') ?? term).trim()
    startTransition(() => router.replace(hrefFor(submitted, sort, 1, kind), { scroll: false }))
  }

  const sortOptions = [
    { value: 'newest', label: copy.sortNewestLabel },
    { value: 'oldest', label: copy.sortOldestLabel },
    { value: 'name', label: copy.sortNameLabel },
    { value: 'nameDesc', label: copy.sortNameDescLabel },
    { value: 'phone', label: copy.sortPhoneLabel },
  ]

  const rangeStart = total === 0 ? 0 : (page - 1) * pageSize + 1
  const rangeEnd = Math.min(page * pageSize, total)

  const clearSearch = () => {
    setTerm('')
    startTransition(() => router.replace(hrefFor('', sort, 1, kind), { scroll: false }))
  }

  const setSort = (next: string) => {
    startTransition(() => router.replace(hrefFor(query, next, 1, kind), { scroll: false }))
  }

  return (
    <div className="space-y-5">
      <section className="relative overflow-hidden rounded-[28px] border border-white/[0.08] bg-gradient-to-br from-white/[0.05] via-white/[0.02] to-blue/[0.08] p-5 ring-1 ring-white/[0.03] md:p-7">
        <span
          aria-hidden
          className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-[radial-gradient(closest-side,rgba(31,58,147,0.28),transparent)] blur-2xl"
        />
        <span
          aria-hidden
          className="pointer-events-none absolute -bottom-24 -left-20 h-56 w-56 rounded-full bg-[radial-gradient(closest-side,rgba(220,38,38,0.12),transparent)] blur-2xl"
        />
        <div className="relative flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <span className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue/15 text-blue-100 ring-1 ring-blue/30">
              <Users aria-hidden className="h-6 w-6" />
              <span aria-hidden className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-[#0d162e]" />
            </span>
            <div className="min-w-0">
              <p className="text-[9px] font-extrabold uppercase tracking-[0.18em] text-blue-200/60">{copy.directoryLabel}</p>
              <h1 className="mt-0.5 text-2xl font-black tracking-tight text-white md:text-3xl">{copy.heading}</h1>
              <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-white/55">{copy.body}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canManage && (
              <Link
                href="/super-admin/players/new"
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-red px-3.5 text-[11px] font-extrabold text-white shadow-[0_8px_24px_rgba(220,38,38,0.35)] ring-1 ring-white/15 transition-all hover:brightness-110"
              >
                <UserPlus aria-hidden className="h-3.5 w-3.5" />
                {copy.addPlayerLabel}
              </Link>
            )}
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/[0.08] px-3 py-1.5 text-[9px] font-extrabold uppercase tracking-[0.12em] text-emerald-200/75 ring-1 ring-emerald-400/20">
              <span aria-hidden className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
              {copy.liveLabel}
            </span>
          </div>
        </div>

        <div className="relative mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            { label: copy.registeredLabel, value: registeredTotal, icon: UserCheck, tone: 'text-blue-200/70', ring: 'ring-white/[0.07]', bg: 'bg-black/20' },
            { label: copy.manualLabel, value: manualTotal, icon: HandCoins, tone: 'text-blue-200/70', ring: 'ring-blue/20', bg: 'bg-blue/[0.08]' },
            { label: copy.unregisteredLabel, value: unregisteredTotal, icon: UserX, tone: 'text-amber-200/70', ring: 'ring-amber-400/20', bg: 'bg-amber-400/[0.06]' },
            { label: copy.newThisMonthLabel, value: newThisMonth, icon: Sparkles, tone: 'text-emerald-200/70', ring: 'ring-emerald-400/20', bg: 'bg-emerald-400/[0.06]' },
          ].map(({ label, value, icon: Icon, tone, ring, bg }) => (
            <div key={label} className={`relative overflow-hidden rounded-2xl ${bg} px-3 py-3 ring-1 ${ring}`}>
              <Icon aria-hidden className={`absolute right-2.5 top-2.5 h-4 w-4 ${tone}`} />
              <p className="pr-5 text-[9px] font-extrabold uppercase tracking-[0.1em] text-white/35">{label}</p>
              <p className={`mt-0.5 text-2xl font-black tabular-nums ${tone}`}>{value}</p>
            </div>
          ))}
        </div>

        <div className="relative mt-4 grid grid-cols-2 gap-1.5 rounded-2xl bg-black/20 p-1.5 ring-1 ring-white/[0.07] sm:grid-cols-4">
          {[
            { value: 'all', label: copy.allLabel, count: allTotal, icon: Users },
            { value: 'registered', label: copy.registeredLabel, count: registeredTotal, icon: UserCheck },
            { value: 'manual', label: copy.manualLabel, count: manualTotal, icon: HandCoins },
            { value: 'unregistered', label: copy.unregisteredLabel, count: unregisteredTotal, icon: UserX },
          ].map((category) => {
            const active = kind === category.value
            const Icon = category.icon
            return (
              <Link
                key={category.value}
                href={hrefFor(query, sort, 1, category.value)}
                scroll={false}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-2 text-[11px] font-extrabold transition-all ${
                  active
                    ? 'bg-gradient-to-r from-red to-[#a31212] text-white shadow-[0_8px_20px_rgba(220,38,38,0.25)] ring-1 ring-white/15'
                    : 'text-white/45 hover:bg-white/[0.05] hover:text-white/75'
                }`}
              >
                <Icon aria-hidden className="h-3.5 w-3.5 shrink-0 opacity-70" />
                {category.label}
                <span className={`rounded-full px-1.5 py-0.5 text-[9px] tabular-nums ${active ? 'bg-white/20 text-white' : 'bg-white/[0.04] text-white/30'}`}>
                  {category.count}
                </span>
              </Link>
            )
          })}
        </div>

        <form onSubmit={submitSearch} className="relative mt-4 flex flex-col gap-2 sm:flex-row">
          <div className="relative min-w-0 flex-1">
            <Search aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/30" />
            <input
              name="q"
              value={term}
              onChange={(event) => setTerm(event.target.value)}
              placeholder={copy.searchPlaceholder}
              aria-label={copy.searchPlaceholder}
              autoComplete="off"
              spellCheck={false}
              className="min-h-[50px] w-full rounded-xl bg-black/30 pl-10 pr-12 text-[14px] font-bold text-white ring-1 ring-white/10 transition-all placeholder:font-normal placeholder:text-white/25 focus:bg-black/40 focus:outline-none focus:ring-2 focus:ring-red"
            />
            {term && (
              <button
                type="button"
                onClick={clearSearch}
                aria-label={copy.clearSearchLabel}
                className="absolute right-1.5 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-white/35 transition-colors hover:bg-white/[0.05] hover:text-white/75"
              >
                <X aria-hidden className="h-4 w-4" />
              </button>
            )}
          </div>
          <button
            type="submit"
            disabled={pending}
            className="flex min-h-[50px] items-center justify-center gap-2 rounded-xl bg-red px-5 text-[12px] font-extrabold text-white shadow-[0_8px_24px_rgba(220,38,38,0.3)] transition-all hover:brightness-110 disabled:cursor-wait disabled:opacity-60 sm:min-w-[120px]"
          >
            {pending ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : <Search aria-hidden className="h-4 w-4" />}
            {copy.searchLabel}
          </button>
          <label className="relative flex min-h-[50px] min-w-0 items-center gap-2 rounded-xl bg-black/30 pl-3.5 pr-2 text-[12px] font-extrabold text-white/60 ring-1 ring-white/10 sm:w-52">
            <ArrowDownUp aria-hidden className="h-4 w-4 shrink-0 text-white/30" />
            <span className="sr-only">{copy.sortLabel}</span>
            <select
              value={sort}
              onChange={(event) => setSort(event.target.value)}
              className="min-w-0 flex-1 appearance-none bg-transparent py-3 pr-7 text-[12px] font-extrabold text-white outline-none"
              aria-label={copy.sortLabel}
            >
              {sortOptions.map((option) => (
                <option key={option.value} value={option.value} className="bg-[#080f25] text-white">
                  {option.label}
                </option>
              ))}
            </select>
            <ChevronDown aria-hidden className="pointer-events-none absolute right-3.5 h-4 w-4 text-white/30" />
          </label>
        </form>
      </section>

      <section className="rounded-[26px] border border-white/[0.08] bg-white/[0.02] p-4 ring-1 ring-white/[0.03] md:p-5" aria-busy={pending}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1">
          <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-white/30">
            {copy.showingLabel} {rangeStart}–{rangeEnd} {copy.ofLabel} {total} {copy.countLabel}
            {query ? ` · “${query}”` : ''}
          </p>
          {query && (
            <button
              type="button"
              onClick={clearSearch}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-full bg-white/[0.04] px-3 text-[10px] font-extrabold text-white/50 ring-1 ring-white/10 transition-colors hover:bg-white/[0.07] hover:text-white"
            >
              <X aria-hidden className="h-3 w-3" />
              {copy.clearSearchLabel}
            </button>
          )}
        </div>

        <ul className={`grid gap-2.5 transition-opacity sm:grid-cols-2 xl:grid-cols-3 ${pending ? 'opacity-60' : ''}`}>
          {players.length === 0 && (
            <li className="col-span-full rounded-2xl bg-black/20 px-4 py-10 text-center ring-1 ring-white/[0.06]">
              <p className="text-[13px] font-semibold text-white/45">{query ? copy.noMatchLabel : copy.emptyLabel}</p>
              {query && (
                <button
                  type="button"
                  onClick={clearSearch}
                  className="mt-3 inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-white/[0.05] px-4 text-[12px] font-extrabold text-white/65 ring-1 ring-white/10 transition-colors hover:bg-white/[0.08] hover:text-white"
                >
                  <X aria-hidden className="h-3.5 w-3.5" />
                  {copy.clearSearchLabel}
                </button>
              )}
            </li>
          )}
          {players.map((player) => {
            const created = joined(player.kind === 'registered' ? player.createdAt : player.lastManualDate)
            const name = player.username || player.phone || 'Player'
            const accent =
              player.kind === 'unregistered'
                ? 'border-t-amber-400/45'
                : player.kind === 'manual'
                  ? 'border-t-blue/40'
                  : 'border-t-white/10'
            const avatarRing =
              player.kind === 'unregistered'
                ? 'ring-amber-400/30'
                : player.kind === 'manual'
                  ? 'ring-blue/30'
                  : 'ring-white/15'
            return (
              <li
                key={player.id}
                className={`group relative overflow-hidden rounded-2xl border-t-2 ${accent} bg-white/[0.02] p-3.5 ring-1 ring-white/10 transition-all hover:-translate-y-0.5 hover:bg-white/[0.04] hover:ring-white/15`}
              >
                <span
                  aria-hidden
                  className="pointer-events-none absolute -right-10 -top-12 h-28 w-28 rounded-full bg-blue/10 blur-2xl opacity-0 transition-opacity group-hover:opacity-100"
                />
                <div className="relative flex items-start gap-3">
                  {player.avatarPath ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={player.avatarPath}
                      alt=""
                      aria-hidden
                      width={48}
                      height={48}
                      style={player.avatarBgSwatch ? { backgroundColor: player.avatarBgSwatch } : undefined}
                      className={`h-12 w-12 shrink-0 rounded-full object-cover ring-1 ${avatarRing}`}
                    />
                  ) : (
                    <span
                      className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue/30 to-red/20 text-sm font-black text-white ring-1 ${avatarRing}`}
                      style={player.avatarBgSwatch ? { backgroundColor: player.avatarBgSwatch } : undefined}
                    >
                      {name.slice(0, 1).toUpperCase()}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="truncate text-[14px] font-extrabold text-white">{name}</p>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-[0.08em] ring-1 ${
                          player.kind === 'unregistered'
                            ? 'bg-amber-400/10 text-amber-200/75 ring-amber-400/20'
                            : player.kind === 'manual'
                              ? 'bg-blue/10 text-blue-200/70 ring-blue/20'
                              : 'bg-blue/10 text-blue-200/70 ring-blue/20'
                        }`}
                      >
                        {player.kind === 'unregistered'
                          ? copy.unregisteredBadgeLabel
                          : player.kind === 'manual'
                            ? copy.manualBadgeLabel
                            : copy.playerRoleLabel}
                      </span>
                      <ChevronRight
                        aria-hidden
                        className="mt-0.5 h-3 w-3 shrink-0 text-white/15 transition-all group-hover:translate-x-0.5 group-hover:text-white/45"
                      />
                    </div>
                    <div className="mt-0.5 flex min-w-0 items-center gap-1.5">
                      {player.tagline ? (
                        <p className="truncate text-[11px] font-semibold text-white/35">{player.tagline}</p>
                      ) : player.kind === 'registered' ? (
                        <p className="text-[11px] font-semibold text-white/20">—</p>
                      ) : (
                        <p className="text-[11px] font-semibold text-white/25">{copy.counterCustomerLabel}</p>
                      )}
                      {player.kind === 'registered' && player.manualCount > 0 && (
                        <span className="shrink-0 rounded-full bg-white/[0.04] px-1.5 py-0.5 text-[8px] font-extrabold uppercase tracking-[0.06em] text-white/35 ring-1 ring-white/[0.07]">
                          {copy.manualBadgeLabel} ×{player.manualCount}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="relative mt-3 grid gap-1.5 border-t border-white/[0.06] pt-3 text-[11px] font-semibold text-white/50">
                  {player.phone ? (
                    <a
                      href={`tel:${player.phone.replace(/[^\d+]/g, '')}`}
                      aria-label={`${copy.phoneLabel}: ${player.phone}`}
                      className="group/contact relative z-20 flex min-w-0 items-center gap-2 transition-colors hover:text-white"
                    >
                      <Phone aria-hidden className="h-3.5 w-3.5 shrink-0 text-white/25 group-hover/contact:text-blue-200/70" />
                      <span className="truncate tabular-nums">{player.phone}</span>
                    </a>
                  ) : (
                    <span className="flex min-w-0 items-center gap-2">
                      <Phone aria-hidden className="h-3.5 w-3.5 shrink-0 text-white/25" />—
                    </span>
                  )}
                  {player.email ? (
                    <a
                      href={`mailto:${player.email}`}
                      aria-label={`${copy.emailLabel}: ${player.email}`}
                      className="group/contact relative z-20 flex min-w-0 items-center gap-2 transition-colors hover:text-white"
                    >
                      <Mail aria-hidden className="h-3.5 w-3.5 shrink-0 text-white/25 group-hover/contact:text-blue-200/70" />
                      <span className="truncate">{player.email}</span>
                    </a>
                  ) : (
                    <span className="flex min-w-0 items-center gap-2">
                      <Mail aria-hidden className="h-3.5 w-3.5 shrink-0 text-white/25" />
                      <span className="truncate">{copy.noEmailLabel}</span>
                    </span>
                  )}
                  {created && (
                    <span className="flex items-center gap-2 tabular-nums">
                      <CalendarDays aria-hidden className="h-3.5 w-3.5 shrink-0 text-white/25" />
                      {player.kind === 'registered' ? copy.joinedLabel : copy.lastBookingLabel} {created}
                    </span>
                  )}
                  {(player.kind === 'manual' || player.kind === 'unregistered') && player.manualCount > 0 && (
                    <span className="mt-0.5 inline-flex w-fit items-center gap-1 rounded-full bg-amber-400/[0.07] px-2 py-0.5 text-[9px] font-extrabold text-amber-200/60 ring-1 ring-amber-400/15">
                      <HandCoins aria-hidden className="h-2.5 w-2.5" />
                      {player.manualCount} {copy.manualBookingsLabel}
                    </span>
                  )}
                </div>
                {player.phone && (
                  <Link
                    href={`/super-admin/players/${encodeURIComponent(player.phone)}`}
                    aria-label={`${copy.openPlayerLabel}: ${name}`}
                    className="absolute inset-0 z-10 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red"
                  />
                )}
              </li>
            )
          })}
        </ul>

        {pages > 1 && (
          <nav aria-label={copy.pageLabel} className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] px-1 pt-4">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.1em] text-white/30">
              {copy.pageLabel} {page} {copy.ofLabel} {pages}
            </p>
            <div className="flex flex-wrap items-center gap-1.5">
              {page > 1 ? (
                <Link
                  href={hrefFor(query, sort, page - 1, kind)}
                  scroll={false}
                  className="flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-[12px] font-extrabold text-white/60 ring-1 ring-white/10 transition-all hover:bg-white/[0.06] hover:text-white"
                >
                  <ChevronLeft aria-hidden className="h-4 w-4" />
                  {copy.prevLabel}
                </Link>
              ) : (
                <span className="flex min-h-[44px] cursor-not-allowed items-center gap-1.5 rounded-xl px-3 text-[12px] font-extrabold text-white/20 ring-1 ring-white/[0.05]">
                  <ChevronLeft aria-hidden className="h-4 w-4" />
                  {copy.prevLabel}
                </span>
              )}
              {pageList(page, pages).map((item, index) =>
                item === '…' ? (
                  <span key={`gap-${index}`} className="px-1 text-white/25">
                    …
                  </span>
                ) : (
                  <Link
                    key={item}
                    href={hrefFor(query, sort, item, kind)}
                    scroll={false}
                    aria-current={item === page ? 'page' : undefined}
                    aria-label={`${copy.pageLabel} ${item}`}
                    className={`flex h-11 min-w-11 items-center justify-center rounded-xl px-2 text-[12px] font-extrabold tabular-nums ring-1 transition-all ${
                      item === page
                        ? 'bg-red text-white ring-red/40 shadow-[0_8px_20px_rgba(220,38,38,0.3)]'
                        : 'text-white/55 ring-white/10 hover:bg-white/[0.06] hover:text-white'
                    }`}
                  >
                    {item}
                  </Link>
                ),
              )}
              {page < pages ? (
                <Link
                  href={hrefFor(query, sort, page + 1, kind)}
                  scroll={false}
                  className="flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-[12px] font-extrabold text-white/60 ring-1 ring-white/10 transition-all hover:bg-white/[0.06] hover:text-white"
                >
                  {copy.nextLabel}
                  <ChevronRight aria-hidden className="h-4 w-4" />
                </Link>
              ) : (
                <span className="flex min-h-[44px] cursor-not-allowed items-center gap-1.5 rounded-xl px-3 text-[12px] font-extrabold text-white/20 ring-1 ring-white/[0.05]">
                  {copy.nextLabel}
                  <ChevronRight aria-hidden className="h-4 w-4" />
                </span>
              )}
            </div>
          </nav>
        )}
      </section>
    </div>
  )
}
