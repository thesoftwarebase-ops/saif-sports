'use client'

import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ArrowLeft,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Filter,
  HandCoins,
  Loader2,
  Mail,
  Pencil,
  Phone,
  ReceiptText,
  Search,
  Trash2,
  UserPlus,
  Wallet,
  X,
} from 'lucide-react'
import { authedFetch } from '@/components/lib/authed-fetch'
import { toast } from '@/components/ui/toaster'
import {
  bookingDuePaise,
  bookingSource,
  filterPlayerBookings,
  filterPlayerPayments,
  paginate,
} from '@/lib/player-ledger'

export interface PlayerDetailData {
  phone: string
  player: {
    id: string
    username: string
    phone: string
    email: string
    tagline: string
    avatarId: string | null
    avatarBg: string | null
    createdAt: string | null
  } | null
  displayName: string
  latestBookingDate: string | null
  bookings: Array<{
    id: string
    date: string
    slotStart: string
    slotEnd: string
    sportSlug: string
    courtId: string
    status: string
    amountPaise: number
    paidPaise: number
    orderId?: string | null
    cancelReason?: string
  }>
  payments: Array<{
    id: string
    bookingId: string
    amountPaise: number
    status: string
    method: string
    createdAt: string
    orderId?: string
    chargeId?: string
    razorpayPaymentId?: string
  }>
  charges: Array<{
    id: string
    bookingId?: string
    orderId?: string
    label: string
    amountPaise: number
    status: string
    paymentMode: string
    createdAt?: string
  }>
  manualCount: number
  stats: {
    bookings: number
    manualSlots: number
    totalPaise: number
    paidPaise: number
    duePaise: number
  }
}

export interface AvatarOption {
  id: string
  path: string
  alt: string
}

export interface AvatarBgOption {
  id: string
  label: string
  swatch: string
}

export interface PlayerDetailCopy {
  backLabel: string
  accountHeading: string
  bookingsHeading: string
  paymentsHeading: string
  chargesHeading: string
  editLabel: string
  saveLabel: string
  savingLabel: string
  cancelLabel: string
  deleteLabel: string
  confirmDeleteTitle: string
  confirmDeleteBody: string
  confirmDeleteLabel: string
  createAccountLabel: string
  manualHeading: string
  manualBody: string
  emptyBookings: string
  emptyPayments: string
  emptyCharges: string
  updatedTitle: string
  deletedTitle: string
  failedLabel: string
  duplicateLabel: string
  invalidLabel: string
  registeredBadge: string
  manualBadge: string
  totalBookingsLabel: string
  totalValueLabel: string
  paidLabel: string
  dueLabel: string
  manualSlotsLabel: string
  accountIdLabel: string
  avatarHeading: string
  avatarHint: string
  avatarClearLabel: string
  backdropHeading: string
  bookingFilterLabel: string
  paymentFilterLabel: string
  searchBookingsPlaceholder: string
  searchPaymentsPlaceholder: string
  allStatusLabel: string
  allSportsLabel: string
  allSourcesLabel: string
  dueStatusLabel: string
  statusPendingLabel: string
  statusPaidLabel: string
  statusCancelledLabel: string
  statusRefundedLabel: string
  statusCapturedLabel: string
  statusCreatedLabel: string
  statusFailedLabel: string
  onlineSourceLabel: string
  manualSourceLabel: string
  fromLabel: string
  toLabel: string
  clearFiltersLabel: string
  searchLabel: string
  matchesLabel: string
  noBookingMatchLabel: string
  noPaymentMatchLabel: string
  showingLabel: string
  ofLabel: string
  pageLabel: string
  prevLabel: string
  nextLabel: string
  bookingRefLabel: string
  orderRefLabel: string
  sourceLabel: string
  methodLabel: string
  bookingsCountLabel: string
  paymentsCountLabel: string
  nameLabel: string
  namePlaceholder: string
  phoneLabel: string
  phonePlaceholder: string
  emailLabel: string
  emailPlaceholder: string
  taglineLabel: string
  taglinePlaceholder: string
  passwordLabel: string
  passwordHint: string
  noEmailLabel: string
  joinedLabel: string
  lastBookingLabel: string
}

interface BookingFilters {
  status: string
  source: string
  sport: string
  query: string
  from: string
  to: string
}

interface PaymentFilters {
  status: string
  query: string
}

const EMPTY_BOOKING_FILTERS: BookingFilters = {
  status: 'all',
  source: 'all',
  sport: 'all',
  query: '',
  from: '',
  to: '',
}

const EMPTY_PAYMENT_FILTERS: PaymentFilters = { status: 'all', query: '' }

const BOOKINGS_PER_PAGE = 8
const PAYMENTS_PER_PAGE = 6

const money = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
})
const dayFmt = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
})
const dateTimeFmt = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'UTC',
})
const monthFmt = new Intl.DateTimeFormat('en-GB', { month: 'short', timeZone: 'UTC' })
const dayNumberFmt = new Intl.DateTimeFormat('en-GB', { day: '2-digit', timeZone: 'UTC' })
const inr = (paise: number) => money.format((paise ?? 0) / 100)

function asDate(value: string | null) {
  if (!value) return null
  const date = new Date(value.length === 10 ? `${value}T00:00:00.000Z` : value)
  return Number.isFinite(date.getTime()) ? date : null
}

function day(value: string | null) {
  const date = asDate(value)
  return date ? dayFmt.format(date) : ''
}

function stamp(value: string | null) {
  const date = asDate(value)
  return date ? dateTimeFmt.format(date) : ''
}

function shortRef(value: string | null | undefined) {
  if (!value) return ''
  return value.length > 12 ? value.slice(-10).toUpperCase() : value.toUpperCase()
}

function pageItems(current: number, pages: number): Array<number | '…'> {
  if (pages <= 7) return Array.from({ length: pages }, (_, index) => index + 1)
  const keep = new Set([1, pages, current - 1, current, current + 1])
  const ordered = [...keep].filter((number) => number >= 1 && number <= pages).sort((a, b) => a - b)
  const out: Array<number | '…'> = []
  ordered.forEach((number, index) => {
    const previous = ordered[index - 1] ?? number
    if (index > 0 && number - previous > 1) out.push('…')
    out.push(number)
  })
  return out
}

function statusTone(status: string) {
  if (status === 'paid' || status === 'captured') {
    return 'bg-emerald-400/10 text-emerald-200 ring-emerald-400/25'
  }
  if (status === 'pending' || status === 'created') {
    return 'bg-amber-400/10 text-amber-200 ring-amber-400/25'
  }
  if (status === 'cancelled' || status === 'failed') return 'bg-red/10 text-red-200 ring-red/30'
  if (status === 'refund-done') return 'bg-white/[0.06] text-white/60 ring-white/10'
  return 'bg-white/[0.04] text-white/45 ring-white/10'
}

const field =
  'min-h-[48px] w-full rounded-xl bg-black/30 px-3.5 text-[14px] font-bold text-white ring-1 ring-white/10 transition-all placeholder:font-normal placeholder:text-white/25 focus:bg-black/40 focus:outline-none focus:ring-2 focus:ring-red aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-red'
const label = 'mb-1.5 block text-[11px] font-extrabold uppercase tracking-[0.12em] text-white/50'
const select =
  'min-h-[44px] w-full appearance-none rounded-xl bg-black/30 px-3 pr-9 text-[12px] font-extrabold text-white/70 ring-1 ring-white/10 outline-none transition-colors focus:ring-2 focus:ring-red'
const filterChip =
  'inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-3 text-[10px] font-extrabold uppercase tracking-[0.05em] ring-1 transition-all'

function isFiltered(filters: BookingFilters) {
  return (
    filters.status !== 'all' ||
    filters.source !== 'all' ||
    filters.sport !== 'all' ||
    filters.query.trim() !== '' ||
    filters.from !== '' ||
    filters.to !== ''
  )
}

function Pager({
  start,
  end,
  total,
  page,
  pages,
  perPageLabel,
  copy,
  onPage,
}: {
  start: number
  end: number
  total: number
  page: number
  pages: number
  perPageLabel: string
  copy: PlayerDetailCopy
  onPage: (page: number) => void
}) {
  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] pt-3">
      <p className="text-[10px] font-extrabold uppercase tracking-[0.1em] text-white/30">
        {copy.showingLabel} {start}–{end} {copy.ofLabel} {total} {perPageLabel}
      </p>
      {pages > 1 && (
        <nav aria-label={copy.pageLabel} className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onPage(page - 1)}
            disabled={page <= 1}
            className="flex min-h-[38px] items-center gap-1 rounded-xl px-2.5 text-[11px] font-extrabold text-white/60 ring-1 ring-white/10 transition-colors hover:bg-white/[0.06] hover:text-white disabled:cursor-not-allowed disabled:text-white/20 disabled:hover:bg-transparent"
          >
            <ChevronLeft aria-hidden className="h-3.5 w-3.5" />
            {copy.prevLabel}
          </button>
          {pageItems(page, pages).map((item, index) =>
            item === '…' ? (
              <span key={`gap-${index}`} className="px-0.5 text-[11px] text-white/25">
                …
              </span>
            ) : (
              <button
                key={item}
                type="button"
                onClick={() => onPage(item)}
                aria-current={item === page ? 'page' : undefined}
                className={`flex h-[38px] min-w-[38px] items-center justify-center rounded-xl px-2 text-[11px] font-extrabold tabular-nums ring-1 transition-all ${
                  item === page
                    ? 'bg-red text-white ring-red/40'
                    : 'text-white/55 ring-white/10 hover:bg-white/[0.06] hover:text-white'
                }`}
              >
                {item}
              </button>
            ),
          )}
          <button
            type="button"
            onClick={() => onPage(page + 1)}
            disabled={page >= pages}
            className="flex min-h-[38px] items-center gap-1 rounded-xl px-2.5 text-[11px] font-extrabold text-white/60 ring-1 ring-white/10 transition-colors hover:bg-white/[0.06] hover:text-white disabled:cursor-not-allowed disabled:text-white/20 disabled:hover:bg-transparent"
          >
            {copy.nextLabel}
            <ChevronRight aria-hidden className="h-3.5 w-3.5" />
          </button>
        </nav>
      )}
    </div>
  )
}

export function PlayerDetail({
  detail,
  avatarPath,
  avatars,
  avatarBgOptions,
  copy,
  canManage,
}: {
  detail: PlayerDetailData
  avatarPath: string | null
  avatars: AvatarOption[]
  avatarBgOptions: AvatarBgOption[]
  copy: PlayerDetailCopy
  canManage: boolean
}) {
  const router = useRouter()
  const player = detail.player
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(player?.username ?? '')
  const [phone, setPhone] = useState(player?.phone ?? detail.phone)
  const [email, setEmail] = useState(player?.email ?? '')
  const [tagline, setTagline] = useState(player?.tagline ?? '')
  const [password, setPassword] = useState('')
  const [avatarId, setAvatarId] = useState<string | null>(player?.avatarId ?? null)
  const [avatarBg, setAvatarBg] = useState<string | null>(player?.avatarBg ?? null)
  const [busy, setBusy] = useState<'save' | 'delete' | null>(null)
  const [error, setError] = useState('')
  const [bad, setBad] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [bookingDraft, setBookingDraft] = useState<BookingFilters>({ ...EMPTY_BOOKING_FILTERS })
  const [bookingFilters, setBookingFilters] = useState<BookingFilters>({ ...EMPTY_BOOKING_FILTERS })
  const [bookingPage, setBookingPage] = useState(1)
  const [paymentDraft, setPaymentDraft] = useState<PaymentFilters>({ ...EMPTY_PAYMENT_FILTERS })
  const [paymentFilters, setPaymentFilters] = useState<PaymentFilters>({ ...EMPTY_PAYMENT_FILTERS })
  const [paymentPage, setPaymentPage] = useState(1)

  const nameText = detail.displayName || detail.phone
  const joined = day(player?.createdAt ?? null)
  const lastBooking = day(detail.latestBookingDate)
  const createHref = `/super-admin/players/new?name=${encodeURIComponent(detail.displayName)}&phone=${encodeURIComponent(detail.phone)}`
  const avatarBgSwatch = avatarBgOptions.find((option) => option.id === player?.avatarBg)?.swatch ?? null
  const editingBgSwatch = avatarBgOptions.find((option) => option.id === avatarBg)?.swatch ?? null

  const bookingStatuses = useMemo(
    () => Array.from(new Set(detail.bookings.map((booking) => booking.status))).sort(),
    [detail.bookings],
  )
  const sportOptions = useMemo(
    () => Array.from(new Set(detail.bookings.map((booking) => booking.sportSlug))).sort(),
    [detail.bookings],
  )
  // Counts on every control follow the OTHER active filters, so changing a
  // sport or date visibly refreshes the status/source numbers immediately.
  const bookingStatusBase = useMemo(
    () => filterPlayerBookings(detail.bookings, { ...bookingFilters, status: 'all' }),
    [detail.bookings, bookingFilters],
  )
  const bookingSourceBase = useMemo(
    () => filterPlayerBookings(detail.bookings, { ...bookingFilters, source: 'all' }),
    [detail.bookings, bookingFilters],
  )
  const bookingSportBase = useMemo(
    () => filterPlayerBookings(detail.bookings, { ...bookingFilters, sport: 'all' }),
    [detail.bookings, bookingFilters],
  )
  const bookingStatusCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const booking of bookingStatusBase) {
      counts.set(booking.status, (counts.get(booking.status) ?? 0) + 1)
    }
    return counts
  }, [bookingStatusBase])
  const bookingSportCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const booking of bookingSportBase) {
      counts.set(booking.sportSlug, (counts.get(booking.sportSlug) ?? 0) + 1)
    }
    return counts
  }, [bookingSportBase])
  const dueCount = useMemo(
    () =>
      bookingStatusBase.filter(
        (booking: PlayerDetailData['bookings'][number]) => bookingDuePaise(booking) > 0,
      ).length,
    [bookingStatusBase],
  )
  const manualCount = useMemo(
    () =>
      bookingSourceBase.filter(
        (booking: PlayerDetailData['bookings'][number]) => bookingSource(booking) === 'manual',
      ).length,
    [bookingSourceBase],
  )
  const onlineCount = bookingSourceBase.length - manualCount
  const filteredBookings = useMemo(
    () => filterPlayerBookings(detail.bookings, bookingFilters),
    [detail.bookings, bookingFilters],
  )
  const bookingView = useMemo(
    () => paginate(filteredBookings, bookingPage, BOOKINGS_PER_PAGE),
    [filteredBookings, bookingPage],
  )

  const paymentStatuses = useMemo(
    () => Array.from(new Set(detail.payments.map((payment) => payment.status))).sort(),
    [detail.payments],
  )
  const paymentStatusBase = useMemo(
    () => filterPlayerPayments(detail.payments, { ...paymentFilters, status: 'all' }),
    [detail.payments, paymentFilters],
  )
  const paymentStatusCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const payment of paymentStatusBase) {
      counts.set(payment.status, (counts.get(payment.status) ?? 0) + 1)
    }
    return counts
  }, [paymentStatusBase])
  const filteredPayments = useMemo(
    () => filterPlayerPayments(detail.payments, paymentFilters),
    [detail.payments, paymentFilters],
  )
  const paymentView = useMemo(
    () => paginate(filteredPayments, paymentPage, PAYMENTS_PER_PAGE),
    [filteredPayments, paymentPage],
  )

  // Dropdown/chip/date filters apply as soon as they change, so the list never
  // appears stuck. The Search button still commits the free-text query (and
  // anything else still pending) in one go.
  const setBookingFilter = (key: keyof BookingFilters, value: string) => {
    setBookingDraft((current) => ({ ...current, [key]: value }))
    if (key === 'query') return
    setBookingFilters((current) => ({ ...current, [key]: value }))
    setBookingPage(1)
  }
  const applyBookingFilters = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBookingFilters({ ...bookingDraft })
    setBookingPage(1)
  }
  const clearBookingFilters = () => {
    setBookingDraft({ ...EMPTY_BOOKING_FILTERS })
    setBookingFilters({ ...EMPTY_BOOKING_FILTERS })
    setBookingPage(1)
  }
  const setPaymentFilter = (key: keyof PaymentFilters, value: string) => {
    setPaymentDraft((current) => ({ ...current, [key]: value }))
    if (key === 'query') return
    setPaymentFilters((current) => ({ ...current, [key]: value }))
    setPaymentPage(1)
  }
  const applyPaymentFilters = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setPaymentFilters({ ...paymentDraft })
    setPaymentPage(1)
  }
  const clearPaymentFilters = () => {
    setPaymentDraft({ ...EMPTY_PAYMENT_FILTERS })
    setPaymentFilters({ ...EMPTY_PAYMENT_FILTERS })
    setPaymentPage(1)
  }

  const bookingStatusLabel = (status: string) => {
    if (status === 'pending') return copy.statusPendingLabel
    if (status === 'paid') return copy.statusPaidLabel
    if (status === 'cancelled') return copy.statusCancelledLabel
    if (status === 'refund-done') return copy.statusRefundedLabel
    return status.replace(/-/g, ' ')
  }
  const paymentStatusLabel = (status: string) => {
    if (status === 'captured') return copy.statusCapturedLabel
    if (status === 'created') return copy.statusCreatedLabel
    if (status === 'failed') return copy.statusFailedLabel
    return status
  }
  const sourceLabel = (source: string) => (source === 'manual' ? copy.manualSourceLabel : copy.onlineSourceLabel)

  const bookingFilterCount = [
    bookingFilters.status !== 'all',
    bookingFilters.source !== 'all',
    bookingFilters.sport !== 'all',
    bookingFilters.query.trim() !== '',
    bookingFilters.from !== '',
    bookingFilters.to !== '',
  ].filter(Boolean).length
  const paymentFilterCount = [
    paymentFilters.status !== 'all',
    paymentFilters.query.trim() !== '',
  ].filter(Boolean).length

  const startEdit = () => {
    if (!player) return
    setName(player.username)
    setPhone(player.phone)
    setEmail(player.email)
    setTagline(player.tagline)
    setPassword('')
    setAvatarId(player.avatarId)
    setAvatarBg(player.avatarBg)
    setBad(false)
    setError('')
    setEditing(true)
  }

  const cancelEdit = () => {
    setEditing(false)
    setPassword('')
    setAvatarId(player?.avatarId ?? null)
    setAvatarBg(player?.avatarBg ?? null)
    setBad(false)
    setError('')
  }

  const save = async (event: FormEvent) => {
    event.preventDefault()
    if (!player || busy) return
    setError('')
    const digits = phone.replace(/\D/g, '')
    const passwordOk = password.length === 0 || password.length >= 8
    if (!name.trim() || digits.length < 10 || digits.length > 15 || !passwordOk) {
      setBad(true)
      return
    }
    setBad(false)
    setBusy('save')
    try {
      const res = await authedFetch(`/api/super-admin/players/${encodeURIComponent(detail.phone)}`, {
        method: 'PATCH',
        session: true,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: name.trim(),
          phone: phone.trim(),
          email: email.trim(),
          tagline: tagline.trim(),
          avatarId,
          avatarBg,
          ...(password ? { password } : {}),
        }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok) {
        setError(
          data?.code === 'duplicate'
            ? copy.duplicateLabel
            : data?.code === 'invalid'
              ? copy.invalidLabel
              : copy.failedLabel,
        )
        return
      }
      toast.show({ title: copy.updatedTitle, body: '', tone: 'success' })
      setEditing(false)
      setPassword('')
      if (typeof data?.phone === 'string' && data.phone !== detail.phone) {
        router.push(`/super-admin/players/${encodeURIComponent(data.phone)}`)
      } else {
        router.refresh()
      }
    } catch {
      setError(copy.failedLabel)
    } finally {
      setBusy(null)
    }
  }

  const remove = async () => {
    if (!player || busy) return
    setBusy('delete')
    setError('')
    try {
      const res = await authedFetch(`/api/super-admin/players/${encodeURIComponent(detail.phone)}`, {
        method: 'DELETE',
        session: true,
      })
      if (!res.ok) {
        setError(copy.failedLabel)
        return
      }
      toast.show({ title: copy.deletedTitle, body: '', tone: 'success' })
      router.push('/super-admin/players')
    } catch {
      setError(copy.failedLabel)
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="space-y-5">
      <Link
        href="/super-admin/players"
        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-2 text-[12px] font-extrabold text-white/45 transition-colors hover:text-white"
      >
        <ArrowLeft aria-hidden className="h-4 w-4" />
        {copy.backLabel}
      </Link>

      <section className="relative overflow-hidden rounded-[28px] border border-white/[0.08] bg-gradient-to-br from-white/[0.05] via-white/[0.02] to-blue/[0.08] p-5 ring-1 ring-white/[0.03] md:p-7">
        <span
          aria-hidden
          className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-[radial-gradient(closest-side,rgba(31,58,147,0.28),transparent)] blur-2xl"
        />
        <span
          aria-hidden
          className="pointer-events-none absolute -bottom-24 -left-20 h-56 w-56 rounded-full bg-[radial-gradient(closest-side,rgba(220,38,38,0.12),transparent)] blur-2xl"
        />
        <div className="relative flex flex-wrap items-start gap-4">
          {avatarPath ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={avatarPath}
              alt=""
              aria-hidden
              width={72}
              height={72}
              style={avatarBgSwatch ? { backgroundColor: avatarBgSwatch } : undefined}
              className="h-[72px] w-[72px] shrink-0 rounded-full object-cover p-1 ring-1 ring-white/20"
            />
          ) : (
            <span
              className="flex h-[72px] w-[72px] shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue/35 to-red/25 text-2xl font-black text-white ring-1 ring-white/20"
              style={avatarBgSwatch ? { backgroundColor: avatarBgSwatch } : undefined}
            >
              {nameText.slice(0, 1).toUpperCase()}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`rounded-full px-2.5 py-0.5 text-[9px] font-extrabold uppercase tracking-[0.1em] ring-1 ${
                  player ? 'bg-blue/10 text-blue-200 ring-blue/20' : 'bg-amber-400/10 text-amber-200 ring-amber-400/25'
                }`}
              >
                {player ? copy.registeredBadge : copy.manualBadge}
              </span>
              {detail.manualCount > 0 && (
                <span className="rounded-full bg-amber-400/[0.07] px-2.5 py-0.5 text-[9px] font-extrabold uppercase tracking-[0.08em] text-amber-200/70 ring-1 ring-amber-400/15">
                  {detail.manualCount} {copy.manualSlotsLabel}
                </span>
              )}
            </div>
            <h1 className="mt-1.5 break-words text-2xl font-black tracking-tight text-white sm:text-3xl md:text-4xl">
              {nameText}
            </h1>
            {player?.tagline && <p className="mt-0.5 text-[13px] font-semibold text-white/40">{player.tagline}</p>}
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-[12px] font-semibold text-white/50">
              <a href={`tel:${detail.phone.replace(/[^\d+]/g, '')}`} className="inline-flex items-center gap-1.5 hover:text-white">
                <Phone aria-hidden className="h-3.5 w-3.5 text-white/25" />
                {detail.phone}
              </a>
              {player?.email ? (
                <a href={`mailto:${player.email}`} className="inline-flex items-center gap-1.5 hover:text-white">
                  <Mail aria-hidden className="h-3.5 w-3.5 text-white/25" />
                  {player.email}
                </a>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-white/30">
                  <Mail aria-hidden className="h-3.5 w-3.5" />
                  {copy.noEmailLabel}
                </span>
              )}
              {joined && (
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <CalendarDays aria-hidden className="h-3.5 w-3.5 text-white/25" />
                  {copy.joinedLabel} {joined}
                </span>
              )}
              {lastBooking && (
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <Clock aria-hidden className="h-3.5 w-3.5 text-white/25" />
                  {copy.lastBookingLabel} {lastBooking}
                </span>
              )}
            </div>
          </div>
          {canManage && (
            <div className="flex flex-wrap gap-2">
              {player ? (
                <>
                  <button
                    type="button"
                    onClick={startEdit}
                    className="flex min-h-[44px] items-center gap-1.5 rounded-xl bg-white/[0.05] px-4 text-[12px] font-extrabold text-white/70 ring-1 ring-white/10 transition-all hover:bg-white/[0.08] hover:text-white"
                  >
                    <Pencil aria-hidden className="h-3.5 w-3.5" />
                    {copy.editLabel}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="flex min-h-[44px] items-center gap-1.5 rounded-xl bg-red-500/10 px-4 text-[12px] font-extrabold text-red-200 ring-1 ring-red/30 transition-all hover:bg-red-500/15"
                  >
                    <Trash2 aria-hidden className="h-3.5 w-3.5" />
                    {copy.deleteLabel}
                  </button>
                </>
              ) : (
                <Link
                  href={createHref}
                  className="flex min-h-[44px] items-center gap-1.5 rounded-xl bg-red px-4 text-[12px] font-extrabold text-white shadow-[0_8px_24px_rgba(220,38,38,0.35)] transition-all hover:brightness-110"
                >
                  <UserPlus aria-hidden className="h-3.5 w-3.5" />
                  {copy.createAccountLabel}
                </Link>
              )}
            </div>
          )}
        </div>

        {confirmDelete && (
          <div role="alertdialog" className="relative mt-4 rounded-2xl bg-red/10 p-4 ring-1 ring-red/30">
            <p className="text-[13px] font-extrabold text-red-100">{copy.confirmDeleteTitle}</p>
            <p className="mt-0.5 text-[12px] font-semibold text-red-200/80">{copy.confirmDeleteBody}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={remove}
                disabled={busy !== null}
                className="flex min-h-[42px] items-center gap-1.5 rounded-xl bg-red px-4 text-[12px] font-extrabold text-white disabled:opacity-60"
              >
                {busy === 'delete' && <Loader2 aria-hidden className="h-3.5 w-3.5 animate-spin" />}
                {copy.confirmDeleteLabel}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                disabled={busy !== null}
                className="flex min-h-[42px] items-center gap-1.5 rounded-xl px-4 text-[12px] font-extrabold text-white/60 ring-1 ring-white/10"
              >
                <X aria-hidden className="h-3.5 w-3.5" />
                {copy.cancelLabel}
              </button>
            </div>
          </div>
        )}

        <div className="relative mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            { label: copy.totalBookingsLabel, value: String(detail.stats.bookings), icon: CalendarDays, tone: 'text-white' },
            { label: copy.totalValueLabel, value: inr(detail.stats.totalPaise), icon: ReceiptText, tone: 'text-blue-200' },
            { label: copy.paidLabel, value: inr(detail.stats.paidPaise), icon: Wallet, tone: 'text-emerald-200' },
            { label: copy.dueLabel, value: inr(detail.stats.duePaise), icon: HandCoins, tone: 'text-amber-200' },
          ].map(({ label: term, value, icon: Icon, tone }) => (
            <div key={term} className="rounded-2xl bg-black/20 px-3 py-3 ring-1 ring-white/[0.07]">
              <Icon aria-hidden className="h-4 w-4 text-white/25" />
              <p className="mt-2 text-[9px] font-extrabold uppercase tracking-[0.1em] text-white/35">{term}</p>
              <p className={`mt-0.5 text-lg font-black tabular-nums ${tone}`}>{value}</p>
            </div>
          ))}
        </div>
      </section>

      {!player && (
        <section className="rounded-[26px] border border-amber-400/20 bg-amber-400/[0.05] p-5 ring-1 ring-amber-400/10 md:p-6">
          <h2 className="text-lg font-extrabold tracking-tight text-amber-100">{copy.manualHeading}</h2>
          <p className="mt-1 text-[13px] leading-relaxed text-amber-100/60">{copy.manualBody}</p>
          {canManage && (
            <Link
              href={createHref}
              className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-amber-400/15 px-4 text-[12px] font-extrabold text-amber-100 ring-1 ring-amber-400/30 transition-all hover:bg-amber-400/20"
            >
              <UserPlus aria-hidden className="h-4 w-4" />
              {copy.createAccountLabel}
            </Link>
          )}
        </section>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
        <section className="rounded-[26px] border border-white/[0.08] bg-white/[0.02] p-5 ring-1 ring-white/[0.03] md:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-extrabold tracking-tight text-white">{copy.accountHeading}</h2>
            {canManage && player && !editing && (
              <button
                type="button"
                onClick={startEdit}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-full bg-white/[0.04] px-3 text-[10px] font-extrabold text-white/55 ring-1 ring-white/10 transition-colors hover:bg-white/[0.07] hover:text-white"
              >
                <Pencil aria-hidden className="h-3 w-3" />
                {copy.editLabel}
              </button>
            )}
          </div>
          {editing ? (
            <form onSubmit={save} noValidate className="mt-4 grid gap-3 sm:grid-cols-2">
              {avatars.length > 0 && (
                <fieldset className="sm:col-span-2">
                  <legend className={label}>{copy.avatarHeading}</legend>
                  <div role="radiogroup" aria-label={copy.avatarHeading} className="grid grid-cols-7 gap-2">
                    {avatars.map((avatar) => {
                      const active = avatarId === avatar.id
                      return (
                        <button
                          key={avatar.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          aria-label={avatar.alt}
                          onClick={() => setAvatarId(avatar.id)}
                          style={editingBgSwatch ? { backgroundColor: editingBgSwatch } : undefined}
                          className={`relative aspect-square overflow-hidden rounded-xl ring-2 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red ${
                            active ? 'ring-red' : 'ring-white/10 hover:ring-white/30'
                          }`}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={avatar.path} alt="" aria-hidden className="h-full w-full object-cover" />
                          {active && (
                            <span
                              aria-hidden
                              className="absolute bottom-1 right-1 flex h-5 w-5 items-center justify-center rounded-full bg-red text-white"
                            >
                              <Check className="h-3 w-3" strokeWidth={3} />
                            </span>
                          )}
                        </button>
                      )
                    })}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <p className="text-[10px] font-semibold leading-snug text-white/35">{copy.avatarHint}</p>
                    {avatarId && (
                      <button
                        type="button"
                        onClick={() => setAvatarId(null)}
                        className="inline-flex min-h-[30px] items-center gap-1 rounded-full bg-white/[0.04] px-2.5 text-[9px] font-extrabold text-white/45 ring-1 ring-white/10 hover:text-white"
                      >
                        <X aria-hidden className="h-2.5 w-2.5" />
                        {copy.avatarClearLabel}
                      </button>
                    )}
                  </div>
                </fieldset>
              )}
              <fieldset className="sm:col-span-2">
                <legend className={label}>{copy.backdropHeading}</legend>
                <div role="radiogroup" aria-label={copy.backdropHeading} className="flex flex-wrap gap-2">
                  {avatarBgOptions.map((option) => {
                    const active = avatarBg === option.id
                    return (
                      <button
                        key={option.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        aria-label={option.label}
                        title={option.label}
                        onClick={() => setAvatarBg(option.id)}
                        style={{ backgroundColor: option.swatch }}
                        className={`h-10 w-10 rounded-full ring-2 ring-offset-2 ring-offset-[#0a1735] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red ${
                          active ? 'ring-white' : 'ring-white/15 hover:ring-white/35'
                        }`}
                      />
                    )
                  })}
                  <button
                    type="button"
                    onClick={() => setAvatarBg(null)}
                    aria-label={copy.avatarClearLabel}
                    title={copy.avatarClearLabel}
                    className={`flex h-10 w-10 items-center justify-center rounded-full bg-white/[0.03] text-white/35 ring-2 ring-offset-2 ring-offset-[#0a1735] transition-all hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red ${
                      avatarBg === null ? 'ring-white' : 'ring-white/15'
                    }`}
                  >
                    <X aria-hidden className="h-4 w-4" />
                  </button>
                </div>
              </fieldset>

              <label className="block">
                <span className={label}>{copy.nameLabel}</span>
                <input
                  value={name}
                  onChange={(event) => {
                    setName(event.target.value)
                    setBad(false)
                  }}
                  placeholder={copy.namePlaceholder}
                  aria-invalid={bad && !name.trim()}
                  className={field}
                />
              </label>
              <label className="block">
                <span className={label}>{copy.phoneLabel}</span>
                <input
                  type="tel"
                  inputMode="tel"
                  value={phone}
                  onChange={(event) => {
                    setPhone(event.target.value)
                    setBad(false)
                  }}
                  placeholder={copy.phonePlaceholder}
                  aria-invalid={bad && phone.replace(/\D/g, '').length < 10}
                  className={field}
                />
              </label>
              <label className="block">
                <span className={label}>{copy.emailLabel}</span>
                <input
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder={copy.emailPlaceholder}
                  className={field}
                />
              </label>
              <label className="block">
                <span className={label}>{copy.taglineLabel}</span>
                <input
                  value={tagline}
                  onChange={(event) => setTagline(event.target.value)}
                  placeholder={copy.taglinePlaceholder}
                  className={field}
                />
              </label>
              <label className="block sm:col-span-2">
                <span className={label}>{copy.passwordLabel}</span>
                <input
                  type="password"
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value)
                    setBad(false)
                  }}
                  placeholder={copy.passwordHint}
                  autoComplete="new-password"
                  aria-invalid={bad && password.length > 0 && password.length < 8}
                  className={field}
                />
              </label>
              {bad && (
                <p role="alert" className="rounded-xl bg-red/10 px-3.5 py-2.5 text-[12px] font-bold text-red-200 ring-1 ring-red/30 sm:col-span-2">
                  {copy.invalidLabel}
                </p>
              )}
              {error && (
                <p role="alert" className="rounded-xl bg-red/10 px-3.5 py-2.5 text-[12px] font-bold text-red-200 ring-1 ring-red/30 sm:col-span-2">
                  {error}
                </p>
              )}
              <div className="flex flex-wrap gap-2 sm:col-span-2">
                <button
                  type="submit"
                  disabled={busy !== null}
                  className="flex min-h-[44px] items-center gap-1.5 rounded-xl bg-red px-4 text-[12px] font-extrabold text-white disabled:opacity-60"
                >
                  {busy === 'save' && <Loader2 aria-hidden className="h-3.5 w-3.5 animate-spin" />}
                  {busy === 'save' ? copy.savingLabel : copy.saveLabel}
                </button>
                <button
                  type="button"
                  onClick={cancelEdit}
                  disabled={busy !== null}
                  className="flex min-h-[44px] items-center gap-1.5 rounded-xl px-4 text-[12px] font-extrabold text-white/60 ring-1 ring-white/10 disabled:opacity-60"
                >
                  <X aria-hidden className="h-3.5 w-3.5" />
                  {copy.cancelLabel}
                </button>
              </div>
            </form>
          ) : (
            <dl className="mt-4 grid gap-3 text-[13px]">
              {[
                [copy.nameLabel, nameText],
                [copy.phoneLabel, detail.phone],
                [copy.emailLabel, player?.email || copy.noEmailLabel],
                [copy.taglineLabel, player?.tagline || '—'],
                [copy.joinedLabel, joined || '—'],
                [copy.accountIdLabel, player?.id ? shortRef(player.id) : '—'],
              ].map(([term, value]) => (
                <div
                  key={term}
                  className="grid grid-cols-[110px_minmax(0,1fr)] items-baseline gap-2 border-b border-white/[0.05] pb-2 last:border-0 last:pb-0"
                >
                  <dt className="text-[10px] font-extrabold uppercase tracking-[0.1em] text-white/30">{term}</dt>
                  <dd className="truncate font-bold text-white/70">{value}</dd>
                </div>
              ))}
            </dl>
          )}
        </section>

        <section className="rounded-[26px] border border-white/[0.08] bg-white/[0.02] p-5 ring-1 ring-white/[0.03] md:p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-extrabold tracking-tight text-white">{copy.chargesHeading}</h2>
            <span className="rounded-full bg-white/[0.05] px-2.5 py-0.5 text-[10px] font-extrabold tabular-nums text-white/45 ring-1 ring-white/10">
              {detail.charges.length}
            </span>
          </div>
          {detail.charges.length === 0 ? (
            <p className="mt-4 text-[13px] font-semibold text-white/35">{copy.emptyCharges}</p>
          ) : (
            <ul className="mt-4 space-y-2">
              {detail.charges.map((charge) => (
                <li key={charge.id} className="flex items-start justify-between gap-3 rounded-2xl bg-black/20 px-3.5 py-3 ring-1 ring-white/[0.06]">
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-extrabold text-white/80">{charge.label}</p>
                    <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-white/30">
                      {charge.paymentMode} · {charge.status}
                    </p>
                  </div>
                  <span className="shrink-0 text-[13px] font-black tabular-nums text-white/70">{inr(charge.amountPaise)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="rounded-[26px] border border-white/[0.08] bg-white/[0.02] p-5 ring-1 ring-white/[0.03] md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-extrabold tracking-tight text-white">{copy.bookingsHeading}</h2>
            <span className="rounded-full bg-white/[0.05] px-2.5 py-0.5 text-[10px] font-extrabold tabular-nums text-white/45 ring-1 ring-white/10">
              {detail.bookings.length} {copy.bookingsCountLabel}
            </span>
          </div>
          <p className="text-[11px] font-bold tabular-nums text-white/35">
            {inr(detail.stats.totalPaise)} {copy.totalValueLabel.toLowerCase()} · {inr(detail.stats.paidPaise)}{' '}
            {copy.paidLabel.toLowerCase()}
          </p>
        </div>

        <form
          onSubmit={applyBookingFilters}
          className="mt-4 rounded-2xl bg-black/20 p-3 ring-1 ring-white/[0.06]"
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.1em] text-white/40">
              <Filter aria-hidden className="h-3.5 w-3.5" />
              {copy.bookingFilterLabel}
              {bookingFilterCount > 0 && (
                <span className="rounded-full bg-red/20 px-1.5 py-0.5 text-[9px] text-red-100 ring-1 ring-red/30">
                  {bookingFilterCount}
                </span>
              )}
              <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[9px] tabular-nums text-white/35 ring-1 ring-white/10">
                {filteredBookings.length} {copy.matchesLabel}
              </span>
            </span>
            <div className="relative min-w-[190px] flex-1">
              <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/25" />
              <input
                value={bookingDraft.query}
                onChange={(event) => setBookingFilter('query', event.target.value)}
                placeholder={copy.searchBookingsPlaceholder}
                aria-label={copy.searchBookingsPlaceholder}
                autoComplete="off"
                className="min-h-[40px] w-full rounded-xl bg-black/30 pl-9 pr-9 text-[12px] font-bold text-white ring-1 ring-white/10 outline-none placeholder:font-normal placeholder:text-white/25 focus:ring-2 focus:ring-red"
              />
              {bookingDraft.query && (
                <button
                  type="button"
                  onClick={() => setBookingFilter('query', '')}
                  aria-label={copy.clearFiltersLabel}
                  className="absolute right-1 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-white/30 hover:text-white"
                >
                  <X aria-hidden className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <button
              type="submit"
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-red px-4 text-[11px] font-extrabold text-white shadow-[0_8px_20px_rgba(220,38,38,0.3)] transition-all hover:brightness-110"
            >
              <Search aria-hidden className="h-3.5 w-3.5" />
              {copy.searchLabel}
            </button>
            {isFiltered(bookingDraft) && (
              <button
                type="button"
                onClick={clearBookingFilters}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-full bg-white/[0.04] px-3 text-[10px] font-extrabold text-white/50 ring-1 ring-white/10 transition-colors hover:bg-white/[0.07] hover:text-white"
              >
                <X aria-hidden className="h-3 w-3" />
                {copy.clearFiltersLabel}
              </button>
            )}
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label={copy.bookingFilterLabel}>
            {[
              { value: 'all', label: copy.allStatusLabel, count: bookingStatusBase.length },
              ...(dueCount > 0 ? [{ value: 'due', label: copy.dueStatusLabel, count: dueCount }] : []),
              ...bookingStatuses.map((status) => ({
                value: status,
                label: bookingStatusLabel(status),
                count: bookingStatusCounts.get(status) ?? 0,
              })),
            ].map((option) => {
              const active = bookingDraft.status === option.value
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setBookingFilter('status', option.value)}
                  className={`${filterChip} ${
                    active
                      ? 'bg-red text-white ring-red/40'
                      : 'bg-white/[0.03] text-white/45 ring-white/10 hover:bg-white/[0.06] hover:text-white/75'
                  }`}
                >
                  {option.label}
                  <span className={`tabular-nums ${active ? 'text-white/70' : 'text-white/25'}`}>{option.count}</span>
                </button>
              )
            })}
          </div>

          <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <label className="relative block">
              <span className="sr-only">{copy.sourceLabel}</span>
              <select
                value={bookingDraft.source}
                onChange={(event) => setBookingFilter('source', event.target.value)}
                className={select}
                aria-label={copy.sourceLabel}
              >
                <option value="all" className="bg-[#080f25]">
                  {copy.allSourcesLabel} ({bookingSourceBase.length})
                </option>
                <option value="online" className="bg-[#080f25]">
                  {copy.onlineSourceLabel} ({onlineCount})
                </option>
                <option value="manual" className="bg-[#080f25]">
                  {copy.manualSourceLabel} ({manualCount})
                </option>
              </select>
              <ChevronDown aria-hidden className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/25" />
            </label>
            <label className="relative block">
              <span className="sr-only">{copy.allSportsLabel}</span>
              <select
                value={bookingDraft.sport}
                onChange={(event) => setBookingFilter('sport', event.target.value)}
                className={select}
                aria-label={copy.allSportsLabel}
              >
                <option value="all" className="bg-[#080f25]">
                  {copy.allSportsLabel} ({bookingSportBase.length})
                </option>
                {sportOptions.map((sport) => (
                  <option key={sport} value={sport} className="bg-[#080f25]">
                    {sport.replace(/-/g, ' ')} ({bookingSportCounts.get(sport) ?? 0})
                  </option>
                ))}
              </select>
              <ChevronDown aria-hidden className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/25" />
            </label>
            <label className="flex min-h-[44px] items-center gap-2 rounded-xl bg-black/30 px-3 ring-1 ring-white/10">
              <span className="text-[9px] font-extrabold uppercase tracking-[0.08em] text-white/30">{copy.fromLabel}</span>
              <input
                type="date"
                value={bookingDraft.from}
                onChange={(event) => setBookingFilter('from', event.target.value)}
                className="min-w-0 flex-1 bg-transparent text-[11px] font-bold tabular-nums text-white/70 outline-none"
              />
            </label>
            <label className="flex min-h-[44px] items-center gap-2 rounded-xl bg-black/30 px-3 ring-1 ring-white/10">
              <span className="text-[9px] font-extrabold uppercase tracking-[0.08em] text-white/30">{copy.toLabel}</span>
              <input
                type="date"
                value={bookingDraft.to}
                onChange={(event) => setBookingFilter('to', event.target.value)}
                className="min-w-0 flex-1 bg-transparent text-[11px] font-bold tabular-nums text-white/70 outline-none"
              />
            </label>
          </div>
        </form>

        {detail.bookings.length === 0 ? (
          <p className="mt-4 text-[13px] font-semibold text-white/35">{copy.emptyBookings}</p>
        ) : filteredBookings.length === 0 ? (
          <div className="mt-4 rounded-2xl bg-black/20 px-4 py-8 text-center ring-1 ring-white/[0.06]">
            <p className="text-[13px] font-semibold text-white/45">{copy.noBookingMatchLabel}</p>
            <button
              type="button"
              onClick={clearBookingFilters}
              className="mt-3 inline-flex min-h-[36px] items-center gap-1 rounded-full bg-white/[0.05] px-3.5 text-[11px] font-extrabold text-white/60 ring-1 ring-white/10 hover:text-white"
            >
              <X aria-hidden className="h-3 w-3" />
              {copy.clearFiltersLabel}
            </button>
          </div>
        ) : (
          <>
            <ul className="mt-4 grid gap-2">
              {bookingView.items.map((booking: PlayerDetailData['bookings'][number]) => {
                const date = asDate(`${booking.date}T00:00:00.000Z`)
                const source = bookingSource(booking)
                const due = bookingDuePaise(booking)
                return (
                  <li
                    key={booking.id}
                    className="rounded-2xl bg-black/20 p-3 ring-1 ring-white/[0.06] transition-colors hover:bg-white/[0.04]"
                  >
                    <div className="flex items-start gap-3">
                      <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl bg-white/[0.04] ring-1 ring-white/10">
                        <span className="text-[8px] font-extrabold uppercase tracking-[0.08em] text-white/35">
                          {date ? monthFmt.format(date) : '—'}
                        </span>
                        <span className="text-base font-black tabular-nums leading-none text-white/75">
                          {date ? dayNumberFmt.format(date) : '—'}
                        </span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-[0.06em] ring-1 ${statusTone(
                              booking.status,
                            )}`}
                          >
                            {bookingStatusLabel(booking.status)}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-[0.06em] ring-1 ${
                              source === 'manual'
                                ? 'bg-blue/10 text-blue-200/80 ring-blue/20'
                                : 'bg-white/[0.04] text-white/45 ring-white/10'
                            }`}
                          >
                            {sourceLabel(source)}
                          </span>
                        </div>
                        <p className="mt-1 truncate text-[13px] font-extrabold capitalize text-white/80">
                          {booking.sportSlug.replace(/-/g, ' ')}
                          <span className="font-semibold text-white/30"> · {booking.courtId}</span>
                        </p>
                        <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] font-semibold tabular-nums text-white/35">
                          <span className="inline-flex items-center gap-1">
                            <Clock aria-hidden className="h-3 w-3" />
                            {booking.slotStart}–{booking.slotEnd}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <CalendarDays aria-hidden className="h-3 w-3" />
                            {day(booking.date)}
                          </span>
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] font-bold text-white/35">
                          <Link
                            href={`/super-admin/bookings/${encodeURIComponent(booking.id)}`}
                            className="inline-flex items-center gap-1 underline decoration-white/15 underline-offset-2 transition-colors hover:text-white"
                          >
                            {copy.bookingRefLabel} · {shortRef(booking.id)}
                          </Link>
                          {booking.orderId && (
                            <Link
                              href={`/super-admin/orders/${encodeURIComponent(booking.orderId)}`}
                              className="inline-flex items-center gap-1 underline decoration-white/15 underline-offset-2 transition-colors hover:text-white"
                            >
                              {copy.orderRefLabel} · {shortRef(booking.orderId)}
                            </Link>
                          )}
                          {booking.cancelReason && (
                            <span className="truncate text-red-200/60">{booking.cancelReason}</span>
                          )}
                        </div>
                      </div>
                      <div className="grid shrink-0 gap-1 text-right">
                        <p className="text-[9px] font-extrabold uppercase tracking-[0.06em] text-white/25">{copy.paidLabel}</p>
                        <p className="text-[12px] font-black tabular-nums text-emerald-200/75">{inr(booking.paidPaise)}</p>
                        <p className="text-[9px] font-extrabold uppercase tracking-[0.06em] text-white/25">{copy.dueLabel}</p>
                        <p className={`text-[12px] font-black tabular-nums ${due > 0 ? 'text-amber-200/80' : 'text-white/30'}`}>
                          {inr(due)}
                        </p>
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
            <Pager
              start={bookingView.start}
              end={bookingView.end}
              total={bookingView.total}
              page={bookingView.page}
              pages={bookingView.pages}
              perPageLabel={copy.bookingsCountLabel}
              copy={copy}
              onPage={setBookingPage}
            />
          </>
        )}
      </section>

      <section className="rounded-[26px] border border-white/[0.08] bg-white/[0.02] p-5 ring-1 ring-white/[0.03] md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-extrabold tracking-tight text-white">{copy.paymentsHeading}</h2>
            <span className="rounded-full bg-white/[0.05] px-2.5 py-0.5 text-[10px] font-extrabold tabular-nums text-white/45 ring-1 ring-white/10">
              {detail.payments.length} {copy.paymentsCountLabel}
            </span>
          </div>
          <p className="text-[11px] font-bold tabular-nums text-emerald-200/60">
            {inr(detail.payments.filter((payment) => payment.status === 'captured').reduce((sum, payment) => sum + payment.amountPaise, 0))}{' '}
            {copy.statusCapturedLabel.toLowerCase()}
          </p>
        </div>

        <form
          onSubmit={applyPaymentFilters}
          className="mt-4 rounded-2xl bg-black/20 p-3 ring-1 ring-white/[0.06]"
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.1em] text-white/40">
              <Filter aria-hidden className="h-3.5 w-3.5" />
              {copy.paymentFilterLabel}
              {paymentFilterCount > 0 && (
                <span className="rounded-full bg-red/20 px-1.5 py-0.5 text-[9px] text-red-100 ring-1 ring-red/30">
                  {paymentFilterCount}
                </span>
              )}
              <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[9px] tabular-nums text-white/35 ring-1 ring-white/10">
                {filteredPayments.length} {copy.matchesLabel}
              </span>
            </span>
            <div className="relative min-w-[190px] flex-1">
              <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-white/25" />
              <input
                value={paymentDraft.query}
                onChange={(event) => setPaymentFilter('query', event.target.value)}
                placeholder={copy.searchPaymentsPlaceholder}
                aria-label={copy.searchPaymentsPlaceholder}
                autoComplete="off"
                className="min-h-[40px] w-full rounded-xl bg-black/30 pl-9 pr-9 text-[12px] font-bold text-white ring-1 ring-white/10 outline-none placeholder:font-normal placeholder:text-white/25 focus:ring-2 focus:ring-red"
              />
              {paymentDraft.query && (
                <button
                  type="button"
                  onClick={() => setPaymentFilter('query', '')}
                  aria-label={copy.clearFiltersLabel}
                  className="absolute right-1 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-white/30 hover:text-white"
                >
                  <X aria-hidden className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <button
              type="submit"
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-emerald-500/20 px-4 text-[11px] font-extrabold text-emerald-100 ring-1 ring-emerald-400/30 transition-all hover:bg-emerald-500/25"
            >
              <Search aria-hidden className="h-3.5 w-3.5" />
              {copy.searchLabel}
            </button>
            {(paymentDraft.status !== 'all' || paymentDraft.query) && (
              <button
                type="button"
                onClick={clearPaymentFilters}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-full bg-white/[0.04] px-3 text-[10px] font-extrabold text-white/50 ring-1 ring-white/10 transition-colors hover:bg-white/[0.07] hover:text-white"
              >
                <X aria-hidden className="h-3 w-3" />
                {copy.clearFiltersLabel}
              </button>
            )}
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label={copy.paymentFilterLabel}>
            {[
              { value: 'all', label: copy.allStatusLabel, count: paymentStatusBase.length },
              ...paymentStatuses.map((status) => ({
                value: status,
                label: paymentStatusLabel(status),
                count: paymentStatusCounts.get(status) ?? 0,
              })),
            ].map((option) => {
              const active = paymentDraft.status === option.value
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setPaymentFilter('status', option.value)}
                  className={`${filterChip} ${
                    active
                      ? 'bg-emerald-400/15 text-emerald-100 ring-emerald-400/30'
                      : 'bg-white/[0.03] text-white/45 ring-white/10 hover:bg-white/[0.06] hover:text-white/75'
                  }`}
                >
                  {option.label}
                  <span className={`tabular-nums ${active ? 'text-emerald-100/70' : 'text-white/25'}`}>{option.count}</span>
                </button>
              )
            })}
          </div>
        </form>

        {detail.payments.length === 0 ? (
          <p className="mt-4 text-[13px] font-semibold text-white/35">{copy.emptyPayments}</p>
        ) : filteredPayments.length === 0 ? (
          <div className="mt-4 rounded-2xl bg-black/20 px-4 py-8 text-center ring-1 ring-white/[0.06]">
            <p className="text-[13px] font-semibold text-white/45">{copy.noPaymentMatchLabel}</p>
            <button
              type="button"
              onClick={clearPaymentFilters}
              className="mt-3 inline-flex min-h-[36px] items-center gap-1 rounded-full bg-white/[0.05] px-3.5 text-[11px] font-extrabold text-white/60 ring-1 ring-white/10 hover:text-white"
            >
              <X aria-hidden className="h-3 w-3" />
              {copy.clearFiltersLabel}
            </button>
          </div>
        ) : (
          <>
            <ul className="mt-4 grid gap-2 sm:grid-cols-2">
              {paymentView.items.map((payment: PlayerDetailData['payments'][number]) => (
                <li
                  key={payment.id}
                  className="rounded-2xl bg-black/20 p-3.5 ring-1 ring-white/[0.06] transition-colors hover:bg-white/[0.04]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[15px] font-black tabular-nums text-white/75">{inr(payment.amountPaise)}</p>
                      <p className="mt-0.5 truncate text-[10px] font-semibold text-white/30">
                        {stamp(payment.createdAt)}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-[0.06em] ring-1 ${statusTone(
                        payment.status,
                      )}`}
                    >
                      {paymentStatusLabel(payment.status)}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-white/[0.05] pt-2 text-[10px] font-bold text-white/30">
                    <span className="inline-flex items-center gap-1">
                      <Wallet aria-hidden className="h-3 w-3" />
                      {copy.methodLabel} · {payment.method}
                    </span>
                    <Link
                      href={`/super-admin/bookings/${encodeURIComponent(payment.bookingId)}`}
                      className="underline decoration-white/15 underline-offset-2 transition-colors hover:text-white"
                    >
                      {copy.bookingRefLabel} · {shortRef(payment.bookingId)}
                    </Link>
                    {payment.orderId && (
                      <Link
                        href={`/super-admin/orders/${encodeURIComponent(payment.orderId)}`}
                        className="underline decoration-white/15 underline-offset-2 transition-colors hover:text-white"
                      >
                        {copy.orderRefLabel} · {shortRef(payment.orderId)}
                      </Link>
                    )}
                    {payment.razorpayPaymentId && (
                      <span className="truncate text-white/20">{payment.razorpayPaymentId}</span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
            <Pager
              start={paymentView.start}
              end={paymentView.end}
              total={paymentView.total}
              page={paymentView.page}
              pages={paymentView.pages}
              perPageLabel={copy.paymentsCountLabel}
              copy={copy}
              onPage={setPaymentPage}
            />
          </>
        )}
      </section>
    </div>
  )
}
