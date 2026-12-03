'use client'

/*
 * Admin accounts (role=admin). Super-Admins create, search, read, edit and
 * remove day-to-day staff here. Super-Admins themselves live on
 * /super-admin/super-admins.
 */

import { useEffect, useMemo, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import {
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Loader2,
  Pencil,
  Phone,
  Search,
  Sparkles,
  Trash2,
  UserCog,
  UserPlus,
  X,
} from 'lucide-react'
import { authedFetch } from '@/components/lib/authed-fetch'
import { toast } from '@/components/ui/toaster'

export interface AdminRow {
  id: string
  username: string
  phone: string
  createdAt: string | null
  updatedAt?: string | null
  lastLoginAt?: string | null
}

export interface AdminsCopy {
  heading: string
  body: string
  directoryLabel: string
  liveLabel: string
  emptyLabel: string
  searchPlaceholder: string
  searchLabel: string
  clearSearchLabel: string
  noMatchLabel: string
  sortLabel: string
  sortNewestLabel: string
  sortOldestLabel: string
  sortNameLabel: string
  sortNameDescLabel: string
  totalLabel: string
  newThisMonthLabel: string
  lastAddedLabel: string
  countLabel: string
  showingLabel: string
  ofLabel: string
  pageLabel: string
  prevLabel: string
  nextLabel: string
  viewLabel: string
  detailsHeading: string
  accountIdLabel: string
  roleLabel: string
  adminRoleLabel: string
  updatedLabel: string
  lastLoginLabel: string
  neverSignedInLabel: string
  closeLabel: string
  nameLabel: string
  namePlaceholder: string
  phoneLabel: string
  phonePlaceholder: string
  passwordLabel: string
  passwordPlaceholder: string
  passwordHint: string
  passwordShowLabel: string
  passwordHideLabel: string
  createLabel: string
  createBody: string
  creatingLabel: string
  createdTitle: string
  createdBody: string
  failedLabel: string
  duplicateLabel: string
  invalidLabel: string
  editLabel: string
  editHeading: string
  editBody: string
  saveEditLabel: string
  savingEditLabel: string
  cancelLabel: string
  removeLabel: string
  confirmRemoveTitle: string
  confirmRemoveBody: string
  confirmRemoveLabel: string
  updatedTitle: string
  updatedBody: string
  removedTitle: string
  removedBody: string
  passwordKeepHint: string
  addedLabel: string
}

const PER_PAGE = 8

const field =
  'min-h-[50px] w-full rounded-xl bg-black/30 px-3.5 text-[14px] font-bold text-white ring-1 ring-white/10 transition-all placeholder:font-normal placeholder:text-white/25 focus:bg-black/40 focus:outline-none focus:ring-2 focus:ring-red aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-red'
const label = 'mb-1.5 block text-[11px] font-extrabold uppercase tracking-[0.12em] text-white/50'
const actionBtn =
  'flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl px-3 text-[11px] font-extrabold ring-1 transition-all active:scale-[0.98] disabled:opacity-50'

const dateFmt = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
})
const stampFmt = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'UTC',
})

function validPhone(value: string) {
  const digits = value.replace(/\D/g, '')
  return digits.length >= 10 && digits.length <= 15
}

function asDate(value: string | null | undefined) {
  if (!value) return null
  const date = new Date(value.length === 10 ? `${value}T00:00:00.000Z` : value)
  return Number.isFinite(date.getTime()) ? date : null
}

function addedLabel(value: string | null | undefined) {
  const date = asDate(value)
  return date ? dateFmt.format(date) : ''
}

function stampLabel(value: string | null | undefined) {
  const date = asDate(value)
  return date ? stampFmt.format(date) : ''
}

function initials(value: string) {
  return (value.trim().slice(0, 1) || 'A').toUpperCase()
}

function errorText(code: unknown, copy: AdminsCopy) {
  if (code === 'duplicate') return copy.duplicateLabel
  if (code === 'invalid' || code === 'self-protected') return copy.invalidLabel
  return copy.failedLabel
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

function Modal({
  titleId,
  onClose,
  children,
  wide = false,
}: {
  titleId: string
  onClose: () => void
  children: ReactNode
  wide?: boolean
}) {
  useEffect(() => {
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = previous
      window.removeEventListener('keydown', onKey)
    }
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#03081a]/85 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onMouseDown={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onMouseDown={(event) => event.stopPropagation()}
        className={`relative max-h-[92dvh] w-full overflow-y-auto rounded-t-[26px] border border-white/10 bg-[#081126] p-5 shadow-[0_25px_100px_rgba(0,0,0,0.6)] sm:rounded-[26px] sm:p-6 ${
          wide ? 'sm:max-w-xl' : 'sm:max-w-lg'
        }`}
      >
        {children}
      </div>
    </div>
  )
}

export function AdminsManager({ initial, copy }: { initial: AdminRow[]; copy: AdminsCopy }) {
  const [rows, setRows] = useState(initial)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [showCreatePassword, setShowCreatePassword] = useState(false)
  const [bad, setBad] = useState(false)
  const [createError, setCreateError] = useState('')

  const [viewId, setViewId] = useState<string | null>(null)
  const [editId, setEditId] = useState<string | null>(null)
  const [editName, setEditName] = useState('')
  const [editPhone, setEditPhone] = useState('')
  const [editPassword, setEditPassword] = useState('')
  const [showEditPassword, setShowEditPassword] = useState(false)
  const [editBad, setEditBad] = useState(false)
  const [editError, setEditError] = useState('')

  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [deleteError, setDeleteError] = useState('')
  const [busy, setBusy] = useState<'create' | 'update' | 'delete' | null>(null)

  const [term, setTerm] = useState('')
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState('newest')
  const [page, setPage] = useState(1)

  const viewRow = viewId ? (rows.find((row) => row.id === viewId) ?? null) : null
  const editRow = editId ? (rows.find((row) => row.id === editId) ?? null) : null
  const confirmRow = confirmId ? (rows.find((row) => row.id === confirmId) ?? null) : null

  const newThisMonth = useMemo(() => {
    const now = new Date()
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString()
    return rows.filter((row) => row.createdAt && row.createdAt >= monthStart).length
  }, [rows])

  const latestAdded = useMemo(
    () =>
      rows.reduce<string | null>((latest, row) => {
        if (!row.createdAt) return latest
        return !latest || row.createdAt > latest ? row.createdAt : latest
      }, null),
    [rows],
  )

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    const matched = needle
      ? rows.filter((row) => `${row.username} ${row.phone}`.toLowerCase().includes(needle))
      : rows
    return [...matched].sort((a, b) => {
      if (sort === 'oldest') return String(a.createdAt ?? '').localeCompare(String(b.createdAt ?? ''))
      if (sort === 'name') {
        return String(a.username ?? '').localeCompare(String(b.username ?? ''), 'en', { sensitivity: 'base' })
      }
      if (sort === 'nameDesc') {
        return String(b.username ?? '').localeCompare(String(a.username ?? ''), 'en', { sensitivity: 'base' })
      }
      return String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? ''))
    })
  }, [rows, query, sort])

  const pages = Math.max(1, Math.ceil(filtered.length / PER_PAGE))
  const safePage = Math.min(page, pages)
  const visible = filtered.slice((safePage - 1) * PER_PAGE, safePage * PER_PAGE)
  const rangeStart = filtered.length === 0 ? 0 : (safePage - 1) * PER_PAGE + 1
  const rangeEnd = Math.min(safePage * PER_PAGE, filtered.length)

  const resetCreate = () => {
    setName('')
    setPhone('')
    setPassword('')
    setShowCreatePassword(false)
    setBad(false)
    setCreateError('')
  }

  const create = async (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    setCreateError('')
    if (!name.trim() || name.trim().length > 100 || !validPhone(phone) || password.length < 8) {
      setBad(true)
      return
    }
    setBad(false)
    setBusy('create')
    try {
      const res = await authedFetch('/api/super-admin/admin-accounts', {
        method: 'POST',
        session: true,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: name.trim(), phone: phone.trim(), password }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.admin) {
        setCreateError(errorText(data?.code, copy))
        return
      }
      setRows((previous) => [data.admin as AdminRow, ...previous])
      resetCreate()
      setTerm('')
      setQuery('')
      setSort('newest')
      setPage(1)
      toast.show({ title: copy.createdTitle, body: copy.createdBody, tone: 'success' })
    } catch {
      setCreateError(copy.failedLabel)
    } finally {
      setBusy(null)
    }
  }

  const openView = (row: AdminRow) => {
    setEditId(null)
    setConfirmId(null)
    setDeleteError('')
    setViewId(row.id)
  }

  const startEdit = (row: AdminRow) => {
    setViewId(null)
    setConfirmId(null)
    setDeleteError('')
    setEditId(row.id)
    setEditName(row.username || '')
    setEditPhone(row.phone)
    setEditPassword('')
    setShowEditPassword(false)
    setEditBad(false)
    setEditError('')
  }

  const cancelEdit = () => {
    setEditId(null)
    setEditPassword('')
    setShowEditPassword(false)
    setEditBad(false)
    setEditError('')
  }

  const saveEdit = async (event: FormEvent, id: string) => {
    event.preventDefault()
    if (busy) return
    setEditError('')
    const passwordOk = editPassword.length === 0 || editPassword.length >= 8
    if (!editName.trim() || editName.trim().length > 100 || !validPhone(editPhone) || !passwordOk) {
      setEditBad(true)
      return
    }
    setEditBad(false)
    setBusy('update')
    try {
      const res = await authedFetch('/api/super-admin/admin-accounts', {
        method: 'PATCH',
        session: true,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id,
          username: editName.trim(),
          phone: editPhone.trim(),
          ...(editPassword ? { password: editPassword } : {}),
        }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.admin) {
        setEditError(errorText(data?.code, copy))
        return
      }
      setRows((previous) =>
        previous.map((row) => (row.id === id ? { ...row, ...(data.admin as AdminRow) } : row)),
      )
      cancelEdit()
      toast.show({ title: copy.updatedTitle, body: copy.updatedBody, tone: 'success' })
    } catch {
      setEditError(copy.failedLabel)
    } finally {
      setBusy(null)
    }
  }

  const askDelete = (row: AdminRow) => {
    setViewId(null)
    setEditId(null)
    setDeleteError('')
    setConfirmId(row.id)
  }

  const remove = async (id: string) => {
    if (busy) return
    setDeleteError('')
    setBusy('delete')
    try {
      const res = await authedFetch('/api/super-admin/admin-accounts', {
        method: 'DELETE',
        session: true,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || data?.ok !== true) {
        setDeleteError(errorText(data?.code, copy))
        return
      }
      setRows((previous) => previous.filter((row) => row.id !== id))
      setConfirmId(null)
      toast.show({ title: copy.removedTitle, body: copy.removedBody, tone: 'success' })
    } catch {
      setDeleteError(copy.failedLabel)
    } finally {
      setBusy(null)
    }
  }

  const submitSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const submitted = String(new FormData(event.currentTarget).get('q') ?? term).trim()
    setTerm(submitted)
    setQuery(submitted)
    setPage(1)
  }

  const clearSearch = () => {
    setTerm('')
    setQuery('')
    setPage(1)
  }

  const sortOptions = [
    { value: 'newest', label: copy.sortNewestLabel },
    { value: 'oldest', label: copy.sortOldestLabel },
    { value: 'name', label: copy.sortNameLabel },
    { value: 'nameDesc', label: copy.sortNameDescLabel },
  ]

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
              <UserCog aria-hidden className="h-6 w-6" />
              <span aria-hidden className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-[#0d162e]" />
            </span>
            <div className="min-w-0">
              <p className="text-[9px] font-extrabold uppercase tracking-[0.18em] text-blue-200/60">{copy.directoryLabel}</p>
              <h1 className="mt-0.5 text-2xl font-black tracking-tight text-white md:text-3xl">{copy.heading}</h1>
              <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-white/55">{copy.body}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => document.getElementById('create-admin')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-red px-3.5 text-[11px] font-extrabold text-white shadow-[0_8px_24px_rgba(220,38,38,0.35)] ring-1 ring-white/15 transition-all hover:brightness-110"
            >
              <UserPlus aria-hidden className="h-3.5 w-3.5" />
              {copy.createLabel}
            </button>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/[0.08] px-3 py-1.5 text-[9px] font-extrabold uppercase tracking-[0.12em] text-emerald-200/75 ring-1 ring-emerald-400/20">
              <span aria-hidden className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
              {copy.liveLabel}
            </span>
          </div>
        </div>

        <div className="relative mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {[
            { label: copy.totalLabel, value: String(rows.length), icon: UserCog, tone: 'text-white' },
            { label: copy.newThisMonthLabel, value: String(newThisMonth), icon: Sparkles, tone: 'text-emerald-200' },
            {
              label: copy.lastAddedLabel,
              value: addedLabel(latestAdded) || '—',
              icon: CalendarDays,
              tone: 'text-blue-200',
            },
          ].map(({ label: statLabel, value, icon: Icon, tone }, index) => (
            <div
              key={statLabel}
              className={`rounded-2xl bg-black/20 px-3 py-3 ring-1 ring-white/[0.07] ${
                index === 2 ? 'col-span-2 sm:col-span-1' : ''
              }`}
            >
              <Icon aria-hidden className="h-4 w-4 text-white/25" />
              <p className="mt-2 text-[9px] font-extrabold uppercase tracking-[0.1em] text-white/35">{statLabel}</p>
              <p className={`mt-0.5 text-lg font-black tabular-nums ${tone}`}>{value}</p>
            </div>
          ))}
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
            className="flex min-h-[50px] items-center justify-center gap-2 rounded-xl bg-red px-5 text-[12px] font-extrabold text-white shadow-[0_8px_24px_rgba(220,38,38,0.3)] transition-all hover:brightness-110 sm:min-w-[120px]"
          >
            <Search aria-hidden className="h-4 w-4" />
            {copy.searchLabel}
          </button>
          <label className="relative flex min-h-[50px] min-w-0 items-center gap-2 rounded-xl bg-black/30 pl-3.5 pr-2 text-[12px] font-extrabold text-white/60 ring-1 ring-white/10 sm:w-48">
            <ChevronDown aria-hidden className="absolute right-3.5 h-4 w-4 text-white/30" />
            <span className="sr-only">{copy.sortLabel}</span>
            <select
              value={sort}
              onChange={(event) => {
                setSort(event.target.value)
                setPage(1)
              }}
              className="min-w-0 flex-1 appearance-none bg-transparent py-3 pr-7 text-[12px] font-extrabold text-white outline-none"
              aria-label={copy.sortLabel}
            >
              {sortOptions.map((option) => (
                <option key={option.value} value={option.value} className="bg-[#080f25] text-white">
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </form>
      </section>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] lg:items-start">
        <section id="admin-list" className="rounded-[26px] border border-white/[0.08] bg-white/[0.02] p-4 ring-1 ring-white/[0.03] md:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-white/30">
              {copy.showingLabel} {rangeStart}–{rangeEnd} {copy.ofLabel} {filtered.length} {copy.countLabel}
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

          <ul className="grid gap-2.5 sm:grid-cols-2">
            {rows.length === 0 && (
              <li className="col-span-full rounded-2xl bg-black/20 px-4 py-10 text-center ring-1 ring-white/[0.06]">
                <UserCog aria-hidden className="mx-auto h-8 w-8 text-white/15" />
                <p className="mt-2 text-[13px] font-semibold text-white/45">{copy.emptyLabel}</p>
              </li>
            )}
            {rows.length > 0 && filtered.length === 0 && (
              <li className="col-span-full rounded-2xl bg-black/20 px-4 py-10 text-center ring-1 ring-white/[0.06]">
                <p className="text-[13px] font-semibold text-white/45">{copy.noMatchLabel}</p>
                <button
                  type="button"
                  onClick={clearSearch}
                  className="mt-3 inline-flex min-h-[36px] items-center gap-1 rounded-full bg-white/[0.05] px-3.5 text-[11px] font-extrabold text-white/60 ring-1 ring-white/10 hover:text-white"
                >
                  <X aria-hidden className="h-3 w-3" />
                  {copy.clearSearchLabel}
                </button>
              </li>
            )}
            {visible.map((row) => (
              <li
                key={row.id}
                className="group relative overflow-hidden rounded-2xl border-t-2 border-t-blue/35 bg-white/[0.02] p-3.5 ring-1 ring-white/10 transition-all hover:-translate-y-0.5 hover:bg-white/[0.04] hover:ring-white/15"
              >
                <span
                  aria-hidden
                  className="pointer-events-none absolute -right-10 -top-12 h-28 w-28 rounded-full bg-blue/10 opacity-0 blur-2xl transition-opacity group-hover:opacity-100"
                />
                <div className="relative flex items-start gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue/40 to-red/20 text-sm font-black text-white ring-1 ring-white/15">
                    {initials(row.username || row.phone)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="truncate text-[14px] font-extrabold text-white">{row.username || row.phone}</p>
                      <span className="shrink-0 rounded-full bg-blue/10 px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-[0.08em] text-blue-200/75 ring-1 ring-blue/20">
                        {copy.adminRoleLabel}
                      </span>
                    </div>
                    <div className="mt-1 grid gap-0.5 text-[11px] font-semibold text-white/40">
                      <a
                        href={`tel:${row.phone.replace(/[^\d+]/g, '')}`}
                        className="inline-flex min-w-0 items-center gap-1.5 tabular-nums transition-colors hover:text-white"
                      >
                        <Phone aria-hidden className="h-3 w-3 shrink-0 text-white/25" />
                        <span className="truncate">{row.phone}</span>
                      </a>
                      {row.createdAt && (
                        <span className="inline-flex items-center gap-1.5 tabular-nums">
                          <CalendarDays aria-hidden className="h-3 w-3 shrink-0 text-white/25" />
                          {copy.addedLabel} {addedLabel(row.createdAt)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="relative mt-3 flex flex-wrap items-center gap-1.5 border-t border-white/[0.06] pt-2.5">
                  <button
                    type="button"
                    onClick={() => openView(row)}
                    disabled={busy !== null}
                    className={`${actionBtn} text-white/65 ring-white/10 hover:bg-white/[0.05] hover:text-white`}
                  >
                    <Eye aria-hidden className="h-3.5 w-3.5" />
                    {copy.viewLabel}
                  </button>
                  <button
                    type="button"
                    onClick={() => startEdit(row)}
                    disabled={busy !== null}
                    className={`${actionBtn} text-white/65 ring-white/10 hover:bg-white/[0.05] hover:text-white`}
                  >
                    <Pencil aria-hidden className="h-3.5 w-3.5" />
                    {copy.editLabel}
                  </button>
                  <button
                    type="button"
                    onClick={() => askDelete(row)}
                    disabled={busy !== null}
                    className={`${actionBtn} ml-auto text-red-200/80 ring-red/30 hover:bg-red-500/10 hover:text-red-200`}
                  >
                    <Trash2 aria-hidden className="h-3.5 w-3.5" />
                    {copy.removeLabel}
                  </button>
                </div>
              </li>
            ))}
          </ul>

          {pages > 1 && (
            <nav aria-label={copy.pageLabel} className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] px-1 pt-4">
              <p className="text-[10px] font-extrabold uppercase tracking-[0.1em] text-white/30">
                {copy.pageLabel} {safePage} {copy.ofLabel} {pages}
              </p>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                  disabled={safePage <= 1}
                  className="flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 text-[12px] font-extrabold text-white/60 ring-1 ring-white/10 transition-all hover:bg-white/[0.06] hover:text-white disabled:cursor-not-allowed disabled:text-white/20 disabled:hover:bg-transparent"
                >
                  <ChevronLeft aria-hidden className="h-4 w-4" />
                  {copy.prevLabel}
                </button>
                {pageItems(safePage, pages).map((item, index) =>
                  item === '…' ? (
                    <span key={`gap-${index}`} className="px-1 text-white/25">
                      …
                    </span>
                  ) : (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setPage(item)}
                      aria-current={item === safePage ? 'page' : undefined}
                      className={`flex h-10 min-w-10 items-center justify-center rounded-xl px-2 text-[12px] font-extrabold tabular-nums ring-1 transition-all ${
                        item === safePage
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
                  onClick={() => setPage((current) => Math.min(pages, current + 1))}
                  disabled={safePage >= pages}
                  className="flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 text-[12px] font-extrabold text-white/60 ring-1 ring-white/10 transition-all hover:bg-white/[0.06] hover:text-white disabled:cursor-not-allowed disabled:text-white/20 disabled:hover:bg-transparent"
                >
                  {copy.nextLabel}
                  <ChevronRight aria-hidden className="h-4 w-4" />
                </button>
              </div>
            </nav>
          )}
        </section>

        <section
          id="create-admin"
          className="scroll-mt-6 rounded-[26px] border border-white/[0.08] bg-white/[0.02] p-5 ring-1 ring-white/[0.03] md:p-6 lg:sticky lg:top-6"
        >
          <div className="flex items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-blue/10 text-blue-100 ring-1 ring-blue/25">
              <UserPlus aria-hidden className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-lg font-extrabold tracking-tight text-white">{copy.createLabel}</h2>
              <p className="mt-0.5 text-[13px] leading-relaxed text-white/55">{copy.createBody}</p>
            </div>
          </div>

          <div className="mt-4 flex items-center gap-3 rounded-2xl bg-black/20 p-3 ring-1 ring-white/[0.06]">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue/40 to-red/20 text-sm font-black text-white ring-1 ring-white/15">
              {initials(name || 'Admin')}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-extrabold text-white/80">{name.trim() || copy.namePlaceholder}</p>
              <p className="truncate text-[10px] font-semibold tabular-nums text-white/30">
                {phone.trim() || copy.phonePlaceholder}
              </p>
            </div>
            <span className="shrink-0 rounded-full bg-blue/10 px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-[0.08em] text-blue-200/70 ring-1 ring-blue/20">
              {copy.adminRoleLabel}
            </span>
          </div>

          <form onSubmit={create} noValidate className="mt-4 grid gap-3">
            <div>
              <label htmlFor="admin-create-name" className={label}>
                {copy.nameLabel}
              </label>
              <input
                id="admin-create-name"
                value={name}
                onChange={(event) => {
                  setName(event.target.value)
                  setBad(false)
                }}
                placeholder={copy.namePlaceholder}
                autoComplete="off"
                aria-invalid={bad && !name.trim()}
                className={field}
              />
            </div>
            <div>
              <label htmlFor="admin-create-phone" className={label}>
                {copy.phoneLabel}
              </label>
              <input
                id="admin-create-phone"
                type="tel"
                inputMode="tel"
                value={phone}
                onChange={(event) => {
                  setPhone(event.target.value)
                  setBad(false)
                }}
                placeholder={copy.phonePlaceholder}
                autoComplete="tel"
                aria-invalid={bad && !validPhone(phone)}
                className={field}
              />
            </div>
            <div>
              <label htmlFor="admin-create-password" className={label}>
                {copy.passwordLabel}
              </label>
              <div className="relative">
                <input
                  id="admin-create-password"
                  type={showCreatePassword ? 'text' : 'password'}
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value)
                    setBad(false)
                  }}
                  placeholder={copy.passwordPlaceholder}
                  autoComplete="new-password"
                  aria-invalid={bad && password.length < 8}
                  className={`${field} pr-12`}
                />
                <button
                  type="button"
                  onClick={() => setShowCreatePassword((visible) => !visible)}
                  aria-label={showCreatePassword ? copy.passwordHideLabel : copy.passwordShowLabel}
                  aria-pressed={showCreatePassword}
                  className="absolute inset-y-0 right-1 flex w-10 items-center justify-center rounded-r-xl text-white/35 transition-colors hover:text-white"
                >
                  {showCreatePassword ? (
                    <EyeOff aria-hidden className="h-4 w-4" />
                  ) : (
                    <Eye aria-hidden className="h-4 w-4" />
                  )}
                </button>
              </div>
              <p className="mt-1.5 text-[10px] font-semibold leading-snug text-white/35">{copy.passwordHint}</p>
            </div>
            {bad && (
              <p role="alert" className="rounded-xl bg-red/10 px-3.5 py-2.5 text-[12px] font-bold text-red-200 ring-1 ring-red/30">
                {copy.invalidLabel}
              </p>
            )}
            {createError && (
              <p role="alert" className="rounded-xl bg-red/10 px-3.5 py-2.5 text-[12px] font-bold text-red-200 ring-1 ring-red/30">
                {createError}
              </p>
            )}
            <button
              type="submit"
              disabled={busy !== null}
              className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-red px-5 text-[13px] font-black text-white shadow-[0_8px_28px_rgba(220,38,38,0.4)] transition-all hover:brightness-110 active:scale-[0.99] disabled:opacity-60"
            >
              {busy === 'create' ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : <UserPlus aria-hidden className="h-4 w-4" />}
              {busy === 'create' ? copy.creatingLabel : copy.createLabel}
            </button>
          </form>
        </section>
      </div>

      {viewRow && (
        <Modal titleId="admin-view-title" onClose={() => setViewId(null)}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[9px] font-extrabold uppercase tracking-[0.16em] text-blue-200/60">{copy.detailsHeading}</p>
              <h2 id="admin-view-title" className="mt-1 truncate text-2xl font-black tracking-tight text-white">
                {viewRow.username || viewRow.phone}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setViewId(null)}
              aria-label={copy.closeLabel}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/[0.04] text-white/45 ring-1 ring-white/10 hover:text-white"
            >
              <X aria-hidden className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-4 flex items-center gap-3 rounded-2xl bg-black/20 p-3.5 ring-1 ring-white/[0.06]">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue/45 to-red/25 text-xl font-black text-white ring-1 ring-white/15">
              {initials(viewRow.username || viewRow.phone)}
            </span>
            <div className="min-w-0">
              <p className="truncate text-[14px] font-extrabold text-white">{viewRow.username || viewRow.phone}</p>
              <p className="mt-0.5 inline-flex items-center gap-1.5 text-[11px] font-semibold text-white/40">
                <Phone aria-hidden className="h-3 w-3" />
                <a href={`tel:${viewRow.phone.replace(/[^\d+]/g, '')}`} className="hover:text-white">
                  {viewRow.phone}
                </a>
              </p>
            </div>
            <span className="ml-auto shrink-0 rounded-full bg-blue/10 px-2.5 py-1 text-[9px] font-extrabold uppercase tracking-[0.08em] text-blue-200/75 ring-1 ring-blue/20">
              {copy.adminRoleLabel}
            </span>
          </div>

          <dl className="mt-4 grid gap-2.5 text-[13px]">
            {[
              [copy.nameLabel, viewRow.username || '—'],
              [copy.phoneLabel, viewRow.phone],
              [copy.roleLabel, copy.adminRoleLabel],
              [copy.accountIdLabel, viewRow.id],
              [copy.addedLabel, addedLabel(viewRow.createdAt) || '—'],
              [copy.updatedLabel, addedLabel(viewRow.updatedAt ?? viewRow.createdAt) || '—'],
              [
                copy.lastLoginLabel,
                viewRow.lastLoginAt ? stampLabel(viewRow.lastLoginAt) : copy.neverSignedInLabel,
              ],
            ].map(([term, value]) => (
              <div
                key={term}
                className="grid grid-cols-[110px_minmax(0,1fr)] items-baseline gap-2 border-b border-white/[0.05] pb-2 last:border-0 last:pb-0"
              >
                <dt className="text-[10px] font-extrabold uppercase tracking-[0.1em] text-white/30">{term}</dt>
                <dd
                  className={`font-bold text-white/70 ${
                    term === copy.accountIdLabel
                      ? 'break-all text-[11px] tabular-nums text-white/55'
                      : 'truncate'
                  }`}
                >
                  {value}
                </dd>
              </div>
            ))}
          </dl>

          <div className="mt-5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => startEdit(viewRow)}
              className={`${actionBtn} bg-white/[0.05] text-white/70 ring-white/10 hover:bg-white/[0.08] hover:text-white`}
            >
              <Pencil aria-hidden className="h-3.5 w-3.5" />
              {copy.editLabel}
            </button>
            <button
              type="button"
              onClick={() => askDelete(viewRow)}
              className={`${actionBtn} bg-red-500/10 text-red-200 ring-red/30 hover:bg-red-500/15`}
            >
              <Trash2 aria-hidden className="h-3.5 w-3.5" />
              {copy.removeLabel}
            </button>
            <button
              type="button"
              onClick={() => setViewId(null)}
              className={`${actionBtn} text-white/55 ring-white/10 hover:bg-white/[0.05] hover:text-white`}
            >
              {copy.closeLabel}
            </button>
          </div>
        </Modal>
      )}

      {editRow && (
        <Modal titleId="admin-edit-title" onClose={cancelEdit} wide>
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-[9px] font-extrabold uppercase tracking-[0.16em] text-blue-200/60">{copy.editHeading}</p>
              <h2 id="admin-edit-title" className="mt-1 truncate text-2xl font-black tracking-tight text-white">
                {editRow.username || editRow.phone}
              </h2>
              <p className="mt-1 text-[12px] font-semibold leading-relaxed text-white/45">{copy.editBody}</p>
            </div>
            <button
              type="button"
              onClick={cancelEdit}
              aria-label={copy.closeLabel}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/[0.04] text-white/45 ring-1 ring-white/10 hover:text-white"
            >
              <X aria-hidden className="h-4 w-4" />
            </button>
          </div>

          <form onSubmit={(event) => saveEdit(event, editRow.id)} noValidate className="mt-4 grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="admin-edit-name" className={label}>
                {copy.nameLabel}
              </label>
              <input
                id="admin-edit-name"
                value={editName}
                onChange={(event) => {
                  setEditName(event.target.value)
                  setEditBad(false)
                }}
                placeholder={copy.namePlaceholder}
                autoComplete="off"
                aria-invalid={editBad && !editName.trim()}
                className={field}
              />
            </div>
            <div>
              <label htmlFor="admin-edit-phone" className={label}>
                {copy.phoneLabel}
              </label>
              <input
                id="admin-edit-phone"
                type="tel"
                inputMode="tel"
                value={editPhone}
                onChange={(event) => {
                  setEditPhone(event.target.value)
                  setEditBad(false)
                }}
                placeholder={copy.phonePlaceholder}
                autoComplete="tel"
                aria-invalid={editBad && !validPhone(editPhone)}
                className={field}
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="admin-edit-password" className={label}>
                {copy.passwordLabel}
              </label>
              <div className="relative">
                <input
                  id="admin-edit-password"
                  type={showEditPassword ? 'text' : 'password'}
                  value={editPassword}
                  onChange={(event) => {
                    setEditPassword(event.target.value)
                    setEditBad(false)
                  }}
                  placeholder={copy.passwordKeepHint}
                  autoComplete="new-password"
                  aria-invalid={editBad && editPassword.length > 0 && editPassword.length < 8}
                  className={`${field} pr-12`}
                />
                <button
                  type="button"
                  onClick={() => setShowEditPassword((visible) => !visible)}
                  aria-label={showEditPassword ? copy.passwordHideLabel : copy.passwordShowLabel}
                  aria-pressed={showEditPassword}
                  className="absolute inset-y-0 right-1 flex w-10 items-center justify-center rounded-r-xl text-white/35 transition-colors hover:text-white"
                >
                  {showEditPassword ? (
                    <EyeOff aria-hidden className="h-4 w-4" />
                  ) : (
                    <Eye aria-hidden className="h-4 w-4" />
                  )}
                </button>
              </div>
              <p className="mt-1.5 text-[10px] font-semibold leading-snug text-white/35">{copy.passwordKeepHint}</p>
            </div>
            {editBad && (
              <p role="alert" className="rounded-xl bg-red/10 px-3.5 py-2.5 text-[12px] font-bold text-red-200 ring-1 ring-red/30 sm:col-span-2">
                {copy.invalidLabel}
              </p>
            )}
            {editError && (
              <p role="alert" className="rounded-xl bg-red/10 px-3.5 py-2.5 text-[12px] font-bold text-red-200 ring-1 ring-red/30 sm:col-span-2">
                {editError}
              </p>
            )}
            <div className="flex flex-wrap gap-2 sm:col-span-2">
              <button
                type="submit"
                disabled={busy !== null}
                className={`${actionBtn} bg-red text-white ring-red/40 hover:brightness-110`}
              >
                {busy === 'update' && <Loader2 aria-hidden className="h-3.5 w-3.5 animate-spin" />}
                {busy === 'update' ? copy.savingEditLabel : copy.saveEditLabel}
              </button>
              <button
                type="button"
                onClick={cancelEdit}
                disabled={busy !== null}
                className={`${actionBtn} text-white/65 ring-white/10 hover:bg-white/[0.05]`}
              >
                <X aria-hidden className="h-3.5 w-3.5" />
                {copy.cancelLabel}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {confirmRow && (
        <Modal titleId="admin-delete-title" onClose={() => setConfirmId(null)}>
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-red/10 text-red-200 ring-1 ring-red/30">
            <Trash2 aria-hidden className="h-5 w-5" />
          </div>
          <h2 id="admin-delete-title" className="mt-3 text-xl font-extrabold tracking-tight text-white">
            {copy.confirmRemoveTitle}
          </h2>
          <p className="mt-1 text-[13px] font-semibold leading-relaxed text-white/50">{copy.confirmRemoveBody}</p>
          <div className="mt-3 flex items-center gap-3 rounded-2xl bg-black/20 p-3 ring-1 ring-white/[0.06]">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue/40 to-red/20 text-xs font-black text-white ring-1 ring-white/15">
              {initials(confirmRow.username || confirmRow.phone)}
            </span>
            <div className="min-w-0">
              <p className="truncate text-[13px] font-extrabold text-white/80">{confirmRow.username || confirmRow.phone}</p>
              <p className="truncate text-[10px] font-semibold tabular-nums text-white/35">{confirmRow.phone}</p>
            </div>
          </div>
          {deleteError && (
            <p role="alert" className="mt-3 rounded-xl bg-red/10 px-3.5 py-2.5 text-[12px] font-bold text-red-200 ring-1 ring-red/30">
              {deleteError}
            </p>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => remove(confirmRow.id)}
              disabled={busy !== null}
              className={`${actionBtn} bg-red text-white ring-red/40 hover:brightness-110`}
            >
              {busy === 'delete' && <Loader2 aria-hidden className="h-3.5 w-3.5 animate-spin" />}
              {copy.confirmRemoveLabel}
            </button>
            <button
              type="button"
              onClick={() => setConfirmId(null)}
              disabled={busy !== null}
              className={`${actionBtn} text-white/65 ring-white/10 hover:bg-white/[0.05]`}
            >
              {copy.cancelLabel}
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}
