'use client'

/*
 * Main Super-Admin team manager. The Main row can edit its own email and
 * password, create more Super-Admins, edit them, and remove them. The Main
 * row itself cannot be removed; transfer that role with the CLI script.
 */

import { useState } from 'react'
import type { FormEvent } from 'react'
import {
  CalendarDays,
  Crown,
  Loader2,
  Lock,
  Mail,
  Pencil,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react'
import { authedFetch } from '@/components/lib/authed-fetch'
import { toast } from '@/components/ui/toaster'

export interface SuperAdminRow {
  id: string
  username: string
  email: string
  isMainSuperAdmin: boolean
  createdAt: string | null
}

export interface SuperAdminsCopy {
  heading: string
  body: string
  mainNote: string
  mainLabel: string
  youLabel: string
  totalLabel: string
  mainCountLabel: string
  teamCountLabel: string
  mainCardTitle: string
  mainCardBody: string
  teamHeading: string
  teamBody: string
  addedLabel: string
  nameLabel: string
  namePlaceholder: string
  emailLabel: string
  emailPlaceholder: string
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
  emptyLabel: string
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
  mainLockedLabel: string
  editHeading: string
}

const field =
  'min-h-[50px] w-full rounded-xl bg-black/30 px-3.5 text-[14px] font-bold text-white ring-1 ring-white/10 transition-all placeholder:font-normal placeholder:text-white/25 focus:bg-black/40 focus:outline-none focus:ring-2 focus:ring-red aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-red'
const label = 'mb-1.5 block text-[11px] font-extrabold uppercase tracking-[0.12em] text-white/50'
const actionBtn =
  'flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-3 text-[11px] font-extrabold ring-1 transition-all active:scale-[0.98] disabled:opacity-50'
const emailRe = /^[^@\s]+@[^@\s]+\.[^@\s]+$/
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

function errorText(code: unknown, copy: SuperAdminsCopy) {
  if (code === 'duplicate') return copy.duplicateLabel
  if (code === 'invalid') return copy.invalidLabel
  if (code === 'main-protected') return copy.mainLockedLabel
  return copy.failedLabel
}

export function SuperAdminsManager({
  initial,
  currentId,
  copy,
}: {
  initial: SuperAdminRow[]
  currentId: string
  copy: SuperAdminsCopy
}) {
  const [rows, setRows] = useState(initial)

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [bad, setBad] = useState(false)
  const [createError, setCreateError] = useState('')

  const [editId, setEditId] = useState<string | null>(null)
  const [editName, setEditName] = useState('')
  const [editEmail, setEditEmail] = useState('')
  const [editPassword, setEditPassword] = useState('')
  const [editBad, setEditBad] = useState(false)
  const [editError, setEditError] = useState('')

  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [deleteError, setDeleteError] = useState('')
  const [busy, setBusy] = useState<'create' | 'update' | 'delete' | null>(null)

  const main = rows.find((row) => row.isMainSuperAdmin) ?? null
  const team = rows.filter((row) => !row.isMainSuperAdmin)

  const resetCreate = () => {
    setName('')
    setEmail('')
    setPassword('')
    setBad(false)
    setCreateError('')
  }

  const create = async (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    setCreateError('')
    if (!name.trim() || name.trim().length > 100 || !emailRe.test(email.trim()) || password.length < 8) {
      setBad(true)
      return
    }
    setBad(false)
    setBusy('create')
    try {
      const res = await authedFetch('/api/super-admin/admins', {
        method: 'POST',
        session: true,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: name.trim(), email: email.trim(), password }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.admin) {
        setCreateError(errorText(data?.code, copy))
        return
      }
      setRows((previous) => [...previous, data.admin as SuperAdminRow])
      resetCreate()
      toast.show({ title: copy.createdTitle, body: copy.createdBody, tone: 'success' })
    } catch {
      setCreateError(copy.failedLabel)
    } finally {
      setBusy(null)
    }
  }

  const startEdit = (row: SuperAdminRow) => {
    setConfirmId(null)
    setDeleteError('')
    setEditId(row.id)
    setEditName(row.username || '')
    setEditEmail(row.email)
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
    if (!editName.trim() || editName.trim().length > 100 || !emailRe.test(editEmail.trim()) || !passwordOk) {
      setEditBad(true)
      return
    }
    setEditBad(false)
    setBusy('update')
    try {
      const res = await authedFetch('/api/super-admin/admins', {
        method: 'PATCH',
        session: true,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id,
          username: editName.trim(),
          email: editEmail.trim(),
          ...(editPassword ? { password: editPassword } : {}),
        }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.admin) {
        setEditError(errorText(data?.code, copy))
        return
      }
      setRows((previous) => previous.map((row) => (row.id === id ? (data.admin as SuperAdminRow) : row)))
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
      const res = await authedFetch('/api/super-admin/admins', {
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

  const editForm = (row: SuperAdminRow) => (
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
        <span className={label}>{copy.emailLabel}</span>
        <input
          type="email"
          value={editEmail}
          onChange={(event) => {
            setEditEmail(event.target.value)
            setEditBad(false)
          }}
          placeholder={copy.emailPlaceholder}
          autoComplete="off"
          aria-invalid={editBad && !emailRe.test(editEmail.trim())}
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
      <section className="relative overflow-hidden rounded-[26px] border border-white/[0.08] bg-gradient-to-br from-white/[0.04] via-white/[0.02] to-red/[0.06] p-5 ring-1 ring-white/[0.03] md:p-6">
        <span
          aria-hidden
          className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-[radial-gradient(closest-side,rgba(220,38,38,0.18),transparent)] blur-2xl"
        />
        <div className="relative flex items-start gap-3">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-400/10 text-emerald-200 ring-1 ring-emerald-400/25">
            <ShieldCheck aria-hidden className="h-6 w-6" />
          </span>
          <div className="min-w-0">
            <h1 className="text-2xl font-extrabold tracking-tight text-white md:text-3xl">{copy.heading}</h1>
            <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-white/55">{copy.body}</p>
            <p className="mt-2 inline-flex items-start gap-1.5 rounded-full bg-emerald-400/10 px-3 py-1 text-[10px] font-bold leading-snug text-emerald-200/80 ring-1 ring-emerald-400/20">
              <ShieldCheck aria-hidden className="mt-0.5 h-3 w-3 shrink-0" />
              {copy.mainNote}
            </p>
          </div>
        </div>
        <div className="relative mt-5 grid grid-cols-3 gap-2">
          <div className="rounded-2xl bg-black/20 px-3 py-2.5 ring-1 ring-white/[0.07]">
            <p className="text-[9px] font-extrabold uppercase tracking-[0.12em] text-white/35">{copy.totalLabel}</p>
            <p className="mt-0.5 text-xl font-black tabular-nums text-white">{rows.length}</p>
          </div>
          <div className="rounded-2xl bg-emerald-400/[0.06] px-3 py-2.5 ring-1 ring-emerald-400/20">
            <p className="text-[9px] font-extrabold uppercase tracking-[0.12em] text-emerald-200/60">{copy.mainCountLabel}</p>
            <p className="mt-0.5 text-xl font-black tabular-nums text-emerald-100">{main ? 1 : 0}</p>
          </div>
          <div className="rounded-2xl bg-white/[0.03] px-3 py-2.5 ring-1 ring-white/[0.07]">
            <p className="text-[9px] font-extrabold uppercase tracking-[0.12em] text-white/35">{copy.teamCountLabel}</p>
            <p className="mt-0.5 text-xl font-black tabular-nums text-white">{team.length}</p>
          </div>
        </div>
      </section>

      {main && (
        <section className="relative overflow-hidden rounded-[26px] border border-emerald-400/25 bg-gradient-to-br from-emerald-400/[0.09] via-white/[0.02] to-black/20 p-5 ring-1 ring-emerald-400/15 md:p-6">
          <span
            aria-hidden
            className="pointer-events-none absolute -left-10 top-1/2 h-40 w-40 -translate-y-1/2 rounded-full bg-emerald-400/10 blur-2xl"
          />
          {editId === main.id ? (
            <div className="relative">{editForm(main)}</div>
          ) : (
            <div className="relative flex flex-wrap items-start gap-4">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-emerald-400/30 to-emerald-800/30 text-xl font-black text-emerald-100 ring-1 ring-emerald-300/30">
                {(main.username || main.email).slice(0, 1).toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/15 px-2.5 py-0.5 text-[9px] font-extrabold uppercase tracking-[0.1em] text-emerald-200 ring-1 ring-emerald-400/30">
                    <Crown aria-hidden className="h-3 w-3" />
                    {copy.mainLabel}
                  </span>
                  {main.id === currentId && (
                    <span className="rounded-full bg-white/[0.06] px-2.5 py-0.5 text-[9px] font-extrabold uppercase tracking-[0.1em] text-white/50 ring-1 ring-white/10">
                      {copy.youLabel}
                    </span>
                  )}
                </div>
                <h2 className="mt-1.5 text-[10px] font-extrabold uppercase tracking-[0.14em] text-emerald-200/70">
                  {copy.mainCardTitle}
                </h2>
                <h3 className="mt-0.5 truncate text-xl font-extrabold tracking-tight text-white">
                  {main.username || main.email}
                </h3>
                <p className="mt-0.5 flex items-center gap-1.5 truncate text-[12px] font-semibold text-white/50">
                  <Mail aria-hidden className="h-3.5 w-3.5 shrink-0" />
                  {main.email}
                </p>
                <p className="mt-2 max-w-xl text-[12px] font-semibold leading-relaxed text-emerald-100/60">
                  {copy.mainCardBody}
                </p>
                <p className="mt-1.5 flex items-center gap-1.5 text-[10px] font-bold text-white/30">
                  <Lock aria-hidden className="h-3 w-3 shrink-0" />
                  {copy.mainLockedLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => startEdit(main)}
                disabled={busy !== null}
                className={`${actionBtn} shrink-0 text-white/70 ring-white/15 hover:bg-white/[0.06] hover:text-white`}
              >
                <Pencil aria-hidden className="h-3.5 w-3.5" />
                {copy.editLabel}
              </button>
            </div>
          )}
        </section>
      )}

      <section className="rounded-[26px] border border-white/[0.08] bg-white/[0.02] p-5 ring-1 ring-white/[0.03] md:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-extrabold tracking-tight text-white">
              <Users aria-hidden className="h-5 w-5 text-white/45" />
              {copy.teamHeading}
              <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[10px] font-extrabold tabular-nums text-white/50 ring-1 ring-white/10">
                {team.length}
              </span>
            </h2>
            <p className="mt-1 text-[13px] leading-relaxed text-white/55">{copy.teamBody}</p>
          </div>
        </div>

        {deleteError && (
          <p role="alert" className="mt-3 rounded-xl bg-red/10 px-3.5 py-2.5 text-[12px] font-bold text-red-200 ring-1 ring-red/30">
            {deleteError}
          </p>
        )}

        <ul className="mt-4 space-y-2">
          {team.length === 0 && (
            <li className="rounded-2xl bg-black/20 px-4 py-6 text-center text-[13px] font-semibold text-white/40 ring-1 ring-white/[0.06]">
              {copy.emptyLabel}
            </li>
          )}
          {team.map((row) => {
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
                      {(row.username || row.email).slice(0, 1).toUpperCase()}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-[14px] font-extrabold text-white">{row.username || row.email}</span>
                        {row.id === currentId && (
                          <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-[0.08em] text-white/50 ring-1 ring-white/10">
                            {copy.youLabel}
                          </span>
                        )}
                      </span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-semibold text-white/35">
                        <span className="inline-flex items-center gap-1 truncate">
                          <Mail aria-hidden className="h-3 w-3 shrink-0" />
                          {row.email}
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

      <section className="rounded-[26px] border border-white/[0.08] bg-white/[0.02] p-5 ring-1 ring-white/[0.03] md:p-6">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-red/10 text-red-200 ring-1 ring-red/25">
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
            <span className={label}>{copy.emailLabel}</span>
            <input
              type="email"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value)
                setBad(false)
              }}
              placeholder={copy.emailPlaceholder}
              autoComplete="off"
              aria-invalid={bad && !emailRe.test(email.trim())}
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
            className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-red px-5 text-[13px] font-black text-white shadow-[0_8px_28px_rgba(220,38,38,0.4)] transition-all hover:brightness-110 active:scale-[0.99] disabled:opacity-60 sm:col-span-2 sm:justify-self-start sm:min-w-[220px]"
          >
            {busy === 'create' ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : <UserPlus aria-hidden className="h-4 w-4" />}
            {busy === 'create' ? copy.creatingLabel : copy.createLabel}
          </button>
        </form>
      </section>
    </div>
  )
}
