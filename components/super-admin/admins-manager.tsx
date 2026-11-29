'use client'

/*
 * Admin accounts (role=admin). Super-Admins can create, edit and remove
 * day-to-day staff here; Super-Admins themselves live on /super-admins.
 */

import { useState } from 'react'
import type { FormEvent } from 'react'
import { CalendarDays, Loader2, Pencil, Phone, Trash2, UserCog, UserPlus, X } from 'lucide-react'
import { authedFetch } from '@/components/lib/authed-fetch'
import { toast } from '@/components/ui/toaster'

export interface AdminRow {
  id: string
  username: string
  phone: string
  createdAt: string | null
}

export interface AdminsCopy {
  heading: string
  body: string
  emptyLabel: string
  nameLabel: string
  namePlaceholder: string
  phoneLabel: string
  phonePlaceholder: string
  passwordLabel: string
  passwordPlaceholder: string
  passwordHint: string
  createLabel: string
  createBody: string
  creatingLabel: string
  createdTitle: string
  createdBody: string
  failedLabel: string
  duplicateLabel: string
  invalidLabel: string
  editLabel: string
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
  editHeading: string
  addedLabel: string
}

const field =
  'min-h-[50px] w-full rounded-xl bg-black/30 px-3.5 text-[14px] font-bold text-white ring-1 ring-white/10 transition-all placeholder:font-normal placeholder:text-white/25 focus:bg-black/40 focus:outline-none focus:ring-2 focus:ring-red aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-red'
const label = 'mb-1.5 block text-[11px] font-extrabold uppercase tracking-[0.12em] text-white/50'
const actionBtn =
  'flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-3 text-[11px] font-extrabold ring-1 transition-all active:scale-[0.98] disabled:opacity-50'
function validPhone(value: string) {
  const digits = value.replace(/\D/g, '')
  return digits.length >= 10 && digits.length <= 15
}
const dateFmt = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
})

function addedLabel(value: string | null) {
  if (!value) return ''
  const date = new Date(value)
  return Number.isFinite(date.getTime()) ? dateFmt.format(date) : ''
}

function errorText(code: unknown, copy: AdminsCopy) {
  if (code === 'duplicate') return copy.duplicateLabel
  if (code === 'invalid') return copy.invalidLabel
  return copy.failedLabel
}

export function AdminsManager({
  initial,
  copy,
}: {
  initial: AdminRow[]
  copy: AdminsCopy
}) {
  const [rows, setRows] = useState(initial)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [bad, setBad] = useState(false)
  const [createError, setCreateError] = useState('')

  const [editId, setEditId] = useState<string | null>(null)
  const [editName, setEditName] = useState('')
  const [editPhone, setEditPhone] = useState('')
  const [editPassword, setEditPassword] = useState('')
  const [editBad, setEditBad] = useState(false)
  const [editError, setEditError] = useState('')

  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [deleteError, setDeleteError] = useState('')
  const [busy, setBusy] = useState<'create' | 'update' | 'delete' | null>(null)

  const resetCreate = () => {
    setName('')
    setPhone('')
    setPassword('')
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
      setRows((previous) => [...previous, data.admin as AdminRow])
      resetCreate()
      toast.show({ title: copy.createdTitle, body: copy.createdBody, tone: 'success' })
    } catch {
      setCreateError(copy.failedLabel)
    } finally {
      setBusy(null)
    }
  }

  const startEdit = (row: AdminRow) => {
    setConfirmId(null)
    setDeleteError('')
    setEditId(row.id)
    setEditName(row.username || '')
    setEditPhone(row.phone)
    setEditPassword('')
    setEditBad(false)
    setEditError('')
  }

  const cancelEdit = () => {
    setEditId(null)
    setEditPassword('')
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
      setRows((previous) => previous.map((row) => (row.id === id ? (data.admin as AdminRow) : row)))
      cancelEdit()
      toast.show({ title: copy.updatedTitle, body: copy.updatedBody, tone: 'success' })
    } catch {
      setEditError(copy.failedLabel)
    } finally {
      setBusy(null)
    }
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

  const editForm = (row: AdminRow) => (
    <form onSubmit={(event) => saveEdit(event, row.id)} noValidate className="grid gap-3 sm:grid-cols-2">
      <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-white/45 sm:col-span-2">
        {copy.editHeading}
      </p>
      <label className="block">
        <span className={label}>{copy.nameLabel}</span>
        <input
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
      </label>
      <label className="block">
        <span className={label}>{copy.phoneLabel}</span>
        <input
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
      </label>
      <label className="block sm:col-span-2">
        <span className={label}>{copy.passwordLabel}</span>
        <input
          type="password"
          value={editPassword}
          onChange={(event) => {
            setEditPassword(event.target.value)
            setEditBad(false)
          }}
          placeholder={copy.passwordKeepHint}
          autoComplete="new-password"
          aria-invalid={editBad && editPassword.length > 0 && editPassword.length < 8}
          className={field}
        />
      </label>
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
        <button type="submit" disabled={busy !== null} className={`${actionBtn} bg-red text-white ring-red/40 hover:brightness-110`}>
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
  )

  return (
    <div className="space-y-5">
      <section className="relative overflow-hidden rounded-[26px] border border-white/[0.08] bg-gradient-to-br from-white/[0.04] via-white/[0.02] to-blue/[0.06] p-5 ring-1 ring-white/[0.03] md:p-6">
        <span
          aria-hidden
          className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-[radial-gradient(closest-side,rgba(31,58,147,0.22),transparent)] blur-2xl"
        />
        <div className="relative flex items-start gap-3">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue/15 text-blue-100 ring-1 ring-blue/30">
            <UserCog aria-hidden className="h-6 w-6" />
          </span>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-white md:text-3xl">{copy.heading}</h1>
            <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-white/55">{copy.body}</p>
            <span className="mt-2 inline-flex rounded-full bg-white/[0.04] px-3 py-1 text-[10px] font-extrabold uppercase tracking-[0.12em] text-white/40 ring-1 ring-white/10">
              {copy.heading}: {rows.length}
            </span>
          </div>
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] lg:items-start">
      <section className="rounded-[26px] border border-white/[0.08] bg-white/[0.02] p-4 ring-1 ring-white/[0.03] md:p-5">
        {deleteError && (
          <p role="alert" className="mb-3 rounded-xl bg-red/10 px-3.5 py-2.5 text-[12px] font-bold text-red-200 ring-1 ring-red/30">
            {deleteError}
          </p>
        )}
        <ul className="space-y-2">
          {rows.length === 0 && (
            <li className="rounded-2xl bg-black/20 px-4 py-6 text-center text-[13px] font-semibold text-white/40 ring-1 ring-white/[0.06]">
              {copy.emptyLabel}
            </li>
          )}
          {rows.map((row) => {
            const editing = editId === row.id
            const confirming = confirmId === row.id
            const created = addedLabel(row.createdAt)
            return (
              <li key={row.id} className="rounded-2xl bg-white/[0.02] p-3.5 ring-1 ring-white/10">
                {editing ? (
                  editForm(row)
                ) : confirming ? (
                  <div>
                    <p className="text-[13px] font-extrabold text-red-100">{copy.confirmRemoveTitle}</p>
                    <p className="mt-0.5 text-xs font-semibold text-red-200/80">{copy.confirmRemoveBody}</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => remove(row.id)}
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
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/[0.06] text-sm font-black text-white/75 ring-1 ring-white/10">
                      {(row.username || row.phone).slice(0, 1).toUpperCase()}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-extrabold text-white">{row.username || row.phone}</span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-semibold text-white/35">
                        <span className="inline-flex items-center gap-1 truncate">
                          <Phone aria-hidden className="h-3 w-3 shrink-0" />
                          {row.phone}
                        </span>
                        {created && (
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <CalendarDays aria-hidden className="h-3 w-3 shrink-0" />
                            {copy.addedLabel} {created}
                          </span>
                        )}
                      </span>
                    </span>
                    <span className="ml-auto flex shrink-0 gap-1.5">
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
                        onClick={() => {
                          setDeleteError('')
                          setConfirmId(row.id)
                        }}
                        disabled={busy !== null}
                        className={`${actionBtn} text-red-200/80 ring-red/30 hover:bg-red-500/10 hover:text-red-200`}
                      >
                        <Trash2 aria-hidden className="h-3.5 w-3.5" />
                        {copy.removeLabel}
                      </button>
                    </span>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      </section>

      <section className="rounded-[26px] border border-white/[0.08] bg-white/[0.02] p-5 ring-1 ring-white/[0.03] md:p-6 lg:sticky lg:top-6">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-blue/10 text-blue-100 ring-1 ring-blue/25">
            <UserPlus aria-hidden className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-lg font-extrabold tracking-tight text-white">{copy.createLabel}</h2>
            <p className="mt-0.5 text-[13px] leading-relaxed text-white/55">{copy.createBody}</p>
          </div>
        </div>

        <form onSubmit={create} noValidate className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className={label}>{copy.nameLabel}</span>
            <input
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
              autoComplete="tel"
              aria-invalid={bad && !validPhone(phone)}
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
              placeholder={copy.passwordPlaceholder}
              autoComplete="new-password"
              aria-invalid={bad && password.length < 8}
              className={field}
            />
            <span className="mt-1.5 block text-[10px] font-semibold leading-snug text-white/35">{copy.passwordHint}</span>
          </label>
          {bad && (
            <p role="alert" className="rounded-xl bg-red/10 px-3.5 py-2.5 text-[12px] font-bold text-red-200 ring-1 ring-red/30 sm:col-span-2">
              {copy.invalidLabel}
            </p>
          )}
          {createError && (
            <p role="alert" className="rounded-xl bg-red/10 px-3.5 py-2.5 text-[12px] font-bold text-red-200 ring-1 ring-red/30 sm:col-span-2">
              {createError}
            </p>
          )}
          <button
            type="submit"
            disabled={busy !== null}
            className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-red px-5 text-[13px] font-black text-white shadow-[0_8px_28px_rgba(220,38,38,0.4)] transition-all hover:brightness-110 active:scale-[0.99] disabled:opacity-60 sm:col-span-2 sm:justify-self-start sm:min-w-[210px]"
          >
            {busy === 'create' ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : <UserPlus aria-hidden className="h-4 w-4" />}
            {busy === 'create' ? copy.creatingLabel : copy.createLabel}
          </button>
        </form>
      </section>
      </div>
    </div>
  )
}
