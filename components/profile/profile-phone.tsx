'use client'

/*
 * Profile phone: change the login number with a fresh OTP.
 * Step 1 (edit) — new number + Send code (POST /api/otp/send refuses
 * taken numbers with a 409). Step 2 (code) — 6-digit code + Verify
 * (POST /api/profile/phone consumes it once and swaps the number).
 * The old number stays live until the swap succeeds.
 * Every word arrives via props — nothing hardcoded.
 */

import { useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowLeft, RotateCcw, Send, ShieldCheck } from 'lucide-react'
import { Reveal } from '@/components/ui/reveal'
import { toast } from '@/components/ui/toaster'
import { authedFetch } from '@/components/lib/authed-fetch'

export interface ProfilePhoneCopy {
  heading: string
  body: string
  currentPhoneLabel: string
  newPhoneLabel: string
  newPhonePlaceholder: string
  sendCodeLabel: string
  sendingCodeLabel: string
  codeLabel: string
  codePlaceholder: string
  sentToLabel: string
  verifyLabel: string
  verifyingLabel: string
  resendLabel: string
  resentLabel: string
  backLabel: string
  slowDownLabel: string
  requiredLabel: string
  invalidPhoneLabel: string
  invalidCodeLabel: string
  expiredCodeLabel: string
  takenLabel: string
  savedTitle: string
  savedBody: string
}

type Step = 'edit' | 'code'

export function ProfilePhone({ currentPhone, copy }: { currentPhone: string; copy: ProfilePhoneCopy }) {
  const [saved, setSaved] = useState(currentPhone)
  const [step, setStep] = useState<Step>('edit')
  const [phone, setPhone] = useState('')
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [taken, setTaken] = useState(false)
  const [resent, setResent] = useState(false)
  const [busy, setBusy] = useState(false)

  // +91 is fixed (single-country venue): keep digits only, cap at 10.
  const onPhoneChange = (value: string) => {
    setPhone(value.replace(/\D/g, '').slice(0, 10))
  }

  const onSend = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    const digits = phone.replace(/\D/g, '')
    if (!digits) {
      setError(copy.requiredLabel)
      return
    }
    if (digits.length < 10) {
      setError(copy.invalidPhoneLabel)
      return
    }
    setBusy(true)
    setError(null)
    setTaken(false)
    try {
      const res = await authedFetch('/api/otp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: digits }),
      })
      if (res.status === 409) {
        setTaken(true)
        return
      }
      if (res.status === 429) {
        setError(copy.slowDownLabel)
        return
      }
      if (!res.ok) {
        setError(copy.invalidPhoneLabel)
        return
      }
      setResent(false)
      setCode('')
      setStep('code')
    } finally {
      setBusy(false)
    }
  }

  const onVerify = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    if (code.replace(/\D/g, '').length !== 6) {
      setError(copy.invalidCodeLabel)
      return
    }
    setBusy(true)
    setError(null)
    try {
      const res = await authedFetch('/api/profile/phone', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: phone.replace(/\D/g, ''), otp: code.trim() }),
        session: true,
      })
      if (res.status === 409) {
        setTaken(true)
        setStep('edit')
        return
      }
      if (res.status === 429) {
        setError(copy.slowDownLabel)
        return
      }
      if (!res.ok) {
        const data = await res.json().catch(() => null)
        setError(data?.code === 'expired' || data?.code === 'no-otp' ? copy.expiredCodeLabel : copy.invalidCodeLabel)
        return
      }
      const data = await res.json()
      setSaved(data.phone)
      setPhone('')
      setCode('')
      setStep('edit')
      toast.show({ title: copy.savedTitle, body: copy.savedBody, tone: 'success' })
    } finally {
      setBusy(false)
    }
  }

  const onResend = async () => {
    if (busy) return
    setBusy(true)
    try {
      const res = await authedFetch('/api/otp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: phone.replace(/\D/g, '') }),
      })
      if (res.status === 409) {
        setTaken(true)
        setStep('edit')
        return
      }
      if (res.status === 429) {
        setError(copy.slowDownLabel)
        return
      }
      if (!res.ok) return
      setResent(true)
      setError(null)
    } finally {
      setBusy(false)
    }
  }

  const field =
    'min-h-[52px] w-full rounded-2xl bg-white/[0.04] px-4 text-[15px] font-semibold text-white placeholder:font-normal placeholder:text-white/30 ring-1 ring-white/10 transition-all focus:bg-white/[0.06] focus:outline-none focus:ring-2 focus:ring-red'

  return (
    <Reveal>
      <div className="rounded-[26px] bg-gradient-to-br from-blue/60 via-white/10 to-red/60 p-[1.5px] shadow-[0_20px_80px_rgba(31,58,147,0.45),0_0_60px_rgba(220,38,38,0.12)] ring-1 ring-white/10">
        <div className="relative overflow-hidden rounded-[24px] bg-[#0a1735]/90 p-5 backdrop-blur md:p-7">
          <span
            aria-hidden
            className="pointer-events-none absolute inset-x-8 top-0 h-[2px] rounded-full bg-gradient-to-r from-transparent via-red/70 to-transparent"
          />
          <h2 className="text-xl font-extrabold tracking-tight text-white">{copy.heading}</h2>
          <p className="mt-1 text-sm text-white/60">{copy.body}</p>

          <p className="mt-5 rounded-2xl bg-white/[0.04] px-4 py-3 ring-1 ring-white/10">
            <span className="block text-[12px] font-extrabold uppercase tracking-[0.14em] text-white/45">
              {copy.currentPhoneLabel}
            </span>
            <span className="mt-0.5 block text-[15px] font-extrabold tracking-wide text-white">{saved}</span>
          </p>

          {taken && (
            <p role="alert" className="mt-4 rounded-2xl bg-red/10 px-4 py-3 text-sm font-bold text-red-200 ring-1 ring-red/40">
              {copy.takenLabel}
            </p>
          )}

          {step === 'edit' ? (
            <form onSubmit={onSend} noValidate className="mt-4">
              <label className="block" htmlFor="profile-new-phone">
                <span className="mb-1.5 block text-[13px] font-extrabold uppercase tracking-[0.14em] text-white/55">
                  {copy.newPhoneLabel}
                </span>
                <span className="relative block">
                  <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 flex items-center gap-2 pl-4 text-[15px] font-bold text-white/60">
                    +91
                    <span aria-hidden className="h-6 w-px bg-white/15" />
                  </span>
                  <input
                    id="profile-new-phone"
                    type="tel"
                    autoComplete="tel"
                    inputMode="numeric"
                    enterKeyHint="next"
                    maxLength={10}
                    value={phone}
                    onChange={(e) => onPhoneChange(e.target.value)}
                    placeholder={copy.newPhonePlaceholder}
                    aria-invalid={error !== null}
                    suppressHydrationWarning
                    className={`${field} pl-[4.5rem] ${error ? 'ring-red/70' : ''}`}
                  />
                </span>
              </label>
              {error && (
                <p role="alert" className="mt-1.5 text-[13px] font-bold text-red-300">
                  {error}
                </p>
              )}
              <button
                type="submit"
                disabled={busy}
                suppressHydrationWarning
                className="mt-4 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-gradient-to-b from-red to-[#a31212] px-8 text-[15px] font-bold text-white shadow-[0_10px_36px_rgba(220,38,38,0.55)] transition-all hover:scale-[1.01] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white active:scale-[0.99] disabled:cursor-wait disabled:opacity-70 disabled:hover:scale-100"
              >
                <Send aria-hidden className="h-4 w-4" />
                {busy ? copy.sendingCodeLabel : copy.sendCodeLabel}
              </button>
            </form>
          ) : (
            <form onSubmit={onVerify} noValidate className="mt-4">
              <p className="mb-3 text-sm font-semibold text-white/55">
                {copy.sentToLabel} <span className="font-extrabold text-white">+91 {phone}</span>
              </p>
              <label className="block" htmlFor="profile-phone-code">
                <span className="mb-1.5 block text-[13px] font-extrabold uppercase tracking-[0.14em] text-white/55">
                  {copy.codeLabel}
                </span>
                <input
                  id="profile-phone-code"
                  type="text"
                  autoComplete="one-time-code"
                  inputMode="numeric"
                  enterKeyHint="go"
                  maxLength={6}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder={copy.codePlaceholder}
                  aria-invalid={error !== null}
                  suppressHydrationWarning
                  className={`${field} text-center text-xl tracking-[0.4em] ${error ? 'ring-red/70' : ''}`}
                />
              </label>
              {error && (
                <p role="alert" className="mt-1.5 text-[13px] font-bold text-red-300">
                  {error}
                </p>
              )}
              {resent && <p className="mt-3 text-sm font-bold text-white/60">{copy.resentLabel}</p>}
              <button
                type="submit"
                disabled={busy}
                suppressHydrationWarning
                className="mt-4 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-gradient-to-b from-red to-[#a31212] px-8 text-[15px] font-bold text-white shadow-[0_10px_36px_rgba(220,38,38,0.55)] transition-all hover:scale-[1.01] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white active:scale-[0.99] disabled:cursor-wait disabled:opacity-70 disabled:hover:scale-100"
              >
                <ShieldCheck aria-hidden className="h-4 w-4" />
                {busy ? copy.verifyingLabel : copy.verifyLabel}
              </button>
              <div className="mt-3 flex gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setStep('edit')
                    setError(null)
                    setCode('')
                  }}
                  suppressHydrationWarning
                  className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-full px-6 text-sm font-bold text-white/70 ring-1 ring-white/15 transition-all hover:bg-white/[0.05] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-[0.99]"
                >
                  <ArrowLeft aria-hidden className="h-4 w-4" />
                  {copy.backLabel}
                </button>
                <button
                  type="button"
                  onClick={onResend}
                  disabled={busy}
                  suppressHydrationWarning
                  className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-full px-6 text-sm font-bold text-white/70 ring-1 ring-white/15 transition-all hover:bg-white/[0.05] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-[0.99] disabled:opacity-70"
                >
                  <RotateCcw aria-hidden className="h-4 w-4" />
                  {copy.resendLabel}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </Reveal>
  )
}
