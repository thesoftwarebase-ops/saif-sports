'use client'

/*
 * Staff login form: Admins use phone + password; Super-Admins use email +
 * password. Login-only — accounts are created inside the console.
 * Server re-validates everything (client checks are courtesy only).
 * Every word arrives via props — nothing hardcoded.
 */

import { useState } from 'react'
import type { FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { Eye, EyeOff, KeyRound } from 'lucide-react'
import { Reveal } from '@/components/ui/reveal'
import { toast } from '@/components/ui/toaster'
import { authedFetch } from '@/components/lib/authed-fetch'

export interface SuperAdminFormCopy {
  emailLabel: string
  emailPlaceholder: string
  passwordLabel: string
  passwordPlaceholder: string
  submitLabel: string
  sendingLabel: string
  showPasswordLabel: string
  hidePasswordLabel: string
  invalidEmailLabel: string
  requiredLabel: string
}

export interface SuperAdminOutcomeCopy {
  failureHeading: string
  failureBody: string
  slowDownLabel: string
  noAccountLabel: string
  wrongPasswordLabel: string
  lockedLabel: string
  successHeading: string
  successBody: string
}

export function SuperAdminLoginForm({
  form,
  outcome,
  endpoint = '/api/super-admin/login',
  identifierKind = 'both',
  identifierPrefix = '',
  autoFocus = false,
}: {
  form: SuperAdminFormCopy
  outcome: SuperAdminOutcomeCopy
  endpoint?: string
  identifierKind?: 'both' | 'email' | 'phone'
  identifierPrefix?: string
  autoFocus?: boolean
}) {
  const router = useRouter()
  const dial = identifierKind === 'phone' ? identifierPrefix.trim() : ''
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [slow, setSlow] = useState(false)
  const [failed, setFailed] = useState(false)

  const onIdentifierChange = (raw: string) => {
    if (!dial) {
      setIdentifier(raw)
      return
    }
    let digits = raw.replace(/\D/g, '')
    if (digits.length > 10 && digits.startsWith('91')) digits = digits.slice(2)
    if (digits.length > 10 && digits.startsWith('0')) digits = digits.slice(1)
    setIdentifier(digits.slice(0, 10))
  }

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    const next: Record<string, string> = {}
    const value = identifier.trim()
    const digits = value.replace(/\D/g, '')
    const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
    const phoneOk = dial ? /^\d{10}$/.test(digits) : digits.length >= 10 && digits.length <= 15
    const validIdentifier =
      identifierKind === 'email' ? emailOk : identifierKind === 'phone' ? phoneOk : emailOk || phoneOk
    if (!value) next.identifier = form.requiredLabel
    else if (!validIdentifier) next.identifier = form.invalidEmailLabel
    if (!password) next.password = form.requiredLabel
    setErrors(next)
    if (Object.keys(next).length > 0) return
    setBusy(true)
    setFormError(null)
    setSlow(false)
    setFailed(false)
    try {
      const res = await authedFetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: value, password }),
      })
      if (res.status === 423) {
        const data = await res.json().catch(() => null)
        if (data?.code === 'locked') setFormError(outcome.lockedLabel)
        else setSlow(true)
        setBusy(false)
        return
      }
      if (res.status === 429) {
        setSlow(true)
        setBusy(false)
        return
      }
      if (!res.ok) {
        const data = await res.json().catch(() => null)
        if (data?.code === 'no-account') setFormError(outcome.noAccountLabel)
        else if (data?.code === 'wrong-password') setFormError(outcome.wrongPasswordLabel)
        else if (data?.code === 'invalid') setFormError(outcome.failureBody)
        else {
          setFailed(true)
          setBusy(false)
          return
        }
        setBusy(false)
        return
      }
      const data = await res.json().catch(() => null)
      setBusy(false)
      toast.show({ title: outcome.successHeading, body: outcome.successBody, tone: 'success' })
      router.push(data?.role === 'admin' ? '/admin' : '/super-admin/money')
    } catch {
      setFailed(true)
      setBusy(false)
    }
  }

  const inputClass = (hasError: boolean) =>
    `min-h-[52px] w-full rounded-2xl bg-white/[0.04] px-4 text-[15px] font-semibold text-white placeholder:font-normal placeholder:text-white/30 ring-1 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red ${
      hasError
        ? 'ring-red/70 focus-visible:shadow-[0_0_0_4px_rgba(220,38,38,0.2)]'
        : 'ring-white/12 hover:ring-white/25 focus-visible:shadow-[0_0_0_4px_rgba(220,38,38,0.18)] focus-visible:bg-white/[0.06]'
    }`

  return (
    <Reveal>
      <div className="rounded-[26px] bg-gradient-to-br from-blue/60 via-white/10 to-red/60 p-[1.5px] shadow-[0_20px_80px_rgba(31,58,147,0.45),0_0_60px_rgba(220,38,38,0.12)] ring-1 ring-white/10">
        <div className="relative overflow-hidden rounded-[24px] bg-[#0a1735]/90 p-5 backdrop-blur md:p-7">
          <span
            aria-hidden
            className="pointer-events-none absolute inset-x-8 top-0 h-[2px] rounded-full bg-gradient-to-r from-transparent via-red/70 to-transparent"
          />
          <form onSubmit={onSubmit} noValidate aria-busy={busy}>
            <label className="block">
              <span className="mb-1.5 block text-[13px] font-extrabold uppercase tracking-[0.14em] text-white/55">
                {form.emailLabel}
              </span>
              <span className="relative block">
                {dial && (
                  <span
                    aria-hidden
                    className="pointer-events-none absolute inset-y-0 left-0 flex w-14 items-center justify-center border-r border-white/10 text-[14px] font-extrabold tracking-wide text-white/55"
                  >
                    {dial}
                  </span>
                )}
                <input
                  type={identifierKind === 'email' ? 'email' : identifierKind === 'phone' ? 'tel' : 'text'}
                  name="identifier"
                  autoComplete={identifierKind === 'email' ? 'username' : identifierKind === 'phone' ? 'tel' : 'username'}
                  inputMode={identifierKind === 'email' ? 'email' : identifierKind === 'phone' ? 'tel' : 'text'}
                  enterKeyHint="next"
                  value={identifier}
                  onChange={(e) => onIdentifierChange(e.target.value)}
                  placeholder={form.emailPlaceholder}
                  autoFocus={autoFocus}
                  aria-invalid={Boolean(errors.identifier)}
                  aria-describedby={errors.identifier ? 'staff-identifier-error' : undefined}
                  suppressHydrationWarning
                  className={`${inputClass(Boolean(errors.identifier))} ${dial ? 'pl-[4.25rem]' : ''}`}
                />
              </span>
              {errors.identifier && (
                <span id="staff-identifier-error" className="mt-1.5 block text-[13px] font-bold text-red-300">
                  {errors.identifier}
                </span>
              )}
            </label>
            <label className="mt-4 block">
              <span className="mb-1.5 block text-[13px] font-extrabold uppercase tracking-[0.14em] text-white/55">
                {form.passwordLabel}
              </span>
              <span className="relative block">
                <input
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  autoComplete="current-password"
                  enterKeyHint="go"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={form.passwordPlaceholder}
                  aria-invalid={Boolean(errors.password)}
                  aria-describedby={errors.password ? 'staff-password-error' : undefined}
                  suppressHydrationWarning
                  className={`${inputClass(Boolean(errors.password))} pr-14`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? form.hidePasswordLabel : form.showPasswordLabel}
                  aria-pressed={showPassword}
                  suppressHydrationWarning
                  className="absolute inset-y-0 right-1 flex w-12 items-center justify-center rounded-r-2xl text-white/45 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-95"
                >
                  {showPassword ? <EyeOff aria-hidden className="h-5 w-5" /> : <Eye aria-hidden className="h-5 w-5" />}
                </button>
              </span>
              {errors.password && (
                <span id="staff-password-error" className="mt-1.5 block text-[13px] font-bold text-red-300">
                  {errors.password}
                </span>
              )}
            </label>

            {formError && (
              <p role="alert" className="mt-4 rounded-2xl bg-red/10 px-4 py-3 text-sm font-bold text-red-200 ring-1 ring-red/40">
                {formError}
              </p>
            )}
            {slow && (
              <p role="alert" className="mt-4 rounded-2xl bg-red/10 px-4 py-3 text-sm font-bold text-red-200 ring-1 ring-red/40">
                {outcome.slowDownLabel}
              </p>
            )}
            {failed && (
              <p role="alert" className="mt-4 rounded-2xl bg-red/10 px-4 py-3 text-sm font-bold text-red-200 ring-1 ring-red/40">
                {outcome.failureHeading} {outcome.failureBody}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              aria-busy={busy}
              suppressHydrationWarning
              className="group relative mt-6 flex min-h-[52px] w-full items-center justify-center gap-2 overflow-hidden rounded-full bg-gradient-to-b from-red to-[#a31212] px-8 text-[15px] font-bold text-white shadow-[0_10px_36px_rgba(220,38,38,0.55)] transition-all hover:scale-[1.01] hover:shadow-[0_10px_44px_rgba(220,38,38,0.7)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white active:scale-[0.99] disabled:cursor-wait disabled:opacity-70 disabled:hover:scale-100"
            >
              <span
                aria-hidden
                className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/25 to-transparent transition-transform duration-700 group-hover:translate-x-full"
              />
              <KeyRound aria-hidden className="relative h-4 w-4" />
              <span className="relative">{busy ? form.sendingLabel : form.submitLabel}</span>
            </button>
          </form>
        </div>
      </div>
    </Reveal>
  )
}
