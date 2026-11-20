'use client'

/*
 * Profile password & security: rotate the password (current must match)
 * and swap the recovery question + answer (current password gates that
 * too, so a borrowed session alone can't steal recovery). Two sections,
 * two saves, one card — same gradient-border language as the rest of
 * the profile. Every word arrives via props — nothing hardcoded.
 */

import { useState } from 'react'
import type { FormEvent } from 'react'
import { Eye, EyeOff, KeyRound, ShieldCheck } from 'lucide-react'
import { Reveal } from '@/components/ui/reveal'
import { toast } from '@/components/ui/toaster'
import { authedFetch } from '@/components/lib/authed-fetch'

export interface ProfileSecurityCopy {
  heading: string
  body: string
  currentPasswordLabel: string
  currentPasswordPlaceholder: string
  newPasswordLabel: string
  newPasswordPlaceholder: string
  showPasswordLabel: string
  hidePasswordLabel: string
  passwordSaveLabel: string
  passwordSavingLabel: string
  passwordSavedTitle: string
  passwordSavedBody: string
  requiredLabel: string
  invalidCurrentLabel: string
  invalidNewLabel: string
  securityQuestionLabel: string
  securityAnswerLabel: string
  securityAnswerPlaceholder: string
  securitySaveLabel: string
  securitySavingLabel: string
  securitySavedTitle: string
  securitySavedBody: string
}

export interface SecurityQuestionOption {
  id: string
  question: string
}

export function ProfileSecurity({ questions, copy }: { questions: SecurityQuestionOption[]; copy: ProfileSecurityCopy }) {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [showCurrent, setShowCurrent] = useState(false)
  const [showNext, setShowNext] = useState(false)
  const [pwError, setPwError] = useState<string | null>(null)
  const [pwField, setPwField] = useState<'current' | 'next' | null>(null)
  const [busyPw, setBusyPw] = useState(false)

  const [questionId, setQuestionId] = useState(questions[0]?.id ?? '')
  const [answer, setAnswer] = useState('')
  const [secCurrent, setSecCurrent] = useState('')
  const [showSecCurrent, setShowSecCurrent] = useState(false)
  const [secError, setSecError] = useState<string | null>(null)
  const [secField, setSecField] = useState<'current' | 'answer' | null>(null)
  const [busySec, setBusySec] = useState(false)

  const field =
    'min-h-[52px] w-full rounded-2xl bg-white/[0.04] px-4 text-[15px] font-semibold text-white placeholder:font-normal placeholder:text-white/30 ring-1 ring-white/10 transition-all focus:bg-white/[0.06] focus:outline-none focus:ring-2 focus:ring-red'
  const label = 'mb-1.5 block text-[13px] font-extrabold uppercase tracking-[0.14em] text-white/55'
  const saveBtn =
    'mt-4 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-gradient-to-b from-red to-[#a31212] px-8 text-[15px] font-bold text-white shadow-[0_10px_36px_rgba(220,38,38,0.55)] transition-all hover:scale-[1.01] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white active:scale-[0.99] disabled:cursor-wait disabled:opacity-70 disabled:hover:scale-100'

  const passwordField = (id: string, value: string, shown: boolean, onToggle: () => void, onChange: (v: string) => void, placeholder: string, hasError: boolean, showLabel: string, hideLabel: string, hint: 'next' | 'done') => (
    <span className="relative block">
      <input
        id={id}
        type={shown ? 'text' : 'password'}
        autoComplete={id === 'profile-current' ? 'current-password' : 'new-password'}
        enterKeyHint={hint}
        suppressHydrationWarning
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-invalid={hasError}
        className={`${field} pr-14 ${hasError ? 'ring-red/70' : ''}`}
      />
      <button
        type="button"
        onClick={onToggle}
        suppressHydrationWarning
        aria-label={shown ? hideLabel : showLabel}
        aria-pressed={shown}
        className="absolute inset-y-0 right-1 flex w-12 items-center justify-center rounded-r-2xl text-white/45 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-95"
      >
        {shown ? <EyeOff aria-hidden className="h-5 w-5" /> : <Eye aria-hidden className="h-5 w-5" />}
      </button>
    </span>
  )

  const onSavePassword = async (e: FormEvent) => {
    e.preventDefault()
    if (busyPw) return
    if (!current) {
      setPwField('current')
      setPwError(copy.requiredLabel)
      return
    }
    if (next.length < 8) {
      setPwField('next')
      setPwError(copy.invalidNewLabel)
      return
    }
    setBusyPw(true)
    setPwError(null)
    setPwField(null)
    try {
      const res = await authedFetch('/api/profile/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword: current, newPassword: next }),
        session: true,
      })
      if (!res.ok) {
        const data = await res.json().catch(() => null)
        if (data?.code === 'wrong-current') {
          setPwField('current')
          setPwError(copy.invalidCurrentLabel)
        } else if (data?.code === 'weak') {
          setPwField('next')
          setPwError(copy.invalidNewLabel)
        } else {
          setPwField('current')
          setPwError(copy.requiredLabel)
        }
        return
      }
      setCurrent('')
      setNext('')
      toast.show({ title: copy.passwordSavedTitle, body: copy.passwordSavedBody, tone: 'success' })
    } finally {
      setBusyPw(false)
    }
  }

  const onSaveSecurity = async (e: FormEvent) => {
    e.preventDefault()
    if (busySec) return
    if (!secCurrent) {
      setSecField('current')
      setSecError(copy.requiredLabel)
      return
    }
    if (!answer.trim()) {
      setSecField('answer')
      setSecError(copy.requiredLabel)
      return
    }
    setBusySec(true)
    setSecError(null)
    setSecField(null)
    try {
      const res = await authedFetch('/api/profile/security', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword: secCurrent, securityQuestionId: questionId, securityAnswer: answer.trim() }),
        session: true,
      })
      if (!res.ok) {
        const data = await res.json().catch(() => null)
        if (data?.code === 'wrong-current') {
          setSecField('current')
          setSecError(copy.invalidCurrentLabel)
        } else {
          setSecField('current')
          setSecError(copy.requiredLabel)
        }
        return
      }
      setSecCurrent('')
      setAnswer('')
      toast.show({ title: copy.securitySavedTitle, body: copy.securitySavedBody, tone: 'success' })
    } finally {
      setBusySec(false)
    }
  }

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

          <form onSubmit={onSavePassword} noValidate className="mt-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block" htmlFor="profile-current">
                <span className={label}>{copy.currentPasswordLabel}</span>
                {passwordField('profile-current', current, showCurrent, () => setShowCurrent((v) => !v), setCurrent, copy.currentPasswordPlaceholder, pwField === 'current', copy.showPasswordLabel, copy.hidePasswordLabel, 'next')}
                {pwField === 'current' && pwError && <span className="mt-1.5 block text-[13px] font-bold text-red-300">{pwError}</span>}
              </label>
              <label className="block" htmlFor="profile-new">
                <span className={label}>{copy.newPasswordLabel}</span>
                {passwordField('profile-new', next, showNext, () => setShowNext((v) => !v), setNext, copy.newPasswordPlaceholder, pwField === 'next', copy.showPasswordLabel, copy.hidePasswordLabel, 'done')}
                {pwField === 'next' && pwError && <span className="mt-1.5 block text-[13px] font-bold text-red-300">{pwError}</span>}
              </label>
            </div>
            <button type="submit" disabled={busyPw} suppressHydrationWarning className={saveBtn}>
              <KeyRound aria-hidden className="h-4 w-4" />
              {busyPw ? copy.passwordSavingLabel : copy.passwordSaveLabel}
            </button>
          </form>

          <form onSubmit={onSaveSecurity} noValidate className="mt-5 border-t border-white/[0.07] pt-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block" htmlFor="profile-sec-current">
                <span className={label}>{copy.currentPasswordLabel}</span>
                {passwordField('profile-sec-current', secCurrent, showSecCurrent, () => setShowSecCurrent((v) => !v), setSecCurrent, copy.currentPasswordPlaceholder, secField === 'current', copy.showPasswordLabel, copy.hidePasswordLabel, 'next')}
                {secField === 'current' && secError && <span className="mt-1.5 block text-[13px] font-bold text-red-300">{secError}</span>}
              </label>
              <label className="block" htmlFor="profile-sec-question">
                <span className={label}>{copy.securityQuestionLabel}</span>
                <select
                  id="profile-sec-question"
                  value={questionId}
                  onChange={(e) => setQuestionId(e.target.value)}
                  suppressHydrationWarning
                  className={`${field} appearance-none`}
                >
                  {questions.map((q) => (
                    <option key={q.id} value={q.id} className="bg-[#0a1735]">
                      {q.question}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="mt-4 block" htmlFor="profile-sec-answer">
              <span className={label}>{copy.securityAnswerLabel}</span>
              <input
                id="profile-sec-answer"
                type="text"
                autoComplete="off"
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
                placeholder={copy.securityAnswerPlaceholder}
                aria-invalid={secField === 'answer'}
                suppressHydrationWarning
                className={`${field} ${secField === 'answer' ? 'ring-red/70' : ''}`}
              />
              {secField === 'answer' && secError && <span className="mt-1.5 block text-[13px] font-bold text-red-300">{secError}</span>}
            </label>
            <button type="submit" disabled={busySec} suppressHydrationWarning className={saveBtn}>
              <ShieldCheck aria-hidden className="h-4 w-4" />
              {busySec ? copy.securitySavingLabel : copy.securitySaveLabel}
            </button>
          </form>
        </div>
      </div>
    </Reveal>
  )
}
