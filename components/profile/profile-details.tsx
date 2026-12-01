'use client'

/*
 * Profile details: display name + email + tagline editor. Same card language
 * as the avatar picker — gradient border, red glow, gradient save pill.
 * Success merges into the `saif-me` tab cache and fires `saif-me-changed`
 * so the sidebar + mobile top bar repaint instantly, no reload.
 * Every word arrives via props — nothing hardcoded.
 */

import { useState } from 'react'
import { Reveal } from '@/components/ui/reveal'
import { toast } from '@/components/ui/toaster'
import { authedFetch } from '@/components/lib/authed-fetch'

export interface ProfileDetailsCopy {
  heading: string
  body: string
  usernameLabel: string
  usernamePlaceholder: string
  emailLabel: string
  emailPlaceholder: string
  emailHint: string
  emailInvalidLabel: string
  emailTakenLabel: string
  taglineLabel: string
  taglinePlaceholder: string
  saveLabel: string
  savingLabel: string
  savedTitle: string
  savedBody: string
  requiredLabel: string
  invalidLabel: string
}

export function ProfileDetails({
  initialUsername,
  initialEmail,
  initialTagline,
  copy,
}: {
  initialUsername: string
  initialEmail: string
  initialTagline: string
  copy: ProfileDetailsCopy
}) {
  const [username, setUsername] = useState(initialUsername)
  const [savedUsername, setSavedUsername] = useState(initialUsername)
  const [email, setEmail] = useState(initialEmail)
  const [savedEmail, setSavedEmail] = useState(initialEmail)
  const [tagline, setTagline] = useState(initialTagline)
  const [savedTagline, setSavedTagline] = useState(initialTagline)
  const [touched, setTouched] = useState(false)
  const [emailTaken, setEmailTaken] = useState(false)
  const [busy, setBusy] = useState(false)

  const trimmed = username.trim()
  const emailValue = email.trim()
  const emailValid = emailValue === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailValue)
  const nameError =
    touched && trimmed.length === 0 ? copy.requiredLabel : touched && /\s/.test(trimmed) ? copy.invalidLabel : null
  const emailError = emailTaken
    ? copy.emailTakenLabel
    : touched && !emailValid
      ? copy.emailInvalidLabel
      : null
  const dirty = trimmed !== savedUsername || emailValue !== savedEmail || tagline.trim() !== savedTagline
  const valid =
    trimmed.length > 0 &&
    trimmed.length <= 100 &&
    !/\s/.test(trimmed) &&
    emailValid &&
    emailValue.length <= 200 &&
    tagline.length <= 200

  const onSave = async () => {
    setTouched(true)
    if (!dirty || busy || !valid) return
    setBusy(true)
    try {
      const res = await authedFetch('/api/profile/details', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: trimmed, email: emailValue, tagline: tagline.trim() }),
        session: true,
      })
      if (res.status === 409) {
        const data = await res.json().catch(() => null)
        if (data?.code === 'email-taken') setEmailTaken(true)
        return
      }
      if (!res.ok) return
      const data = await res.json()
      setSavedUsername(data.username)
      setSavedEmail(data.email ?? '')
      setSavedTagline(data.tagline ?? '')
      setEmailTaken(false)
      try {
        // Merge identity into the tab cache + notify chrome (same tab).
        const raw = window.sessionStorage.getItem('saif-me')
        const cached = raw ? JSON.parse(raw) : {}
        window.sessionStorage.setItem(
          'saif-me',
          JSON.stringify({
            ...cached,
            username: data.username,
            email: data.email ?? '',
            tagline: data.tagline ?? '',
          }),
        )
        window.dispatchEvent(new Event('saif-me-changed'))
      } catch {
        // Private mode: chrome refetches on its own.
      }
      toast.show({ title: copy.savedTitle, body: copy.savedBody, tone: 'success' })
    } finally {
      setBusy(false)
    }
  }

  const field =
    'min-h-[52px] w-full rounded-2xl bg-white/[0.04] px-4 text-[15px] font-semibold text-white placeholder:text-white/30 ring-1 ring-white/10 transition-all focus:bg-white/[0.06] focus:outline-none focus:ring-2 focus:ring-red'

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
          <div className="mt-5 space-y-4">
            <div>
              <label htmlFor="profile-username" className="mb-1.5 block text-[13px] font-extrabold uppercase tracking-[0.14em] text-white/55">
                {copy.usernameLabel}
              </label>
              <input
                id="profile-username"
                type="text"
                value={username}
                maxLength={100}
                autoComplete="nickname"
                onChange={(e) => setUsername(e.target.value)}
                onBlur={() => setTouched(true)}
                placeholder={copy.usernamePlaceholder}
                aria-invalid={nameError !== null}
                suppressHydrationWarning
                className={`${field} ${nameError ? 'ring-red' : ''}`}
              />
              {nameError && <p className="mt-1.5 text-[13px] font-bold text-red-300">{nameError}</p>}
            </div>
            <div>
              <label htmlFor="profile-email" className="mb-1.5 block text-[13px] font-extrabold uppercase tracking-[0.14em] text-white/55">
                {copy.emailLabel}
              </label>
              <input
                id="profile-email"
                type="email"
                inputMode="email"
                value={email}
                maxLength={200}
                autoComplete="email"
                onChange={(e) => {
                  setEmail(e.target.value)
                  setEmailTaken(false)
                }}
                onBlur={() => setTouched(true)}
                placeholder={copy.emailPlaceholder}
                aria-invalid={emailError !== null}
                suppressHydrationWarning
                className={`${field} ${emailError ? 'ring-red' : ''}`}
              />
              {emailError ? (
                <p className="mt-1.5 text-[13px] font-bold text-red-300">{emailError}</p>
              ) : (
                <p className="mt-1.5 text-xs font-semibold text-white/35">{copy.emailHint}</p>
              )}
            </div>
            <div>
              <label htmlFor="profile-tagline" className="mb-1.5 block text-[13px] font-extrabold uppercase tracking-[0.14em] text-white/55">
                {copy.taglineLabel}
              </label>
              <input
                id="profile-tagline"
                type="text"
                value={tagline}
                maxLength={200}
                autoComplete="off"
                onChange={(e) => setTagline(e.target.value)}
                placeholder={copy.taglinePlaceholder}
                suppressHydrationWarning
                className={field}
              />
              <p aria-hidden className="mt-1.5 text-right text-xs font-semibold text-white/30">
                {tagline.length}/200
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onSave}
            disabled={!dirty || busy || !valid}
            suppressHydrationWarning
            className="mt-4 flex min-h-[52px] w-full items-center justify-center rounded-full bg-gradient-to-b from-red to-[#a31212] px-8 text-[15px] font-bold text-white shadow-[0_10px_36px_rgba(220,38,38,0.55)] transition-all hover:scale-[1.01] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:scale-100"
          >
            {busy ? copy.savingLabel : copy.saveLabel}
          </button>
        </div>
      </div>
    </Reveal>
  )
}
