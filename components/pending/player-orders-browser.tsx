'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  History,
  ShieldCheck,
  TriangleAlert,
} from 'lucide-react'
import {
  PlayerOrderCard,
  type PlayerOrderCopy,
  type PlayerOrderRow,
} from '@/components/pending/player-order-card'
import type { PaymentCheckoutConfig } from '@/components/lib/razorpay-checkout'

const PLAYER_FILTERS = ['to-pay', 'paid', 'shut', 'history'] as const
export type PlayerFilter = (typeof PLAYER_FILTERS)[number]

const PAGE_SIZE: Record<PlayerFilter, number> = {
  'to-pay': 5,
  paid: 5,
  shut: 5,
  history: 8,
}

export interface PlayerOrdersBrowserCopy {
  filterLabel: string
  prevPageLabel: string
  nextPageLabel: string
  bookLabel: string
  filters: Record<PlayerFilter, string>
  empty: Record<PlayerFilter, string>
}

function pageNumbers(page: number, pages: number) {
  return [...new Set([1, pages, page - 1, page, page + 1])]
    .filter((n) => n >= 1 && n <= pages)
    .sort((a, b) => a - b)
}

function Pagination({
  page,
  pages,
  onPage,
  prevLabel,
  nextLabel,
}: {
  page: number
  pages: number
  onPage: (page: number) => void
  prevLabel: string
  nextLabel: string
}) {
  if (pages <= 1) return null
  const nums = pageNumbers(page, pages)
  const base =
    'flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-[12px] font-extrabold tabular-nums transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-[0.97]'
  return (
    <nav className="mt-4 flex items-center justify-center gap-1.5" aria-label={`${prevLabel} / ${nextLabel}`}>
      <button
        type="button"
        onClick={() => onPage(Math.max(1, page - 1))}
        disabled={page <= 1}
        aria-label={prevLabel}
        className={`${base} text-white/65 ring-1 ring-white/10 hover:bg-white/[0.06] hover:text-white disabled:pointer-events-none disabled:text-white/25 disabled:ring-white/[0.08]`}
      >
        <ChevronLeft aria-hidden className="h-4 w-4" />
      </button>
      <span className="flex min-h-[44px] min-w-[62px] items-center justify-center rounded-full bg-white/[0.04] px-3 text-[12px] font-extrabold text-white/60 ring-1 ring-white/[0.08] tabular-nums sm:hidden">
        {page} / {pages}
      </span>
      <span className="hidden items-center gap-1.5 sm:flex">
        {nums.map((n, i) => (
          <span key={n} className="flex items-center gap-1.5">
            {i > 0 && nums[i - 1]! < n - 1 && (
              <span aria-hidden className="px-0.5 text-[12px] font-black text-white/30">
                …
              </span>
            )}
            <button
              type="button"
              onClick={() => onPage(n)}
              aria-label={String(n)}
              aria-current={n === page ? 'page' : undefined}
              className={`${base} ${
                n === page
                  ? 'bg-red text-white shadow-[0_6px_20px_rgba(220,38,38,0.4)]'
                  : 'text-white/55 ring-1 ring-white/[0.08] hover:bg-white/[0.04] hover:text-white'
              }`}
            >
              {n}
            </button>
          </span>
        ))}
      </span>
      <button
        type="button"
        onClick={() => onPage(Math.min(pages, page + 1))}
        disabled={page >= pages}
        aria-label={nextLabel}
        className={`${base} text-white/65 ring-1 ring-white/10 hover:bg-white/[0.06] hover:text-white disabled:pointer-events-none disabled:text-white/25 disabled:ring-white/[0.08]`}
      >
        <ChevronRight aria-hidden className="h-4 w-4" />
      </button>
    </nav>
  )
}

export function PlayerOrdersBrowser({
  lists,
  initialFilter,
  copy,
  labels,
  dev,
  payment,
  checkoutName,
  player,
  today,
}: {
  lists: Record<PlayerFilter, PlayerOrderRow[]>
  initialFilter: PlayerFilter
  copy: PlayerOrderCopy
  labels: PlayerOrdersBrowserCopy
  dev: boolean
  payment: PaymentCheckoutConfig
  checkoutName: string
  player?: { name?: string; phone?: string }
  today: string
}) {
  const [filter, setFilter] = useState<PlayerFilter>(initialFilter)
  const [requestedPage, setRequestedPage] = useState(1)
  const listAnchor = useRef<HTMLDivElement | null>(null)
  const mounted = useRef(false)

  const rows = lists[filter]
  const pageSize = PAGE_SIZE[filter]
  const pages = Math.max(1, Math.ceil(rows.length / pageSize))
  const page = Math.min(requestedPage, pages)
  const shown = rows.slice((page - 1) * pageSize, page * pageSize)

  // After a filter or page change, keep the results under the sticky
  // filters instead of leaving the player halfway down a stale list.
  // A tap while already at the top never jumps.
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true
      return
    }
    const anchor = listAnchor.current
    if (!anchor || window.scrollY === 0) return
    anchor.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [filter, page])

  const choose = (next: PlayerFilter) => {
    if (next === filter) return
    setFilter(next)
    setRequestedPage(1)
  }

  const goTo = (next: number) => {
    setRequestedPage(next)
  }

  const EmptyIcon =
    filter === 'to-pay' || filter === 'paid'
      ? filter === 'to-pay'
        ? ShieldCheck
        : CircleCheck
      : filter === 'shut'
        ? TriangleAlert
        : History
  const emptyTone =
    filter === 'shut'
      ? { shell: 'bg-amber-400/10 ring-amber-400/30', icon: 'text-amber-200' }
      : filter === 'history'
        ? { shell: 'bg-white/[0.04] ring-white/10', icon: 'text-white/50' }
        : { shell: 'bg-emerald-400/10 ring-emerald-400/30', icon: 'text-emerald-200' }
  const activeTone: Record<PlayerFilter, string> = {
    'to-pay': 'bg-gradient-to-b from-red to-[#b91c1c] text-white shadow-[0_8px_24px_-12px_rgba(220,38,38,0.9)]',
    paid: 'bg-emerald-400/15 text-emerald-100 ring-1 ring-emerald-400/30',
    shut: 'bg-amber-400/15 text-amber-100 ring-1 ring-amber-400/30',
    history: 'bg-white/[0.1] text-white ring-1 ring-white/20',
  }

  return (
    <>
      <div className="sticky top-[77px] z-30 -mx-4 mt-4 border-y border-white/[0.06] bg-[#060f28]/92 px-4 py-2 backdrop-blur-xl md:top-0 md:rounded-2xl md:border md:border-white/[0.07]">
        <div
          role="group"
          aria-label={labels.filterLabel}
          className="mx-auto grid max-w-5xl grid-cols-4 gap-1 rounded-2xl bg-black/25 p-1 ring-1 ring-white/[0.07]"
        >
          {PLAYER_FILTERS.map((id) => {
            const on = id === filter
            return (
              <button
                key={id}
                type="button"
                onClick={() => choose(id)}
                aria-pressed={on}
                className={`flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl px-1 text-[11px] font-extrabold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-[0.98] ${
                  on
                    ? activeTone[id]
                    : 'text-white/50 hover:bg-white/[0.04] hover:text-white/80'
                }`}
              >
                <span className="truncate">{labels.filters[id]}</span>
                <span
                  className={`shrink-0 rounded-full px-1.5 py-px text-[10px] font-black tabular-nums ${
                    on ? 'bg-black/25 text-white' : 'bg-white/[0.06] text-white/45'
                  }`}
                >
                  {lists[id].length}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      <div ref={listAnchor} className="scroll-mt-[149px] md:scroll-mt-[80px]" />

      {shown.length === 0 ? (
        <div
          role="status"
          className="mt-3 flex flex-col items-center rounded-[24px] bg-white/[0.02] px-4 py-10 text-center ring-1 ring-white/10"
        >
          <span className={`flex h-14 w-14 items-center justify-center rounded-full ring-1 ${emptyTone.shell}`}>
            <EmptyIcon aria-hidden className={`h-6 w-6 ${emptyTone.icon}`} />
          </span>
          <p className="mt-3 text-sm font-bold text-white/60">{labels.empty[filter]}</p>
          {(filter === 'to-pay' || filter === 'history') && (
            <Link
              href="/dashboard"
              className="mt-4 flex min-h-[44px] items-center justify-center rounded-full bg-white/[0.05] px-5 text-[12px] font-extrabold text-white/70 ring-1 ring-white/10 transition-all hover:bg-white/[0.08] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red"
            >
              {labels.bookLabel}
            </Link>
          )}
        </div>
      ) : (
        <ul
          key={`${filter}-${page}`}
          className={`row-rise mt-3 ${
            filter === 'history' ? 'space-y-2' : 'grid gap-3 sm:grid-cols-2'
          }`}
        >
          {shown.map((order) => (
            <PlayerOrderCard
              key={order.id}
              order={order}
              variant={filter === 'to-pay' ? 'owed' : filter === 'paid' ? 'paid' : filter === 'shut' ? 'shut' : 'history'}
              copy={copy}
              dev={dev}
              payment={payment}
              checkoutName={checkoutName}
              player={player}
              today={today}
            />
          ))}
        </ul>
      )}

      <Pagination
        page={page}
        pages={pages}
        onPage={goTo}
        prevLabel={labels.prevPageLabel}
        nextLabel={labels.nextPageLabel}
      />
    </>
  )
}
