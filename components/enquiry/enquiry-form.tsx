'use client'

/*
 * Enquiry form: the load-bearing piece of the page. One self-contained
 * component owns capture, validation, submission, and outcome:
 *
 *   1. Fields — name / email / phone / question, labels + placeholders
 *               from the mock, 48px+ targets, autocomplete + inputmode.
 *   2. Validate — required everywhere, email shape, 10-digit phone;
 *                 messages from the mock, shown per field.
 *   3. Submit — POST /api/enquiries; sending / success / failure /
 *               slow-down states, all worded by the mock.
 *
 * Server re-validates everything (client checks are courtesy only).
 * Every word arrives via props from `data/site.js` — nothing hardcoded.
 */

import { useState } from 'react'
import type { FormEvent } from 'react'
import { Send } from 'lucide-react'
import { Reveal } from '@/components/ui/reveal'
import { toast } from '@/components/ui/toaster'
import { authedFetch } from '@/components/lib/authed-fetch'

export interface EnquiryFormCopy {
  nameLabel: string
  namePlaceholder: string
  emailLabel: string
  emailPlaceholder: string
  phoneLabel: string
  phonePlaceholder: string
  questionLabel: string
  questionPlaceholder: string
  submitLabel: string
  sendingLabel: string
  sendAnotherLabel: string
  requiredLabel: string
  invalidEmailLabel: string
  invalidPhoneLabel: string
  successHeading: string
  successBody: string
  failureHeading: string
  failureBody: string
  slowDownLabel: string
}

type Status = 'idle' | 'sending' | 'failure' | 'slow-down'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/**
 * Web3Forms is designed for browser-side forms; server-side sends need a paid
 * IP-whitelisted plan. The submission is already saved before this runs, so a
 * failed mail attempt never loses the enquiry.
 */
function sendOwnerEmail(
  key: string,
  { name, email, phone, question }: { name: string; email: string; phone: string; question: string },
) {
  const body = new FormData()
  body.append('access_key', key)
  body.append('subject', `New enquiry from ${name}`)
  body.append('from_name', name)
  body.append('name', name)
  body.append('email', email)
  body.append('replyto', email)
  body.append('phone', phone)
  body.append('message', question)
  body.append('botcheck', '')
  return fetch('https://api.web3forms.com/submit', {
    method: 'POST',
    mode: 'no-cors',
    body,
  })
}

function inputClass(hasError: boolean) {
  return `min-h-[52px] w-full rounded-2xl bg-white/[0.04] px-4 text-[15px] font-semibold text-white placeholder:font-normal placeholder:text-white/30 ring-1 transition-all focus-visible:outline-none focus-visible:ring-2 ${
    hasError
      ? 'ring-blue-400/70 focus-visible:ring-blue-400 focus-visible:shadow-[0_0_0_4px_rgba(37,99,235,0.2)]'
      : 'ring-white/12 hover:ring-white/25 focus-visible:ring-blue-400 focus-visible:shadow-[0_0_0_4px_rgba(37,99,235,0.18)] focus-visible:bg-white/[0.06]'
  }`
}

export function EnquiryForm({
  copy,
  web3formsKey,
}: {
  copy: EnquiryFormCopy
  web3formsKey: string | null
}) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [question, setQuestion] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [status, setStatus] = useState<Status>('idle')

  const validate = () => {
    const next: Record<string, string> = {}
    if (!name.trim()) next.name = copy.requiredLabel
    if (!email.trim()) next.email = copy.requiredLabel
    else if (!EMAIL_RE.test(email.trim())) next.email = copy.invalidEmailLabel
    if (!phone.trim()) next.phone = copy.requiredLabel
    else if (phone.replace(/\D/g, '').length < 10) next.phone = copy.invalidPhoneLabel
    if (!question.trim()) next.question = copy.requiredLabel
    setErrors(next)
    return Object.keys(next).length === 0
  }

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (status === 'sending') return
    if (!validate()) return
    setStatus('sending')
    try {
      const res = await authedFetch('/api/enquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim(),
          question: question.trim(),
        }),
      })
      if (res.status === 429) {
        setStatus('slow-down')
        return
      }
      if (!res.ok) {
        const data = await res.json().catch(() => null)
        if (data?.code === 'invalid' && Array.isArray(data?.issues)) {
          const next: Record<string, string> = {}
          for (const field of data.issues) {
            if (typeof field === 'string' && field) next[field] = copy.requiredLabel
          }
          setErrors(next)
          setStatus('idle')
          return
        }
        setStatus('failure')
        return
      }
      if (web3formsKey) {
        void sendOwnerEmail(web3formsKey, {
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim(),
          question: question.trim(),
        }).catch(() => {
          // Stored in the Super-Admin inbox even if the mail path is blocked.
        })
      }
      toast.show({ title: copy.successHeading, body: copy.successBody, tone: 'success' })
      setName('')
      setEmail('')
      setPhone('')
      setQuestion('')
      setErrors({})
      setStatus('idle')
    } catch {
      setStatus('failure')
    }
  }

  const busy = status === 'sending'

  return (
    <Reveal>
      <div className="rounded-[26px] bg-gradient-to-br from-blue/60 via-white/10 to-blue-400/60 p-[1.5px] shadow-[0_20px_70px_rgba(31,58,147,0.35)]">
      <form
        onSubmit={onSubmit}
        noValidate
        className="rounded-[24px] bg-card/90 p-5 backdrop-blur md:p-7"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 block text-[13px] font-extrabold uppercase tracking-[0.14em] text-white/55">
              {copy.nameLabel}
            </span>
            <input
              type="text"
              name="name"
              autoComplete="name"
              suppressHydrationWarning
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={copy.namePlaceholder}
              aria-invalid={Boolean(errors.name)}
              className={inputClass(Boolean(errors.name))}
            />
            {errors.name && (
              <span className="mt-1.5 block text-[13px] font-bold text-blue-400">{errors.name}</span>
            )}
          </label>
          <label className="block">
            <span className="mb-1.5 block text-[13px] font-extrabold uppercase tracking-[0.14em] text-white/55">
              {copy.phoneLabel}
            </span>
            <input
              type="tel"
              name="phone"
              autoComplete="tel"
              inputMode="tel"
              suppressHydrationWarning
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder={copy.phonePlaceholder}
              aria-invalid={Boolean(errors.phone)}
              className={inputClass(Boolean(errors.phone))}
            />
            {errors.phone && (
              <span className="mt-1.5 block text-[13px] font-bold text-blue-400">{errors.phone}</span>
            )}
          </label>
        </div>
        <label className="mt-4 block">
          <span className="mb-1.5 block text-[13px] font-extrabold uppercase tracking-[0.14em] text-white/55">
            {copy.emailLabel}
          </span>
          <input
            type="email"
            name="email"
            autoComplete="email"
            inputMode="email"
            suppressHydrationWarning
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={copy.emailPlaceholder}
            aria-invalid={Boolean(errors.email)}
            className={inputClass(Boolean(errors.email))}
          />
          {errors.email && (
            <span className="mt-1.5 block text-[13px] font-bold text-blue-400">{errors.email}</span>
          )}
        </label>
        <label className="mt-4 block">
          <span className="mb-1.5 block text-[13px] font-extrabold uppercase tracking-[0.14em] text-white/55">
            {copy.questionLabel}
          </span>
          <textarea
            name="question"
            rows={5}
            suppressHydrationWarning
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={copy.questionPlaceholder}
            aria-invalid={Boolean(errors.question)}
            className={`${inputClass(Boolean(errors.question))} resize-y py-3.5`}
          />
          {errors.question && (
            <span className="mt-1.5 block text-[13px] font-bold text-blue-400">
              {errors.question}
            </span>
          )}
        </label>

        {(status === 'failure' || status === 'slow-down') && (
          <p role="alert" className="mt-4 rounded-2xl bg-blue-400/10 px-4 py-3 text-sm font-bold text-blue-200 ring-1 ring-blue-400/40">
            {status === 'slow-down' ? copy.slowDownLabel : copy.failureBody}
          </p>
        )}

        <button
          type="submit"
          disabled={busy}
          suppressHydrationWarning
          className="group relative mt-6 flex min-h-[52px] w-full items-center justify-center gap-2 overflow-hidden rounded-full bg-blue px-8 text-[15px] font-bold text-white shadow-[0_8px_32px_rgba(31,58,147,0.45)] transition-all hover:scale-[1.01] hover:shadow-[0_8px_40px_rgba(37,99,235,0.5)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white active:scale-[0.99] disabled:cursor-wait disabled:opacity-70 disabled:hover:scale-100"
        >
          <span
            aria-hidden
            className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/25 to-transparent transition-transform duration-700 group-hover:translate-x-full"
          />
          <Send aria-hidden className="relative h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          <span className="relative">{busy ? copy.sendingLabel : copy.submitLabel}</span>
        </button>
      </form>
      </div>
    </Reveal>
  )
}
