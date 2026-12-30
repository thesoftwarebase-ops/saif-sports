'use client'

/*
 * Login form: phone + password sign-in with security-question recovery.
 * One self-contained component owns three modes:
 *
 *   1. login — credentials, errors per code, success drops session cookies
 *              and routes to the dashboard.
 *   2. forgot — phone → recovery/start returns the player's own security
 *               question; answer + new password → recovery/reset.
 *   3. done — password-reset confirmation with a way back to login.
 *
 * Server re-validates everything (client checks are courtesy only).
 * Every word arrives via props from `data/site.js` — nothing hardcoded.
 */

import { useState } from 'react'
import type { FormEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Eye, EyeOff, KeyRound, LogIn } from 'lucide-react'
import { Reveal } from '@/components/ui/reveal'
import { toast } from '@/components/ui/toaster'
import { authedFetch } from '@/components/lib/authed-fetch'

export interface LoginFormCopy {
  phoneLabel: string
  phonePlaceholder: string
  passwordLabel: string
  passwordPlaceholder: string
  submitLabel: string
  sendingLabel: string
  showPasswordLabel: string
  hidePasswordLabel: string
  invalidPhoneLabel: string
  requiredLabel: string
}

export interface LoginOutcomeCopy {
  failureHeading: string
  failureBody: string
  slowDownLabel: string
  noAccountLabel: string
  wrongPasswordLabel: string
  lockedLabel: string
  successHeading: string
  successBody: string
}

export interface LoginSwitchCopy {
  registerPromptLabel: string
  registerLinkLabel: string
}

export interface LoginForgotCopy {
  linkLabel: string
  heading: string
  body: string
  phoneLabel: string
  phonePlaceholder: string
  continueLabel: string
  sendingLabel: string
  questionLabel: string
  answerLabel: string
  answerPlaceholder: string
  newPasswordLabel: string
  newPasswordPlaceholder: string
  resetLabel: string
  resettingLabel: string
  backLabel: string
  invalidAnswerLabel: string
  invalidPasswordLabel: string
  noAccountLabel: string
  successHeading: string
  successBody: string
}

type Mode = 'login' | 'forgot-phone' | 'forgot-reset' | 'forgot-done'
type Status = 'idle' | 'sending' | 'failure' | 'slow-down'

function inputClass(hasError: boolean) {
  return `min-h-[52px] w-full rounded-2xl bg-white/[0.04] px-4 text-[15px] font-semibold text-white placeholder:font-normal placeholder:text-white/30 ring-1 transition-all focus-visible:outline-none focus-visible:ring-2 ${
    hasError
      ? 'ring-blue-400/70 focus-visible:ring-blue-400 focus-visible:shadow-[0_0_4px_rgba(37,99,235,0.2)]'
      : 'ring-white/12 hover:ring-white/25 focus-visible:ring-blue-400 focus-visible:shadow-[0_0_4px_rgba(37,99,235,0.18)] focus-visible:bg-white/[0.06]'
  }`
}

function labelClass() {
  return 'mb-1.5 block text-[13px] font-extrabold uppercase tracking-[0.14em] text-white/55'
}

function errorClass() {
  return 'mt-1.5 block text-[13px] font-bold text-blue-400'
}

export function LoginForm({
  form,
  outcome,
  switchCopy,
  forgotCopy,
}: {
  form: LoginFormCopy
  outcome: LoginOutcomeCopy
  switchCopy: LoginSwitchCopy
  forgotCopy: LoginForgotCopy
}) {
  const router = useRouter()
  const [mode, setMode] = useState<Mode>('login')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [answer, setAnswer] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [question, setQuestion] = useState<{ id: string; question: string } | null>(null)
  const [showLoginPw, setShowLoginPw] = useState(false)
  const [showNewPw, setShowNewPw] = useState(false)

  // +91 is fixed (single-country venue): keep digits only, drop any
  // pasted prefix/zero, cap at 10. Server re-normalizes to E.164 anyway.
  const onPhoneChange = (value: string) => {
    let digits = value.replace(/\D/g, '')
    if (digits.length > 10 && digits.startsWith('91')) digits = digits.slice(2)
    else if (digits.length > 10 && digits.startsWith('0')) digits = digits.slice(1)
    setPhone(digits.slice(0, 10))
  }
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [status, setStatus] = useState<Status>('idle')

  const busy = status === 'sending'

  const toMode = (next: Mode) => {
    setMode(next)
    setErrors({})
    setFormError(null)
    setStatus('idle')
  }

  const onLogin = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    const next: Record<string, string> = {}
    if (!phone.trim()) next.phone = form.requiredLabel
    else if (phone.replace(/\D/g, '').length < 10) next.phone = form.invalidPhoneLabel
    if (!password) next.password = form.requiredLabel
    setErrors(next)
    if (Object.keys(next).length > 0) return
    setStatus('sending')
    setFormError(null)
    try {
      const res = await authedFetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: phone.trim(), password }),
      })
      if (res.status === 423) {
        const data = await res.json().catch(() => null)
        if (data?.code === 'locked') setFormError(outcome.lockedLabel)
        else setStatus('slow-down')
        return
      }
      if (res.status === 429) {
        setStatus('slow-down')
        return
      }
      if (!res.ok) {
        const data = await res.json().catch(() => null)
        if (data?.code === 'no-account') setFormError(outcome.noAccountLabel)
        else if (data?.code === 'wrong-password') setFormError(outcome.wrongPasswordLabel)
        else if (data?.code === 'invalid') setFormError(outcome.failureBody)
        else {
          setStatus('failure')
          return
        }
        setStatus('idle')
        return
      }
      setStatus('idle')
      toast.show({ title: outcome.successHeading, body: outcome.successBody, tone: 'success' })
      router.push('/dashboard')
    } catch {
      setStatus('failure')
    }
  }

  const onForgotStart = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    const next: Record<string, string> = {}
    if (!phone.trim()) next.phone = form.requiredLabel
    else if (phone.replace(/\D/g, '').length < 10) next.phone = form.invalidPhoneLabel
    setErrors(next)
    if (Object.keys(next).length > 0) return
    setStatus('sending')
    setFormError(null)
    try {
      const res = await authedFetch('/api/recovery/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: phone.trim() }),
      })
      if (res.status === 429) {
        setStatus('slow-down')
        return
      }
      if (!res.ok) {
        const data = await res.json().catch(() => null)
        if (data?.code === 'no-account') setFormError(forgotCopy.noAccountLabel)
        else setFormError(outcome.failureBody)
        setStatus('idle')
        return
      }
      const data = await res.json()
      setQuestion({ id: data.questionId, question: data.question })
      setStatus('idle')
      setMode('forgot-reset')
    } catch {
      setStatus('failure')
    }
  }

  const onForgotReset = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    const next: Record<string, string> = {}
    if (!answer.trim()) next.answer = form.requiredLabel
    if (!newPassword) next.newPassword = forgotCopy.invalidPasswordLabel
    else if (newPassword.length < 8) next.newPassword = forgotCopy.invalidPasswordLabel
    setErrors(next)
    if (Object.keys(next).length > 0) return
    setStatus('sending')
    setFormError(null)
    try {
      const res = await authedFetch('/api/recovery/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: phone.trim(), answer: answer.trim(), newPassword }),
      })
      if (res.status === 429) {
        setStatus('slow-down')
        return
      }
      if (!res.ok) {
        const data = await res.json().catch(() => null)
        if (data?.code === 'invalid-answer') setFormError(forgotCopy.invalidAnswerLabel)
        else if (data?.code === 'no-account') setFormError(forgotCopy.noAccountLabel)
        else setFormError(outcome.failureBody)
        setStatus('idle')
        return
      }
      setStatus('idle')
      setMode('forgot-done')
      toast.show({ title: forgotCopy.successHeading, body: forgotCopy.successBody, tone: 'success' })
    } catch {
      setStatus('failure')
    }
  }

  return (
    <Reveal>
      <div className="rounded-[26px] bg-gradient-to-br from-blue/60 via-white/10 to-blue-400/60 p-[1.5px] shadow-[0_20px_80px_rgba(31,58,147,0.45),0_0_60px_rgba(37,99,235,0.12)] ring-1 ring-white/10">
        <div className="relative overflow-hidden rounded-[24px] bg-card/90 p-5 backdrop-blur md:p-7">
          <span
            aria-hidden
            className="pointer-events-none absolute inset-x-8 top-0 h-[2px] rounded-full bg-gradient-to-r from-transparent via-blue-400/70 to-transparent"
          />
          <span
            aria-hidden
            className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-[radial-gradient(closest-side,rgba(37,99,235,0.14),transparent)] blur-2xl"
          />
          {mode === 'login' && (
            <form onSubmit={onLogin} noValidate>
              <label className="block">
                <span className={labelClass()}>{form.phoneLabel}</span>
                <span className="relative block">
                  <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 flex items-center gap-2 pl-4 text-[15px] font-bold text-white/60">
                    +91
                    <span aria-hidden className="h-6 w-px bg-white/15" />
                  </span>
                  <input
                    type="tel"
                    name="phone"
                    autoComplete="tel"
                    inputMode="numeric"
                    enterKeyHint="next"
                    suppressHydrationWarning
                    maxLength={10}
                    value={phone}
                    onChange={(e) => onPhoneChange(e.target.value)}
                    placeholder={form.phonePlaceholder}
                    aria-invalid={Boolean(errors.phone)}
                    className={`${inputClass(Boolean(errors.phone))} pl-[4.5rem]`}
                  />
                </span>
                {errors.phone && <span className={errorClass()}>{errors.phone}</span>}
              </label>
              <label className="mt-4 block">
                <span className={labelClass()}>{form.passwordLabel}</span>
                <span className="relative block">
                  <input
                    type={showLoginPw ? 'text' : 'password'}
                    name="password"
                    autoComplete="current-password"
                    enterKeyHint="go"
                    suppressHydrationWarning
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={form.passwordPlaceholder}
                    aria-invalid={Boolean(errors.password)}
                    className={`${inputClass(Boolean(errors.password))} pr-14`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPw((v) => !v)}
                    suppressHydrationWarning
                    aria-label={showLoginPw ? form.hidePasswordLabel : form.showPasswordLabel}
                    aria-pressed={showLoginPw}
                    className="absolute inset-y-0 right-1 flex w-12 items-center justify-center rounded-r-2xl text-white/45 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 active:scale-95"
                  >
                    {showLoginPw ? (
                      <EyeOff aria-hidden className="h-5 w-5" />
                    ) : (
                      <Eye aria-hidden className="h-5 w-5" />
                    )}
                  </button>
                </span>
                {errors.password && <span className={errorClass()}>{errors.password}</span>}
              </label>

              {formError && (
                <p role="alert" className="mt-4 rounded-2xl bg-blue-400/10 px-4 py-3 text-sm font-bold text-blue-200 ring-1 ring-blue-400/40">
                  {formError}
                </p>
              )}
              {status === 'slow-down' && (
                <p role="alert" className="mt-4 rounded-2xl bg-blue-400/10 px-4 py-3 text-sm font-bold text-blue-200 ring-1 ring-blue-400/40">
                  {outcome.slowDownLabel}
                </p>
              )}
              {status === 'failure' && (
                <p role="alert" className="mt-4 rounded-2xl bg-blue-400/10 px-4 py-3 text-sm font-bold text-blue-200 ring-1 ring-blue-400/40">
                  {outcome.failureHeading} {outcome.failureBody}
                </p>
              )}

              <button
                type="submit"
                disabled={busy}
                suppressHydrationWarning
                className="group relative mt-6 flex min-h-[52px] w-full items-center justify-center gap-2 overflow-hidden rounded-full bg-blue px-8 text-[15px] font-bold text-white shadow-[0_8px_32px_rgba(31,58,147,0.45)] transition-all hover:scale-[1.01] hover:shadow-[0_8px_40px_rgba(37,99,235,0.5)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white active:scale-[0.99] disabled:cursor-wait disabled:opacity-70 disabled:hover:scale-100"
              >
                <LogIn aria-hidden className="relative h-4 w-4" />
                <span className="relative">{busy ? form.sendingLabel : form.submitLabel}</span>
              </button>
              <button
                type="button"
                onClick={() => toMode('forgot-phone')}
                suppressHydrationWarning
                className="mt-3 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full px-6 text-sm font-bold text-blue-400 ring-1 ring-blue-400/30 transition-all hover:bg-blue-400/10 hover:text-blue-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 active:scale-[0.99]"
              >
                <KeyRound aria-hidden className="h-4 w-4" />
                {forgotCopy.linkLabel}
              </button>
            </form>
          )}

          {mode === 'forgot-phone' && (
            <form onSubmit={onForgotStart} noValidate>
              <h2 className="text-2xl font-extrabold text-white">{forgotCopy.heading}</h2>
              <p className="mt-2 text-[15px] leading-relaxed text-white/60">{forgotCopy.body}</p>
              <label className="mt-5 block">
                <span className={labelClass()}>{forgotCopy.phoneLabel}</span>
                <span className="relative block">
                  <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 flex items-center gap-2 pl-4 text-[15px] font-bold text-white/60">
                    +91
                    <span aria-hidden className="h-6 w-px bg-white/15" />
                  </span>
                  <input
                    type="tel"
                    name="phone"
                    autoComplete="tel"
                    inputMode="numeric"
                    enterKeyHint="next"
                    suppressHydrationWarning
                    maxLength={10}
                    value={phone}
                    onChange={(e) => onPhoneChange(e.target.value)}
                    placeholder={forgotCopy.phonePlaceholder}
                    aria-invalid={Boolean(errors.phone)}
                    className={`${inputClass(Boolean(errors.phone))} pl-[4.5rem]`}
                  />
                </span>
                {errors.phone && <span className={errorClass()}>{errors.phone}</span>}
              </label>
              {formError && (
                <p role="alert" className="mt-4 rounded-2xl bg-blue-400/10 px-4 py-3 text-sm font-bold text-blue-200 ring-1 ring-blue-400/40">
                  {formError}
                </p>
              )}
              {status === 'slow-down' && (
                <p role="alert" className="mt-4 rounded-2xl bg-blue-400/10 px-4 py-3 text-sm font-bold text-blue-200 ring-1 ring-blue-400/40">
                  {outcome.slowDownLabel}
                </p>
              )}
              <button
                type="submit"
                disabled={busy}
                suppressHydrationWarning
                className="group relative mt-6 flex min-h-[52px] w-full items-center justify-center gap-2 overflow-hidden rounded-full bg-blue px-8 text-[15px] font-bold text-white shadow-[0_8px_32px_rgba(31,58,147,0.45)] transition-all hover:scale-[1.01] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white active:scale-[0.99] disabled:cursor-wait disabled:opacity-70 disabled:hover:scale-100"
              >
                <span className="relative">{busy ? forgotCopy.sendingLabel : forgotCopy.continueLabel}</span>
              </button>
              <button
                type="button"
                onClick={() => toMode('login')}
                suppressHydrationWarning
                className="mt-3 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full px-6 text-sm font-bold text-blue-400 ring-1 ring-blue-400/30 transition-all hover:bg-blue-400/10 hover:text-blue-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 active:scale-[0.99]"
              >
                <ArrowLeft aria-hidden className="h-4 w-4" />
                {forgotCopy.backLabel}
              </button>
            </form>
          )}

          {mode === 'forgot-reset' && question && (
            <form onSubmit={onForgotReset} noValidate>
              <h2 className="text-2xl font-extrabold text-white">{forgotCopy.heading}</h2>
              <p className="mt-2 text-[15px] font-bold text-white/80">
                {forgotCopy.questionLabel}: {question.question}
              </p>
              <label className="mt-5 block">
                <span className={labelClass()}>{forgotCopy.answerLabel}</span>
                <input
                  type="text"
                  name="answer"
                  autoComplete="off"
                  suppressHydrationWarning
                  value={answer}
                  onChange={(e) => setAnswer(e.target.value)}
                  placeholder={forgotCopy.answerPlaceholder}
                  aria-invalid={Boolean(errors.answer)}
                  className={inputClass(Boolean(errors.answer))}
                />
                {errors.answer && <span className={errorClass()}>{errors.answer}</span>}
              </label>
              <label className="mt-4 block">
                <span className={labelClass()}>{forgotCopy.newPasswordLabel}</span>
                <span className="relative block">
                  <input
                    type={showNewPw ? 'text' : 'password'}
                    name="newPassword"
                    autoComplete="new-password"
                    enterKeyHint="go"
                    suppressHydrationWarning
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder={forgotCopy.newPasswordPlaceholder}
                    aria-invalid={Boolean(errors.newPassword)}
                    className={`${inputClass(Boolean(errors.newPassword))} pr-14`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPw((v) => !v)}
                    suppressHydrationWarning
                    aria-label={showNewPw ? form.hidePasswordLabel : form.showPasswordLabel}
                    aria-pressed={showNewPw}
                    className="absolute inset-y-0 right-1 flex w-12 items-center justify-center rounded-r-2xl text-white/45 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 active:scale-95"
                  >
                    {showNewPw ? (
                      <EyeOff aria-hidden className="h-5 w-5" />
                    ) : (
                      <Eye aria-hidden className="h-5 w-5" />
                    )}
                  </button>
                </span>
                {errors.newPassword && <span className={errorClass()}>{errors.newPassword}</span>}
              </label>
              {formError && (
                <p role="alert" className="mt-4 rounded-2xl bg-blue-400/10 px-4 py-3 text-sm font-bold text-blue-200 ring-1 ring-blue-400/40">
                  {formError}
                </p>
              )}
              <button
                type="submit"
                disabled={busy}
                suppressHydrationWarning
                className="group relative mt-6 flex min-h-[52px] w-full items-center justify-center gap-2 overflow-hidden rounded-full bg-blue px-8 text-[15px] font-bold text-white shadow-[0_8px_32px_rgba(31,58,147,0.45)] transition-all hover:scale-[1.01] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white active:scale-[0.99] disabled:cursor-wait disabled:opacity-70 disabled:hover:scale-100"
              >
                <KeyRound aria-hidden className="relative h-4 w-4" />
                <span className="relative">{busy ? forgotCopy.resettingLabel : forgotCopy.resetLabel}</span>
              </button>
              <button
                type="button"
                onClick={() => toMode('login')}
                suppressHydrationWarning
                className="mt-3 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full px-6 text-sm font-bold text-blue-400 ring-1 ring-blue-400/30 transition-all hover:bg-blue-400/10 hover:text-blue-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 active:scale-[0.99]"
              >
                <ArrowLeft aria-hidden className="h-4 w-4" />
                {forgotCopy.backLabel}
              </button>
            </form>
          )}

          {mode === 'forgot-done' && (
            <div className="py-4 text-center">
              <span className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-blue-400/10 ring-2 ring-blue-400/60 shadow-[0_0_40px_rgba(37,99,235,0.45)]">
                <KeyRound aria-hidden className="h-9 w-9 text-blue-400" />
              </span>
              <h2 className="mt-4 text-2xl font-extrabold text-white">{forgotCopy.successHeading}</h2>
              <p className="mx-auto mt-2 max-w-sm text-[15px] leading-relaxed text-white/60">
                {forgotCopy.successBody}
              </p>
              <button
                type="button"
                onClick={() => toMode('login')}
                suppressHydrationWarning
                className="mx-auto mt-6 flex min-h-[52px] items-center justify-center gap-2 rounded-full bg-blue px-8 text-[15px] font-bold text-white shadow-[0_8px_32px_rgba(31,58,147,0.45)] transition-all hover:scale-[1.01] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white active:scale-[0.99]"
              >
                <ArrowLeft aria-hidden className="h-4 w-4" />
                {forgotCopy.backLabel}
              </button>
            </div>
          )}
        </div>
      </div>
      {mode === 'login' && (
        <p className="mt-5 text-center text-sm font-semibold text-white/55">
          {switchCopy.registerPromptLabel}{' '}
          <Link
            href="/register"
            className="font-bold text-white underline decoration-blue-400/70 decoration-2 underline-offset-4 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
          >
            {switchCopy.registerLinkLabel}
          </Link>
        </p>
      )}
    </Reveal>
  )
}
