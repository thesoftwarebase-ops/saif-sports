'use client'

/*
 * Register form: stepped player signup. One self-contained component owns
 * capture, OTP send, verification + creation, and outcome:
 *
 *   1. Details — username / phone / password / tagline / security Q+A,
 *                labels + placeholders from the mock, 48px+ targets.
 *   2. OTP — code entry, single "Verify & create account" submit that
 *            verifies inline and creates the player (server consumes the
 *            code exactly once). Resend + Back included.
 *   3. Done — success panel; session cookies are already set, so the
 *             player is signed in with nothing further to do.
 *
 * Server re-validates everything (client checks are courtesy only).
 * Every word arrives via props from `data/site.js` — nothing hardcoded.
 */

import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Eye, EyeOff, RotateCcw, Send, ShieldCheck } from 'lucide-react'
import { Reveal } from '@/components/ui/reveal'
import { toast } from '@/components/ui/toaster'
import { authedFetch } from '@/components/lib/authed-fetch'

export interface RegisterStepsCopy {
  detailsLabel: string
  otpLabel: string
  doneLabel: string
}

export interface RegisterFormCopy {
  usernameLabel: string
  usernamePlaceholder: string
  phoneLabel: string
  phonePlaceholder: string
  emailLabel: string
  emailPlaceholder: string
  emailHint: string
  passwordLabel: string
  passwordPlaceholder: string
  passwordHint: string
  showPasswordLabel: string
  hidePasswordLabel: string
  taglineLabel: string
  taglinePlaceholder: string
  securityQuestionLabel: string
  securityAnswerLabel: string
  securityAnswerPlaceholder: string
  continueLabel: string
  sendingLabel: string
  backLabel: string
  invalidUsernameLabel: string
  invalidPhoneLabel: string
  invalidEmailLabel: string
  invalidPasswordLabel: string
  requiredLabel: string
}

export interface RegisterOtpCopy {
  heading: string
  body: string
  codeLabel: string
  codePlaceholder: string
  verifyLabel: string
  verifyingLabel: string
  resendLabel: string
  resentLabel: string
  invalidLabel: string
  expiredLabel: string
}

export interface RegisterOutcomeCopy {
  successHeading: string
  successBody: string
  failureHeading: string
  failureBody: string
  slowDownLabel: string
  takenLabel: string
  emailTakenLabel: string
  redirectLabel: string
}

export interface RegisterSwitchCopy {
  loginPromptLabel: string
  loginLinkLabel: string
}

export interface SecurityQuestionOption {
  id: string
  question: string
}

type Step = 'details' | 'otp' | 'done'
type Status = 'idle' | 'sending' | 'failure' | 'slow-down'

function inputClass(hasError: boolean) {
  return `min-h-[52px] w-full rounded-2xl bg-white/[0.04] px-4 text-[15px] font-semibold text-white placeholder:font-normal placeholder:text-white/30 ring-1 transition-all focus-visible:outline-none focus-visible:ring-2 ${
    hasError
      ? 'ring-blue-400/70 focus-visible:ring-blue-400 focus-visible:shadow-[0_0_0_4px_rgba(37,99,235,0.2)]'
      : 'ring-white/12 hover:ring-white/25 focus-visible:ring-blue-400 focus-visible:shadow-[0_0_0_4px_rgba(37,99,235,0.18)] focus-visible:bg-white/[0.06]'
  }`
}

function labelClass() {
  return 'mb-1.5 block text-[13px] font-extrabold uppercase tracking-[0.14em] text-white/55'
}

function errorClass() {
  return 'mt-1.5 block text-[13px] font-bold text-blue-400'
}

export function RegisterForm({
  steps,
  form,
  otpCopy,
  outcome,
  switchCopy,
  questions,
}: {
  steps: RegisterStepsCopy
  form: RegisterFormCopy
  otpCopy: RegisterOtpCopy
  outcome: RegisterOutcomeCopy
  switchCopy: RegisterSwitchCopy
  questions: SecurityQuestionOption[]
}) {
  const router = useRouter()
  const [step, setStep] = useState<Step>('details')
  const [username, setUsername] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)

  // +91 is fixed (single-country venue): keep digits only, drop any
  // pasted prefix/zero, cap at 10. Server re-normalizes to E.164 anyway.
  const onPhoneChange = (value: string) => {
    let digits = value.replace(/\D/g, '')
    if (digits.length > 10 && digits.startsWith('91')) digits = digits.slice(2)
    else if (digits.length > 10 && digits.startsWith('0')) digits = digits.slice(1)
    setPhone(digits.slice(0, 10))
  }
  const [tagline, setTagline] = useState('')
  const [questionId, setQuestionId] = useState(questions[0]?.id ?? '')
  const [answer, setAnswer] = useState('')
  const [code, setCode] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [status, setStatus] = useState<Status>('idle')
  const [otpError, setOtpError] = useState<string | null>(null)
  const [resent, setResent] = useState(false)
  // Taken phone: account already exists — banner with a straight road to login.
  const [taken, setTaken] = useState(false)

  const busy = status === 'sending'

  // Signed in already (cookies set) — take the player to their dashboard.
  useEffect(() => {
    if (step !== 'done') return
    const t = setTimeout(() => router.push('/dashboard'), 1200)
    return () => clearTimeout(t)
  }, [step, router])

  const validateDetails = () => {
    const next: Record<string, string> = {}
    if (!username.trim()) next.username = form.requiredLabel
    else if (/\s/.test(username.trim())) next.username = form.invalidUsernameLabel
    if (!phone.trim()) next.phone = form.requiredLabel
    else if (phone.replace(/\D/g, '').length < 10) next.phone = form.invalidPhoneLabel
    const emailValue = email.trim()
    if (emailValue && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailValue)) next.email = form.invalidEmailLabel
    if (!password) next.password = form.requiredLabel
    else if (password.length < 8) next.password = form.invalidPasswordLabel
    if (!questionId) next.questionId = form.requiredLabel
    if (!answer.trim()) next.answer = form.requiredLabel
    setErrors(next)
    return Object.keys(next).length === 0
  }

  const onContinue = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    if (!validateDetails()) return
    setStatus('sending')
    setOtpError(null)
    setTaken(false)
    try {
      const res = await authedFetch('/api/otp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: phone.trim() }),
      })
      if (res.status === 429) {
        setStatus('slow-down')
        return
      }
      if (res.status === 409) {
        setStatus('idle')
        setTaken(true)
        return
      }
      if (!res.ok) {
        const data = await res.json().catch(() => null)
        if (data?.code === 'invalid') {
          setErrors({ phone: form.invalidPhoneLabel })
          setStatus('idle')
          return
        }
        setStatus('failure')
        return
      }
      setStatus('idle')
      setResent(false)
      setStep('otp')
    } catch {
      setStatus('failure')
    }
  }

  const onVerify = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    if (code.replace(/\D/g, '').length !== 6) {
      setOtpError(otpCopy.invalidLabel)
      return
    }
    setStatus('sending')
    setOtpError(null)
    setTaken(false)
    try {
      const res = await authedFetch('/api/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: username.trim(),
          phone: phone.trim(),
          email: email.trim(),
          password,
          tagline: tagline.trim(),
          securityQuestionId: questionId,
          securityAnswer: answer.trim(),
          otp: code.trim(),
        }),
      })
      if (res.status === 429) {
        setStatus('slow-down')
        return
      }
      if (res.status === 409) {
        const data = await res.json().catch(() => null)
        setStatus('idle')
        setStep('details')
        if (data?.code === 'email-taken') {
          setErrors({ email: outcome.emailTakenLabel })
          return
        }
        setTaken(true)
        return
      }
      if (!res.ok) {
        const data = await res.json().catch(() => null)
        if (data?.code === 'expired' || data?.code === 'no-otp') {
          setOtpError(otpCopy.expiredLabel)
        } else if (data?.code === 'invalid' && Array.isArray(data?.issues)) {
          setOtpError(data.issues.includes('securityQuestionId') ? form.requiredLabel : otpCopy.invalidLabel)
        } else if (data?.code === 'invalid') {
          setOtpError(otpCopy.invalidLabel)
        } else {
          setStatus('failure')
          return
        }
        setStatus('idle')
        return
      }
      setStatus('idle')
      setStep('done')
      toast.show({ title: outcome.successHeading, body: outcome.successBody, tone: 'success' })
    } catch {
      setStatus('failure')
    }
  }

  const onResend = async () => {
    if (busy) return
    setStatus('sending')
    try {
      const res = await authedFetch('/api/otp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: phone.trim() }),
      })
      if (res.status === 429) {
        setStatus('slow-down')
        return
      }
      if (!res.ok) {
        setStatus('failure')
        return
      }
      setStatus('idle')
      setResent(true)
      setOtpError(null)
    } catch {
      setStatus('failure')
    }
  }

  const stepIndex = step === 'details' ? 0 : step === 'otp' ? 1 : 2
  const stepLabels = [steps.detailsLabel, steps.otpLabel, steps.doneLabel]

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
          {taken && step === 'details' && (
            <p
              role="alert"
              className="mb-6 rounded-2xl bg-blue-400/10 px-4 py-3.5 text-sm font-bold leading-relaxed text-blue-100 ring-1 ring-blue-400/40"
            >
              {outcome.takenLabel}{' '}
              <Link
                href="/login"
                className="underline decoration-blue-400/70 decoration-2 underline-offset-4 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
              >
                {switchCopy.loginLinkLabel}
              </Link>
            </p>
          )}
          <ol aria-label="progress" className="mb-6 flex items-center gap-2">            {stepLabels.map((label, i) => (
              <li key={label} className="flex flex-1 items-center gap-2 last:flex-none">
                <span
                  aria-hidden
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[13px] font-extrabold ring-1 ${
                    i < stepIndex
                      ? 'bg-blue text-white ring-blue shadow-[0_0_14px_rgba(31,58,147,0.5)]'
                      : i === stepIndex
                        ? 'bg-blue-400/15 text-white ring-blue-400/60 shadow-[0_0_14px_rgba(37,99,235,0.35)]'
                        : 'bg-white/[0.04] text-white/40 ring-white/12'
                  }`}
                >
                  {i + 1}
                </span>
                <span className={`hidden text-[13px] font-bold sm:block ${i === stepIndex ? 'text-white' : 'text-white/40'}`}>
                  {label}
                </span>
                {i < stepLabels.length - 1 && (
                  <span
                    aria-hidden
                    className={`h-[2px] flex-1 rounded-full ${
                      i < stepIndex
                        ? 'bg-gradient-to-r from-blue-400/80 to-blue-400/20'
                        : 'bg-white/10'
                    }`}
                  />
                )}
              </li>
            ))}
          </ol>

          {step === 'done' ? (
            <div className="py-4 text-center">
              <span className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-blue-400/10 ring-2 ring-blue-400/60 shadow-[0_0_40px_rgba(37,99,235,0.45)]">
                <ShieldCheck aria-hidden className="h-9 w-9 text-blue-400" />
              </span>
              <h2 className="mt-4 text-2xl font-extrabold text-white">{outcome.successHeading}</h2>
              <p className="mx-auto mt-2 max-w-sm text-[15px] leading-relaxed text-white/60">
                {outcome.successBody}
              </p>
              <p className="mt-4 text-sm font-bold text-white/45">{outcome.redirectLabel}</p>
            </div>
          ) : step === 'details' ? (
            <form onSubmit={onContinue} noValidate>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className={labelClass()}>{form.usernameLabel}</span>
                  <input
                    type="text"
                    name="username"
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder={form.usernamePlaceholder}
                    aria-invalid={Boolean(errors.username)}
                    suppressHydrationWarning
                    className={inputClass(Boolean(errors.username))}
                  />
                  {errors.username && <span className={errorClass()}>{errors.username}</span>}
                </label>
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
                <label className="block sm:col-span-2">
                  <span className={labelClass()}>{form.emailLabel}</span>
                  <input
                    type="email"
                    name="email"
                    autoComplete="email"
                    inputMode="email"
                    enterKeyHint="next"
                    suppressHydrationWarning
                    maxLength={200}
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value)
                      setErrors((current) => {
                        if (!current.email) return current
                        const next = { ...current }
                        delete next.email
                        return next
                      })
                    }}
                    placeholder={form.emailPlaceholder}
                    aria-invalid={Boolean(errors.email)}
                    className={inputClass(Boolean(errors.email))}
                  />
                  {errors.email ? (
                    <span className={errorClass()}>{errors.email}</span>
                  ) : (
                    <span className="mt-1.5 block text-[13px] text-white/40">{form.emailHint}</span>
                  )}
                </label>
              </div>
              <div className="mt-5 grid gap-4 border-t border-white/[0.07] pt-5 sm:grid-cols-2">
                <label className="block">
                  <span className={labelClass()}>{form.passwordLabel}</span>
                  <span className="relative block">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      name="password"
                      autoComplete="new-password"
                      suppressHydrationWarning
                      enterKeyHint="next"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={form.passwordPlaceholder}
                      aria-invalid={Boolean(errors.password)}
                      className={`${inputClass(Boolean(errors.password))} pr-14`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      suppressHydrationWarning
                      aria-label={showPassword ? form.hidePasswordLabel : form.showPasswordLabel}
                      aria-pressed={showPassword}
                      className="absolute inset-y-0 right-1 flex w-12 items-center justify-center rounded-r-2xl text-white/45 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 active:scale-95"
                    >
                      {showPassword ? (
                        <EyeOff aria-hidden className="h-5 w-5" />
                      ) : (
                        <Eye aria-hidden className="h-5 w-5" />
                      )}
                    </button>
                  </span>
                  {errors.password ? (
                    <span className={errorClass()}>{errors.password}</span>
                  ) : (
                    <span className="mt-1.5 block text-[13px] text-white/40">{form.passwordHint}</span>
                  )}
                </label>
                <label className="block">
                  <span className={labelClass()}>{form.taglineLabel}</span>
                  <input
                    type="text"
                    name="tagline"
                    suppressHydrationWarning
                    value={tagline}
                    onChange={(e) => setTagline(e.target.value)}
                    placeholder={form.taglinePlaceholder}
                    className={inputClass(false)}
                  />
                </label>
              </div>
              <div className="mt-5 grid gap-4 border-t border-white/[0.07] pt-5 sm:grid-cols-2">
                <label className="block">
                  <span className={labelClass()}>{form.securityQuestionLabel}</span>
                  <select
                    name="securityQuestionId"
                    suppressHydrationWarning
                    value={questionId}
                    onChange={(e) => setQuestionId(e.target.value)}
                    aria-invalid={Boolean(errors.questionId)}
                    className={`${inputClass(Boolean(errors.questionId))} appearance-none`}
                  >
                    {questions.map((q) => (
                      <option key={q.id} value={q.id} className="bg-card">
                        {q.question}
                      </option>
                    ))}
                  </select>
                  {errors.questionId && <span className={errorClass()}>{errors.questionId}</span>}
                </label>
                <label className="block">
                  <span className={labelClass()}>{form.securityAnswerLabel}</span>
                  <input
                    type="text"
                    name="securityAnswer"
                    autoComplete="off"
                    suppressHydrationWarning
                    value={answer}
                    onChange={(e) => setAnswer(e.target.value)}
                    placeholder={form.securityAnswerPlaceholder}
                    aria-invalid={Boolean(errors.answer)}
                    className={inputClass(Boolean(errors.answer))}
                  />
                  {errors.answer && <span className={errorClass()}>{errors.answer}</span>}
                </label>
              </div>

              {(status === 'failure' || status === 'slow-down') && (
                <p role="alert" className="mt-4 rounded-2xl bg-blue-400/10 px-4 py-3 text-sm font-bold text-blue-200 ring-1 ring-blue-400/40">
                  {status === 'slow-down' ? outcome.slowDownLabel : outcome.failureBody}
                </p>
              )}

              <button
                type="submit"
                disabled={busy}
                suppressHydrationWarning
                className="group relative mt-6 flex min-h-[52px] w-full items-center justify-center gap-2 overflow-hidden rounded-full bg-blue px-8 text-[15px] font-bold text-white shadow-[0_10px_36px_rgba(31,58,147,0.5)] transition-all hover:scale-[1.01] hover:shadow-[0_10px_44px_rgba(37,99,235,0.55)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white active:scale-[0.99] disabled:cursor-wait disabled:opacity-70 disabled:hover:scale-100"
              >
                <span
                  aria-hidden
                  className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/25 to-transparent transition-transform duration-700 group-hover:translate-x-full"
                />
                <Send aria-hidden className="relative h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                <span className="relative">{busy ? form.sendingLabel : form.continueLabel}</span>
              </button>
            </form>
          ) : (
            <form onSubmit={onVerify} noValidate>
              <h2 className="text-2xl font-extrabold text-white">{otpCopy.heading}</h2>
              <p className="mt-2 text-[15px] leading-relaxed text-white/60">{otpCopy.body}</p>
              <label className="mt-5 block">
                <span className={labelClass()}>{otpCopy.codeLabel}</span>
                <input
                  type="text"
                  name="otp"
                  autoComplete="one-time-code"
                  inputMode="numeric"
                  enterKeyHint="go"
                  suppressHydrationWarning
                  maxLength={6}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder={otpCopy.codePlaceholder}
                  aria-invalid={Boolean(otpError)}
                  className={`${inputClass(Boolean(otpError))} text-center text-xl tracking-[0.4em]`}
                />
                {otpError && (
                  <span role="alert" className={errorClass()}>
                    {otpError}
                  </span>
                )}
              </label>
              {resent && (
                <p className="mt-3 text-sm font-bold text-white/60">{otpCopy.resentLabel}</p>
              )}
              {(status === 'failure' || status === 'slow-down') && (
                <p role="alert" className="mt-4 rounded-2xl bg-blue-400/10 px-4 py-3 text-sm font-bold text-blue-200 ring-1 ring-blue-400/40">
                  {status === 'slow-down' ? outcome.slowDownLabel : outcome.failureBody}
                </p>
              )}
              <button
                type="submit"
                disabled={busy}
                suppressHydrationWarning
                className="group relative mt-6 flex min-h-[52px] w-full items-center justify-center gap-2 overflow-hidden rounded-full bg-blue px-8 text-[15px] font-bold text-white shadow-[0_10px_36px_rgba(31,58,147,0.5)] transition-all hover:scale-[1.01] hover:shadow-[0_10px_44px_rgba(37,99,235,0.55)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white active:scale-[0.99] disabled:cursor-wait disabled:opacity-70 disabled:hover:scale-100"
              >
                <span
                  aria-hidden
                  className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/25 to-transparent transition-transform duration-700 group-hover:translate-x-full"
                />
                <ShieldCheck aria-hidden className="relative h-4 w-4" />
                <span className="relative">{busy ? otpCopy.verifyingLabel : otpCopy.verifyLabel}</span>
              </button>
              <div className="mt-3 flex gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setStep('details')
                    setOtpError(null)
                    setStatus('idle')
                  }}
                  suppressHydrationWarning
                  className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-full px-6 text-sm font-bold text-blue-400 ring-1 ring-blue-400/30 transition-all hover:bg-blue-400/10 hover:text-blue-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 active:scale-[0.99]"
                >
                  <ArrowLeft aria-hidden className="h-4 w-4" />
                  {form.backLabel}
                </button>
                <button
                  type="button"
                  onClick={onResend}
                  disabled={busy}
                  suppressHydrationWarning
                  className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-full px-6 text-sm font-bold text-blue-400 ring-1 ring-blue-400/30 transition-all hover:bg-blue-400/10 hover:text-blue-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 active:scale-[0.99] disabled:opacity-70"
                >
                  <RotateCcw aria-hidden className="h-4 w-4" />
                  {otpCopy.resendLabel}
                </button>
              </div>
            </form>
          )}
          {step !== 'done' && (
            <p className="mt-5 text-center text-sm font-semibold text-white/55">
              {switchCopy.loginPromptLabel}{' '}
              <Link
                href="/login"
                className="font-bold text-white underline decoration-blue-400/70 decoration-2 underline-offset-4 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
              >
                {switchCopy.loginLinkLabel}
              </Link>
            </p>
          )}
        </div>
      </div>
    </Reveal>
  )
}
