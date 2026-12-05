'use client'

import Link from 'next/link'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  Archive,
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Inbox,
  Loader2,
  Mail,
  Phone,
  RotateCcw,
  Search,
  TriangleAlert,
  X,
} from 'lucide-react'
import { authedFetch } from '@/components/lib/authed-fetch'
import { toast } from '@/components/ui/toaster'

export type EnquiryStatus = 'new' | 'read' | 'archived'

export interface InboxEnquiry {
  id: string
  name: string
  email: string
  phone: string
  question: string
  createdAt: string
  receivedLabel: string
  status: EnquiryStatus
}

export interface EnquiriesInboxCopy {
  title: string
  body: string
  totalLabel: string
  newLabel: string
  lastReceivedLabel: string
  noneLabel: string
  searchLabel: string
  searchPlaceholder: string
  clearSearchLabel: string
  clearFiltersLabel: string
  filterAllLabel: string
  filterNewLabel: string
  filterReadLabel: string
  filterArchivedLabel: string
  statusNewLabel: string
  statusReadLabel: string
  statusArchivedLabel: string
  openLabel: string
  closeLabel: string
  markReadLabel: string
  markUnreadLabel: string
  archiveLabel: string
  restoreLabel: string
  emailLabel: string
  phoneLabel: string
  questionLabel: string
  receivedLabel: string
  contactEmailLabel: string
  contactPhoneLabel: string
  emptyLabel: string
  emptyFilterLabel: string
  emailMissingTitle: string
  emailMissingBody: string
  emailSettingsLabel: string
  previousLabel: string
  nextLabel: string
  pageLabel: string
  ofLabel: string
  showingLabel: string
  detailLabel: string
  savedTitle: string
  savedBody: string
  saveFailedLabel: string
  invalidLabel: string
}

type Filter = 'all' | EnquiryStatus
const PAGE_SIZE = 8

function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')
}

function statusMeta(status: EnquiryStatus, copy: EnquiriesInboxCopy) {
  if (status === 'read') {
    return {
      label: copy.statusReadLabel,
      dot: 'bg-emerald-400',
      pill: 'bg-emerald-400/[0.08] text-emerald-200 ring-emerald-400/25',
    }
  }
  if (status === 'archived') {
    return {
      label: copy.statusArchivedLabel,
      dot: 'bg-white/25',
      pill: 'bg-white/[0.05] text-white/40 ring-white/10',
    }
  }
  return {
    label: copy.statusNewLabel,
    dot: 'bg-red',
    pill: 'bg-red/10 text-red-200 ring-red/30',
  }
}

function Stat({
  icon: Icon,
  label,
  value,
  small = false,
}: {
  icon: typeof Inbox
  label: string
  value: string
  small?: boolean
}) {
  return (
    <div className="rounded-2xl bg-black/20 px-3 py-3 ring-1 ring-white/[0.07]">
      <Icon aria-hidden className="h-4 w-4 text-white/25" />
      <p className="mt-2 text-[9px] font-extrabold uppercase tracking-[0.1em] text-white/35">
        {label}
      </p>
      <p
        className={`mt-0.5 font-black tabular-nums text-white ${
          small ? 'text-[11px] leading-tight' : 'text-lg'
        }`}
      >
        {value}
      </p>
    </div>
  )
}

function EnquiryCard({
  item,
  copy,
  busy,
  onOpen,
  onStatus,
}: {
  item: InboxEnquiry
  copy: EnquiriesInboxCopy
  busy: boolean
  onOpen: () => void
  onStatus: (status: EnquiryStatus) => void
}) {
  const meta = statusMeta(item.status, copy)
  const unread = item.status === 'new'
  return (
    <article
      className={`relative overflow-hidden rounded-[22px] border p-3.5 ring-1 transition-all ${
        unread
          ? 'border-red/20 bg-red/[0.035]'
          : 'border-white/[0.08] bg-white/[0.02]'
      } ${item.status === 'archived' ? 'opacity-70' : ''}`}
    >
      {unread && (
        <span
          aria-hidden
          className="absolute inset-y-3 left-0 w-[2px] rounded-full bg-red shadow-[0_0_12px_rgba(220,38,38,0.9)]"
        />
      )}
      <div className="flex items-start gap-3">
        <span
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-[13px] font-black tracking-wide ${
            unread
              ? 'bg-gradient-to-br from-red to-[#a31212] text-white shadow-[0_8px_24px_rgba(220,38,38,0.35)] ring-1 ring-white/20'
              : 'bg-white/[0.06] text-white/55 ring-1 ring-white/10'
          }`}
        >
          {initials(item.name)}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate text-[15px] font-extrabold tracking-tight text-white">
              {item.name}
            </h3>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[8px] font-extrabold uppercase tracking-[0.1em] ring-1 ${meta.pill}`}
            >
              <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} />
              {meta.label}
            </span>
            <span className="ml-auto inline-flex items-center gap-1 text-[9px] font-semibold tabular-nums text-white/35">
              <CalendarDays aria-hidden className="h-3 w-3" />
              {item.receivedLabel}
            </span>
          </div>
          <p className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] font-semibold text-white/40">
            <a
              href={`mailto:${item.email}`}
              aria-label={copy.contactEmailLabel}
              className="inline-flex min-w-0 items-center gap-1 transition-colors hover:text-white"
            >
              <Mail aria-hidden className="h-3 w-3 shrink-0" />
              <span className="truncate">{item.email}</span>
            </a>
            <a
              href={`tel:${item.phone}`}
              aria-label={copy.contactPhoneLabel}
              className="inline-flex items-center gap-1 transition-colors hover:text-white"
            >
              <Phone aria-hidden className="h-3 w-3 shrink-0" />
              {item.phone}
            </a>
          </p>
          <p className="mt-2 line-clamp-2 text-[12px] leading-relaxed text-white/60">
            {item.question}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={onOpen}
              suppressHydrationWarning
              className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full bg-white/[0.05] px-2.5 text-[10px] font-extrabold text-white/65 ring-1 ring-white/10 transition-all hover:bg-white/[0.09] hover:text-white active:scale-[0.98]"
            >
              <ArrowUpRight aria-hidden className="h-3 w-3" />
              {copy.openLabel}
            </button>
            <button
              type="button"
              onClick={() => onStatus(item.status === 'read' ? 'new' : 'read')}
              disabled={busy}
              suppressHydrationWarning
              className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full px-2.5 text-[10px] font-extrabold text-white/45 ring-1 ring-white/10 transition-all hover:bg-white/[0.06] hover:text-white active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {item.status === 'read' ? (
                <Mail aria-hidden className="h-3 w-3" />
              ) : (
                <Check aria-hidden className="h-3 w-3" />
              )}
              {item.status === 'read' ? copy.markUnreadLabel : copy.markReadLabel}
            </button>
            <button
              type="button"
              onClick={() => onStatus(item.status === 'archived' ? 'new' : 'archived')}
              disabled={busy}
              suppressHydrationWarning
              className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full px-2.5 text-[10px] font-extrabold text-white/45 ring-1 ring-white/10 transition-all hover:bg-white/[0.06] hover:text-white active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {item.status === 'archived' ? (
                <RotateCcw aria-hidden className="h-3 w-3" />
              ) : (
                <Archive aria-hidden className="h-3 w-3" />
              )}
              {item.status === 'archived' ? copy.restoreLabel : copy.archiveLabel}
            </button>
            {busy && (
              <Loader2 aria-hidden className="ml-1 h-3.5 w-3.5 animate-spin text-white/35" />
            )}
          </div>
        </div>
      </div>
    </article>
  )
}

export function EnquiriesInbox({
  items,
  copy,
  emailReady,
}: {
  items: InboxEnquiry[]
  copy: EnquiriesInboxCopy
  emailReady: boolean
}) {
  const router = useRouter()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [page, setPage] = useState(1)
  const [openId, setOpenId] = useState<string | null>(null)
  const [statuses, setStatuses] = useState<Record<string, EnquiryStatus>>({})
  const [busyId, setBusyId] = useState<string | null>(null)
  const closeRef = useRef<HTMLButtonElement | null>(null)

  const resolved = useMemo(
    () =>
      items.map((item) => ({
        ...item,
        status: statuses[item.id] ?? item.status,
      })),
    [items, statuses],
  )

  const counts = useMemo(
    () => ({
      all: resolved.length,
      new: resolved.filter((item) => item.status === 'new').length,
      read: resolved.filter((item) => item.status === 'read').length,
      archived: resolved.filter((item) => item.status === 'archived').length,
    }),
    [resolved],
  )

  const filtered = useMemo(() => {
    const search = query.trim().toLowerCase()
    const digits = search.replace(/\D/g, '')
    return resolved.filter((item) => {
      if (filter !== 'all' && item.status !== filter) return false
      if (!search) return true
      if (
        [item.name, item.email, item.phone, item.question].some((value) =>
          value.toLowerCase().includes(search),
        )
      ) {
        return true
      }
      return digits.length > 0 && item.phone.replace(/\D/g, '').includes(digits)
    })
  }, [filter, query, resolved])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const start = (currentPage - 1) * PAGE_SIZE
  const visible = filtered.slice(start, start + PAGE_SIZE)
  const end = Math.min(start + PAGE_SIZE, filtered.length)
  const openItem = resolved.find((item) => item.id === openId) ?? null
  const lastReceived = items[0]?.receivedLabel ?? copy.noneLabel
  const hasItems = items.length > 0
  const filters: Array<{ id: Filter; label: string; count: number }> = [
    { id: 'all', label: copy.filterAllLabel, count: counts.all },
    { id: 'new', label: copy.filterNewLabel, count: counts.new },
    { id: 'read', label: copy.filterReadLabel, count: counts.read },
    { id: 'archived', label: copy.filterArchivedLabel, count: counts.archived },
  ]

  useEffect(() => {
    if (!openId) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeRef.current?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpenId(null)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = previous
      window.removeEventListener('keydown', onKey)
    }
  }, [openId])

  const updateStatus = async (id: string, status: EnquiryStatus) => {
    if (busyId) return
    setBusyId(id)
    try {
      const res = await authedFetch('/api/super-admin/enquiries', {
        method: 'PATCH',
        session: true,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, status }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok) {
        toast.show({
          title: copy.saveFailedLabel,
          body: res.status === 422 ? copy.invalidLabel : copy.saveFailedLabel,
          tone: 'error',
        })
        return
      }
      setStatuses((current) => ({ ...current, [id]: status }))
      toast.show({ title: copy.savedTitle, body: copy.savedBody, tone: 'success' })
      router.refresh()
    } catch {
      toast.show({
        title: copy.saveFailedLabel,
        body: copy.saveFailedLabel,
        tone: 'error',
      })
    } finally {
      setBusyId(null)
    }
  }

  const changeQuery = (value: string) => {
    setQuery(value)
    setPage(1)
  }

  const changeFilter = (value: Filter) => {
    setFilter(value)
    setPage(1)
  }

  const clearFilters = () => {
    setQuery('')
    setFilter('all')
    setPage(1)
  }

  return (
    <div className="space-y-4">
      <section className="relative overflow-hidden rounded-[28px] border border-white/[0.08] bg-gradient-to-br from-white/[0.05] via-white/[0.02] to-blue/[0.08] p-5 ring-1 ring-white/[0.03] md:p-6">
        <span
          aria-hidden
          className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-[radial-gradient(closest-side,rgba(31,58,147,0.32),transparent)] blur-2xl"
        />
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-white/30 to-transparent"
        />
        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-3">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue/15 text-blue-100 ring-1 ring-blue/30">
              <Inbox aria-hidden className="h-6 w-6" />
            </span>
            <div className="min-w-0">
              <h1 className="text-2xl font-black tracking-tight text-white md:text-3xl">
                {copy.title}
              </h1>
              <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-white/55">
                {copy.body}
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-red/10 px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-[0.1em] text-red-200 ring-1 ring-red/25">
            <span aria-hidden className="h-1.5 w-1.5 animate-pulse rounded-full bg-red" />
            {counts.new} {copy.newLabel}
          </span>
        </div>
        <div className="relative mt-5 grid gap-2 sm:grid-cols-3">
          <Stat icon={Mail} label={copy.totalLabel} value={String(counts.all)} />
          <Stat icon={Inbox} label={copy.newLabel} value={String(counts.new)} />
          <Stat
            icon={CalendarDays}
            label={copy.lastReceivedLabel}
            value={lastReceived}
            small
          />
        </div>
      </section>

      {!emailReady && (
        <div className="rounded-[22px] border border-amber-400/25 bg-amber-400/[0.06] p-3.5 ring-1 ring-amber-400/10">
          <div className="flex items-start gap-2.5">
            <TriangleAlert
              aria-hidden
              className="mt-0.5 h-4 w-4 shrink-0 text-amber-200/80"
            />
            <div className="min-w-0">
              <p className="text-[12px] font-extrabold text-amber-100">
                {copy.emailMissingTitle}
              </p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-amber-100/60">
                {copy.emailMissingBody}
              </p>
              <Link
                href="/super-admin/settings"
                className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-extrabold text-amber-200/80 transition-colors hover:text-amber-100"
              >
                {copy.emailSettingsLabel}
                <ArrowUpRight aria-hidden className="h-3 w-3" />
              </Link>
            </div>
          </div>
        </div>
      )}

      {!hasItems ? (
        <div className="rounded-[28px] border border-dashed border-white/10 bg-white/[0.02] px-6 py-12 text-center">
          <Inbox aria-hidden className="mx-auto h-8 w-8 text-white/15" />
          <p className="mx-auto mt-3 max-w-md text-sm font-semibold text-white/45">
            {copy.emptyLabel}
          </p>
        </div>
      ) : (
        <>
          <section className="rounded-[24px] border border-white/[0.08] bg-white/[0.02] p-3 ring-1 ring-white/[0.03]">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
              <label className="relative flex min-h-[44px] flex-1 items-center gap-2 rounded-full bg-black/30 px-3 ring-1 ring-white/10 transition-all focus-within:ring-2 focus-within:ring-red">
                <Search aria-hidden className="h-4 w-4 shrink-0 text-white/30" />
                <input
                  suppressHydrationWarning
                  value={query}
                  onChange={(event) => changeQuery(event.target.value)}
                  placeholder={copy.searchPlaceholder}
                  aria-label={copy.searchLabel}
                  className="min-w-0 flex-1 bg-transparent text-[13px] font-bold text-white outline-none placeholder:font-normal placeholder:text-white/25"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => changeQuery('')}
                    aria-label={copy.clearSearchLabel}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-white/35 transition-colors hover:bg-white/[0.06] hover:text-white"
                  >
                    <X aria-hidden className="h-3.5 w-3.5" />
                  </button>
                )}
              </label>
              <div className="flex flex-wrap gap-1.5">
                {filters.map((entry) => {
                  const active = filter === entry.id
                  return (
                    <button
                      key={entry.id}
                      type="button"
                      onClick={() => changeFilter(entry.id)}
                      aria-pressed={active}
                      suppressHydrationWarning
                      className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-3 text-[10px] font-extrabold transition-all ${
                        active
                          ? 'bg-red text-white shadow-[0_4px_16px_rgba(220,38,38,0.35)]'
                          : 'bg-white/[0.04] text-white/50 ring-1 ring-white/10 hover:bg-white/[0.08] hover:text-white'
                      }`}
                    >
                      {entry.label}
                      <span className="tabular-nums opacity-65">{entry.count}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          </section>

          {visible.length === 0 ? (
            <div className="rounded-[26px] border border-dashed border-white/10 bg-white/[0.02] px-6 py-10 text-center">
              <Search aria-hidden className="mx-auto h-6 w-6 text-white/20" />
              <p className="mt-3 text-sm font-semibold text-white/45">{copy.emptyFilterLabel}</p>
              <button
                type="button"
                onClick={clearFilters}
                suppressHydrationWarning
                className="mt-3 inline-flex min-h-[34px] items-center rounded-full bg-white/[0.05] px-3 text-[10px] font-extrabold text-white/60 ring-1 ring-white/10 transition-all hover:bg-white/[0.09] hover:text-white"
              >
                {copy.clearFiltersLabel}
              </button>
            </div>
          ) : (
            <>
              <div className="space-y-2">
                {visible.map((item) => (
                  <EnquiryCard
                    key={item.id}
                    item={item}
                    copy={copy}
                    busy={busyId === item.id}
                    onOpen={() => setOpenId(item.id)}
                    onStatus={(status) => void updateStatus(item.id, status)}
                  />
                ))}
              </div>
              {totalPages > 1 && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-[20px] border border-white/[0.08] bg-white/[0.02] px-3 py-2.5">
                  <p className="text-[10px] font-semibold text-white/35">
                    {copy.showingLabel} {start + 1}-{end} {copy.ofLabel} {filtered.length}
                  </p>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPage(Math.max(1, currentPage - 1))}
                      disabled={currentPage === 1}
                      aria-label={copy.previousLabel}
                      suppressHydrationWarning
                      className="flex h-8 w-8 items-center justify-center rounded-full text-white/50 ring-1 ring-white/10 transition-all hover:bg-white/[0.06] hover:text-white disabled:cursor-not-allowed disabled:opacity-30"
                    >
                      <ChevronLeft aria-hidden className="h-4 w-4" />
                    </button>
                    <span className="text-[10px] font-extrabold tabular-nums text-white/40">
                      {copy.pageLabel} {currentPage} {copy.ofLabel} {totalPages}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPage(Math.min(totalPages, currentPage + 1))}
                      disabled={currentPage === totalPages}
                      aria-label={copy.nextLabel}
                      suppressHydrationWarning
                      className="flex h-8 w-8 items-center justify-center rounded-full text-white/50 ring-1 ring-white/10 transition-all hover:bg-white/[0.06] hover:text-white disabled:cursor-not-allowed disabled:opacity-30"
                    >
                      <ChevronRight aria-hidden className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </>
      )}

      {openItem && (
        <div
          className="fixed inset-0 z-[80]"
          role="dialog"
          aria-modal="true"
          aria-label={`${copy.detailLabel}: ${openItem.name}`}
        >
          <button
            type="button"
            aria-label={copy.closeLabel}
            onClick={() => setOpenId(null)}
            suppressHydrationWarning
            className="absolute inset-0 cursor-zoom-out bg-black/70 backdrop-blur-sm"
          />
          <aside className="absolute right-0 top-0 flex h-dvh w-full max-w-lg flex-col overflow-y-auto border-l border-white/10 bg-[#070f2a] p-5 shadow-[-24px_0_80px_rgba(0,0,0,0.6)]">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/[0.04] px-2.5 py-1 text-[8px] font-extrabold uppercase tracking-[0.12em] text-white/40 ring-1 ring-white/10">
                    <CalendarDays aria-hidden className="h-3 w-3" />
                    {openItem.receivedLabel}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[8px] font-extrabold uppercase tracking-[0.1em] ring-1 ${
                      statusMeta(openItem.status, copy).pill
                    }`}
                  >
                    <span
                      aria-hidden
                      className={`h-1.5 w-1.5 rounded-full ${
                        statusMeta(openItem.status, copy).dot
                      }`}
                    />
                    {statusMeta(openItem.status, copy).label}
                  </span>
                </div>
                <h2 className="mt-3 text-2xl font-black tracking-tight text-white">
                  {openItem.name}
                </h2>
              </div>
              <button
                ref={closeRef}
                type="button"
                onClick={() => setOpenId(null)}
                aria-label={copy.closeLabel}
                suppressHydrationWarning
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/[0.06] text-white/60 ring-1 ring-white/10 transition-all hover:bg-red hover:text-white hover:ring-red active:scale-95"
              >
                <X aria-hidden className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 space-y-3">
              <div className="grid gap-2 sm:grid-cols-2">
                <a
                  href={`mailto:${openItem.email}`}
                  aria-label={copy.contactEmailLabel}
                  className="flex min-w-0 items-center gap-2 rounded-2xl bg-white/[0.03] px-3 py-2.5 ring-1 ring-white/10 transition-all hover:bg-white/[0.06] hover:ring-white/20"
                >
                  <Mail aria-hidden className="h-4 w-4 shrink-0 text-blue-200/70" />
                  <span className="min-w-0">
                    <span className="block text-[8px] font-extrabold uppercase tracking-[0.12em] text-white/30">
                      {copy.emailLabel}
                    </span>
                    <span className="block truncate text-[11px] font-bold text-white/70">
                      {openItem.email}
                    </span>
                  </span>
                </a>
                <a
                  href={`tel:${openItem.phone}`}
                  aria-label={copy.contactPhoneLabel}
                  className="flex min-w-0 items-center gap-2 rounded-2xl bg-white/[0.03] px-3 py-2.5 ring-1 ring-white/10 transition-all hover:bg-white/[0.06] hover:ring-white/20"
                >
                  <Phone aria-hidden className="h-4 w-4 shrink-0 text-emerald-200/70" />
                  <span className="min-w-0">
                    <span className="block text-[8px] font-extrabold uppercase tracking-[0.12em] text-white/30">
                      {copy.phoneLabel}
                    </span>
                    <span className="block truncate text-[11px] font-bold text-white/70">
                      {openItem.phone}
                    </span>
                  </span>
                </a>
              </div>

              <div className="rounded-[22px] bg-white/[0.03] p-4 ring-1 ring-white/10">
                <p className="text-[9px] font-extrabold uppercase tracking-[0.12em] text-white/30">
                  {copy.questionLabel}
                </p>
                <p className="mt-2 whitespace-pre-wrap text-[13px] leading-relaxed text-white/70">
                  {openItem.question}
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <a
                  href={`mailto:${openItem.email}`}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-blue/15 px-3 text-[11px] font-extrabold text-blue-100 ring-1 ring-blue/30 transition-all hover:bg-blue/20 active:scale-[0.98]"
                >
                  <Mail aria-hidden className="h-3.5 w-3.5" />
                  {copy.contactEmailLabel}
                </a>
                <a
                  href={`tel:${openItem.phone}`}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-emerald-400/10 px-3 text-[11px] font-extrabold text-emerald-100 ring-1 ring-emerald-400/25 transition-all hover:bg-emerald-400/15 active:scale-[0.98]"
                >
                  <Phone aria-hidden className="h-3.5 w-3.5" />
                  {copy.contactPhoneLabel}
                </a>
                <button
                  type="button"
                  onClick={() =>
                    void updateStatus(
                      openItem.id,
                      openItem.status === 'read' ? 'new' : 'read',
                    )
                  }
                  disabled={busyId === openItem.id}
                  suppressHydrationWarning
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-emerald-400/10 px-3 text-[11px] font-extrabold text-emerald-100 ring-1 ring-emerald-400/25 transition-all hover:bg-emerald-400/15 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {openItem.status === 'read' ? (
                    <Mail aria-hidden className="h-3.5 w-3.5" />
                  ) : (
                    <Check aria-hidden className="h-3.5 w-3.5" />
                  )}
                  {openItem.status === 'read' ? copy.markUnreadLabel : copy.markReadLabel}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void updateStatus(
                      openItem.id,
                      openItem.status === 'archived' ? 'new' : 'archived',
                    )
                  }
                  disabled={busyId === openItem.id}
                  suppressHydrationWarning
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-white/[0.04] px-3 text-[11px] font-extrabold text-white/55 ring-1 ring-white/10 transition-all hover:bg-white/[0.08] hover:text-white active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {openItem.status === 'archived' ? (
                    <RotateCcw aria-hidden className="h-3.5 w-3.5" />
                  ) : (
                    <Archive aria-hidden className="h-3.5 w-3.5" />
                  )}
                  {openItem.status === 'archived' ? copy.restoreLabel : copy.archiveLabel}
                </button>
                {busyId === openItem.id && (
                  <Loader2 aria-hidden className="mt-2 h-4 w-4 animate-spin text-white/40" />
                )}
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  )
}
