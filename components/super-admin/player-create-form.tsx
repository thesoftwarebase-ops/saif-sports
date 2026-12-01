'use client'

import { useState } from 'react'
import type { FormEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Loader2, UserPlus } from 'lucide-react'
import { authedFetch } from '@/components/lib/authed-fetch'
import { toast } from '@/components/ui/toaster'

export interface PlayerCreateCopy {
  backLabel: string
  heading: string
  body: string
  createLabel: string
  creatingLabel: string
  createdTitle: string
  createdBody: string
  invalidLabel: string
  duplicateLabel: string
  failedLabel: string
  nameLabel: string
  namePlaceholder: string
  phoneLabel: string
  phonePlaceholder: string
  emailLabel: string
  emailPlaceholder: string
  taglineLabel: string
  taglinePlaceholder: string
  passwordLabel: string
  passwordHint: string
}

const field =
  'min-h-[50px] w-full rounded-xl bg-black/30 px-3.5 text-[14px] font-bold text-white ring-1 ring-white/10 transition-all placeholder:font-normal placeholder:text-white/25 focus:bg-black/40 focus:outline-none focus:ring-2 focus:ring-red aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-red'
const label = 'mb-1.5 block text-[11px] font-extrabold uppercase tracking-[0.12em] text-white/50'

export function PlayerCreateForm({
  copy,
  initialName = '',
  initialPhone = '',
}: {
  copy: PlayerCreateCopy
  initialName?: string
  initialPhone?: string
}) {
  const router = useRouter()
  const [name, setName] = useState(initialName)
  const [phone, setPhone] = useState(initialPhone)
  const [email, setEmail] = useState('')
  const [tagline, setTagline] = useState('')
  const [password, setPassword] = useState('')
  const [bad, setBad] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    setError('')
    const digits = phone.replace(/\D/g, '')
    if (!name.trim() || digits.length < 10 || digits.length > 15 || password.length < 8) {
      setBad(true)
      return
    }
    setBad(false)
    setBusy(true)
    try {
      const res = await authedFetch('/api/super-admin/players', {
        method: 'POST',
        session: true,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: name.trim(),
          phone: phone.trim(),
          email: email.trim() || undefined,
          tagline: tagline.trim(),
          password,
        }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || typeof data?.phone !== 'string') {
        setError(
          data?.code === 'duplicate'
            ? copy.duplicateLabel
            : data?.code === 'invalid'
              ? copy.invalidLabel
              : copy.failedLabel,
        )
        return
      }
      toast.show({ title: copy.createdTitle, body: copy.createdBody, tone: 'success' })
      router.push(`/super-admin/players/${encodeURIComponent(data.phone)}`)
    } catch {
      setError(copy.failedLabel)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <Link
        href="/super-admin/players"
        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-2 text-[12px] font-extrabold text-white/45 transition-colors hover:text-white"
      >
        <ArrowLeft aria-hidden className="h-4 w-4" />
        {copy.backLabel}
      </Link>

      <section className="rounded-[26px] border border-white/[0.08] bg-gradient-to-br from-white/[0.04] via-white/[0.02] to-blue/[0.06] p-5 ring-1 ring-white/[0.03] md:p-7">
        <div className="flex items-start gap-3">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue/15 text-blue-100 ring-1 ring-blue/30">
            <UserPlus aria-hidden className="h-6 w-6" />
          </span>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-white md:text-3xl">{copy.heading}</h1>
            <p className="mt-1 text-[13px] leading-relaxed text-white/55">{copy.body}</p>
          </div>
        </div>

        <form onSubmit={submit} noValidate className="mt-5 grid gap-3 sm:grid-cols-2">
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
              aria-invalid={bad && phone.replace(/\D/g, '').length < 10}
              className={field}
            />
          </label>
          <label className="block">
            <span className={label}>{copy.emailLabel}</span>
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder={copy.emailPlaceholder}
              autoComplete="email"
              className={field}
            />
          </label>
          <label className="block">
            <span className={label}>{copy.taglineLabel}</span>
            <input
              value={tagline}
              onChange={(event) => setTagline(event.target.value)}
              placeholder={copy.taglinePlaceholder}
              autoComplete="off"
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
              placeholder="At least 8 characters"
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
          {error && (
            <p role="alert" className="rounded-xl bg-red/10 px-3.5 py-2.5 text-[12px] font-bold text-red-200 ring-1 ring-red/30 sm:col-span-2">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-red px-5 text-[13px] font-black text-white shadow-[0_8px_28px_rgba(220,38,38,0.4)] transition-all hover:brightness-110 active:scale-[0.99] disabled:opacity-60 sm:col-span-2 sm:justify-self-start sm:min-w-[200px]"
          >
            {busy ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : <UserPlus aria-hidden className="h-4 w-4" />}
            {busy ? copy.creatingLabel : copy.createLabel}
          </button>
        </form>
      </section>
    </div>
  )
}
