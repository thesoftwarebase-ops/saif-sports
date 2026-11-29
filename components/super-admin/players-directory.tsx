'use client'

/*
 * Player directory: searchable, newest first. Read-only and safe fields
 * only — never passwords, security answers or payment secrets.
 */

import { useDeferredValue, useState } from 'react'
import { CalendarDays, Mail, Phone, Search, Users, X } from 'lucide-react'

export interface PlayerRow {
  id: string
  username: string
  phone: string
  email: string
  tagline: string
  createdAt: string | null
}

export interface PlayersCopy {
  heading: string
  body: string
  searchPlaceholder: string
  emptyLabel: string
  countLabel: string
  joinedLabel: string
  phoneLabel: string
  emailLabel: string
  noEmailLabel: string
  clearLabel: string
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

export function PlayersDirectory({
  players,
  copy,
}: {
  players: PlayerRow[]
  copy: PlayersCopy
}) {
  const [query, setQuery] = useState('')
  const deferred = useDeferredValue(query)
  const needle = deferred.trim().toLowerCase()
  const rows = needle
    ? players.filter((player) =>
        `${player.username} ${player.phone} ${player.email}`.toLowerCase().includes(needle),
      )
    : players

  return (
    <div className="space-y-5">
      <section className="relative overflow-hidden rounded-[26px] border border-white/[0.08] bg-gradient-to-br from-white/[0.04] via-white/[0.02] to-blue/[0.06] p-5 ring-1 ring-white/[0.03] md:p-6">
        <span
          aria-hidden
          className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-[radial-gradient(closest-side,rgba(31,58,147,0.22),transparent)] blur-2xl"
        />
        <div className="relative flex items-start gap-3">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue/15 text-blue-100 ring-1 ring-blue/30">
            <Users aria-hidden className="h-6 w-6" />
          </span>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-white md:text-3xl">{copy.heading}</h1>
            <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-white/55">{copy.body}</p>
            <span className="mt-2 inline-flex rounded-full bg-white/[0.04] px-3 py-1 text-[10px] font-extrabold uppercase tracking-[0.12em] text-white/40 ring-1 ring-white/10">
              {players.length} {copy.countLabel}
            </span>
          </div>
        </div>

        <div className="relative mt-5">
          <Search aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/30" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={copy.searchPlaceholder}
            aria-label={copy.searchPlaceholder}
            autoComplete="off"
            spellCheck={false}
            className="min-h-[50px] w-full rounded-xl bg-black/30 pl-10 pr-12 text-[14px] font-bold text-white ring-1 ring-white/10 transition-all placeholder:font-normal placeholder:text-white/25 focus:bg-black/40 focus:outline-none focus:ring-2 focus:ring-red"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label={copy.clearLabel}
              className="absolute right-1.5 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-white/35 transition-colors hover:bg-white/[0.05] hover:text-white/75"
            >
              <X aria-hidden className="h-4 w-4" />
            </button>
          )}
        </div>
      </section>

      <section className="rounded-[26px] border border-white/[0.08] bg-white/[0.02] p-4 ring-1 ring-white/[0.03] md:p-5">
        <div className="mb-3 flex items-center justify-between gap-3 px-1">
          <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-white/30">
            {rows.length} / {players.length} {copy.countLabel}
          </p>
        </div>
        <ul className="grid gap-2 sm:grid-cols-2">
          {rows.length === 0 && (
            <li className="col-span-full rounded-2xl bg-black/20 px-4 py-8 text-center text-[13px] font-semibold text-white/40 ring-1 ring-white/[0.06]">
              {copy.emptyLabel}
            </li>
          )}
          {rows.map((player) => {
            const created = joined(player.createdAt)
            return (
              <li key={player.id} className="rounded-2xl bg-white/[0.02] p-3.5 ring-1 ring-white/10">
                <div className="flex items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/[0.06] text-sm font-black text-white/75 ring-1 ring-white/10">
                    {(player.username || player.phone || 'P').slice(0, 1).toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-extrabold text-white">{player.username || player.phone}</p>
                    {player.tagline && (
                      <p className="mt-0.5 truncate text-[11px] font-semibold text-white/35">{player.tagline}</p>
                    )}
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold text-white/45">
                      <span className="inline-flex items-center gap-1">
                        <Phone aria-hidden className="h-3 w-3 shrink-0 text-white/25" />
                        {player.phone || '—'}
                      </span>
                      <span className="inline-flex min-w-0 items-center gap-1">
                        <Mail aria-hidden className="h-3 w-3 shrink-0 text-white/25" />
                        <span className="truncate">{player.email || copy.noEmailLabel}</span>
                      </span>
                      {created && (
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <CalendarDays aria-hidden className="h-3 w-3 shrink-0 text-white/25" />
                          {copy.joinedLabel} {created}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      </section>
    </div>
  )
}
