'use client'

/*
 * Admin password rotation. The current password is proven server-side,
 * the new one is hashed there, and every other session of that Admin is
 * signed out. Every word arrives via props.
 */

import { useState } from 'react'
import { Eye, EyeOff, KeyRound, Loader2 } from 'lucide-react'
import { authedFetch } from '@/components/lib/authed-fetch'
import { toast } from '@/components/ui/toaster'

export interface AdminPasswordCopy {
  heading: string
  body: string
  currentPasswordLabel: string
  currentPasswordPlaceholder: string
  newPasswordLabel: string
  newPasswordPlaceholder: string
  passwordSaveLabel: string
  passwordSavingLabel: string
  passwordSavedTitle: string
  passwordSavedBody: string
  passwordInvalidCurrent: string
  passwordInvalidNew: string
  showPasswordLabel: string
  hidePasswordLabel: string
}

export function AdminPasswordForm({ copy }: { copy: AdminPasswordCopy }) {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [currentError, setCurrentError] = useState<string | null>(null)
  const [newError, setNewError] = useState<string | null>(null)

  const field =
    'min-h-[48px] w-full rounded-2xl bg-white/[0.04] px-3.5 pr-12 text-[14px] font-bold text-white placeholder:font-normal placeholder:text-white/30 ring-1 ring-white/10 transition-all focus:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red'

  const submit = async () => {
    if (busy) return
    setCurrentError(null)
    setNewError(null)
    if (next.length < 8) {
      setNewError(copy.passwordInvalidNew)
      return
    }
    if (current.length === 0) {
      setCurrentError(copy.passwordInvalidCurrent)
      return
    }
    setBusy(true)
    try {
      const res = await authedFetch('/api/admin/profile/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword: current, newPassword: next }),
        session: true,
      })
      if (!res.ok) {
        const data = await res.json().catch(() => null)
        if (data?.code === 'wrong-current') setCurrentError(copy.passwordInvalidCurrent)
        else if (data?.code === 'invalid') setNewError(copy.passwordInvalidNew)
        else setNewError(copy.passwordInvalidNew)
        setBusy(false)
        return
      }
      setCurrent('')
      setNext('')
      setBusy(false)
      toast.show({ title: copy.passwordSavedTitle, body: copy.passwordSavedBody, tone: 'success' })
    } catch {
      setBusy(false)
      setNewError(copy.passwordInvalidNew)
    }
  }

  return (
    <div className="rounded-[24px] bg-white/[0.03] p-5 ring-1 ring-white/10">
      <div className="flex items-center gap-2.5">
        <KeyRound aria-hidden className="h-4 w-4 text-red-200" />
        <h2 className="text-lg font-extrabold tracking-tight text-white">{copy.heading}</h2>
      </div>
      <p className="mt-2 text-[13px] font-semibold leading-relaxed text-white/55">{copy.body}</p>

      <label className="mt-4 block">
        <span className="mb-1.5 block text-[11px] font-extrabold uppercase tracking-[0.14em] text-white/50">
          {copy.currentPasswordLabel}
        </span>
        <span className="relative block">
          <input
            type={show ? 'text' : 'password'}
            value={current}
            autoComplete="current-password"
            onChange={(e) => setCurrent(e.target.value)}
            placeholder={copy.currentPasswordPlaceholder}
            aria-invalid={Boolean(currentError)}
            className={field}
          />
          <button
            type="button"
            onClick={() => setShow((v) => !v)}
            aria-label={show ? copy.hidePasswordLabel : copy.showPasswordLabel}
            aria-pressed={show}
            className="absolute inset-y-0 right-1 flex w-11 items-center justify-center rounded-r-2xl text-white/45 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red"
          >
            {show ? <EyeOff aria-hidden className="h-4 w-4" /> : <Eye aria-hidden className="h-4 w-4" />}
          </button>
        </span>
        {currentError && <span className="mt-1.5 block text-[13px] font-bold text-red-300">{currentError}</span>}
      </label>

      <label className="mt-3 block">
        <span className="mb-1.5 block text-[11px] font-extrabold uppercase tracking-[0.14em] text-white/50">
          {copy.newPasswordLabel}
        </span>
        <input
          type={show ? 'text' : 'password'}
          value={next}
          autoComplete="new-password"
          onChange={(e) => setNext(e.target.value)}
          placeholder={copy.newPasswordPlaceholder}
          aria-invalid={Boolean(newError)}
          className={`${field} pr-4`}
        />
        {newError && <span className="mt-1.5 block text-[13px] font-bold text-red-300">{newError}</span>}
      </label>

      <button
        type="button"
        onClick={() => void submit()}
        disabled={busy}
        aria-busy={busy}
        className="mt-4 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-red px-5 text-[14px] font-extrabold text-white shadow-[0_10px_30px_rgba(220,38,38,0.4)] transition-all hover:brightness-110 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:cursor-wait disabled:opacity-70"
      >
        {busy && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />}
        {busy ? copy.passwordSavingLabel : copy.passwordSaveLabel}
      </button>
    </div>
  )
}
