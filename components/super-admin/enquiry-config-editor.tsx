'use client'

import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import {
  CheckCircle2,
  ClipboardList,
  Loader2,
  Mail,
  RotateCcw,
  Save,
  Share2,
  Sparkles,
  TriangleAlert,
} from 'lucide-react'
import { authedFetch } from '@/components/lib/authed-fetch'
import { toast } from '@/components/ui/toaster'
import {
  MiniSection,
  SectionCard,
  TextAreaField,
  TextField,
  type HomeConfigCopy,
} from '@/components/super-admin/home-config-editor'

export interface EnquiryForm {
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

export interface EnquiryPage {
  eyebrow: string
  heading: string
  subheading: string
  form: EnquiryForm
}

export interface EnquiryRail {
  socialHeading: string
  socials: Array<{ id: string; label: string; href: string }>
  contactHeading: string
  address: string
  directionsLabel: string
}

type EnquiryCopyKey =
  | 'saveLabel'
  | 'savingLabel'
  | 'savedTitle'
  | 'savedBody'
  | 'saveFailedLabel'
  | 'invalidLabel'
  | 'unsavedLabel'
  | 'cleanLabel'
  | 'resetLabel'
  | 'outlineLabel'
  | 'introBody'
  | 'formBody'
  | 'validationBody'
  | 'outcomeBody'
  | 'placeholderLabel'
  | 'formFieldsHeading'
  | 'submitHeading'
  | 'validationHeading'
  | 'outcomeHeading'
  | 'sharedRailNote'
  | 'submitLabelField'
  | 'sendingLabelField'
  | 'sendAnotherField'
  | 'requiredMessageLabel'
  | 'invalidEmailMessageLabel'
  | 'invalidPhoneMessageLabel'
  | 'successHeadingLabel'
  | 'successBodyLabel'
  | 'failureHeadingLabel'
  | 'failureBodyLabel'
  | 'slowDownMessageLabel'

export interface EnquiryConfigCopy extends HomeConfigCopy {
  formLabel: string
  footerLabel: string
  socialsLabel: string
  addressLabel: string
  enquiry: Record<EnquiryCopyKey, string>
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function FormPair({
  title,
  label,
  placeholder,
  onChange,
  copy,
}: {
  title: string
  label: string
  placeholder: string
  onChange: (patch: { label?: string; placeholder?: string }) => void
  copy: EnquiryConfigCopy
}) {
  return (
    <div className="rounded-2xl bg-black/20 p-3 ring-1 ring-white/[0.06]">
      <p className="mb-2 text-[10px] font-extrabold uppercase tracking-[0.12em] text-white/35">
        {title}
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        <TextField
          label={copy.home.labelLabel}
          value={label}
          onChange={(value) => onChange({ label: value })}
          maxLength={50}
          required
        />
        <TextField
          label={copy.enquiry.placeholderLabel}
          value={placeholder}
          onChange={(value) => onChange({ placeholder: value })}
          maxLength={200}
          required
        />
      </div>
    </div>
  )
}

export function EnquiryConfigEditor({
  initial,
  rail,
  copy,
}: {
  initial: EnquiryPage
  rail: EnquiryRail
  copy: EnquiryConfigCopy
}) {
  const router = useRouter()
  const [draft, setDraft] = useState<EnquiryPage>(() => clone(initial))
  const [saved, setSaved] = useState<EnquiryPage>(() => clone(initial))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(saved), [draft, saved])

  const updatePage = (patch: Partial<Omit<EnquiryPage, 'form'>>) =>
    setDraft((current) => ({ ...current, ...patch }))
  const updateForm = (patch: Partial<EnquiryForm>) =>
    setDraft((current) => ({ ...current, form: { ...current.form, ...patch } }))

  const reset = () => {
    setDraft(clone(saved))
    setError('')
  }

  const save = async (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const res = await authedFetch('/api/super-admin/site-config/enquiry', {
        method: 'PATCH',
        session: true,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(draft),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.config) {
        setError(copy.enquiry.invalidLabel)
        toast.show({ title: copy.enquiry.saveFailedLabel, body: copy.enquiry.invalidLabel, tone: 'error' })
        return
      }
      const next = data.config as EnquiryPage
      setDraft(clone(next))
      setSaved(clone(next))
      toast.show({ title: copy.enquiry.savedTitle, body: copy.enquiry.savedBody, tone: 'success' })
      router.refresh()
    } catch {
      setError(copy.enquiry.saveFailedLabel)
      toast.show({ title: copy.enquiry.saveFailedLabel, body: copy.enquiry.invalidLabel, tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const form = draft.form

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px] xl:items-start">
      <form onSubmit={save} className="min-w-0 space-y-4">
        <SectionCard
          id="enquiry-intro"
          icon={Mail}
          title={copy.heroLabel}
          body={copy.enquiry.introBody}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField
              label={copy.home.eyebrowLabel}
              value={draft.eyebrow}
              onChange={(value) => updatePage({ eyebrow: value })}
              maxLength={100}
              required
            />
            <TextField
              label={copy.home.headingLabel}
              value={draft.heading}
              onChange={(value) => updatePage({ heading: value })}
              maxLength={200}
              required
            />
            <div className="sm:col-span-2">
              <TextAreaField
                label={copy.home.subheadingLabel}
                value={draft.subheading}
                onChange={(value) => updatePage({ subheading: value })}
                maxLength={500}
                rows={3}
                required
              />
            </div>
          </div>
        </SectionCard>

        <SectionCard
          id="enquiry-form"
          icon={ClipboardList}
          title={copy.formLabel}
          body={copy.enquiry.formBody}
        >
          <h3 className="mb-2 text-[11px] font-extrabold uppercase tracking-[0.12em] text-white/40">
            {copy.enquiry.formFieldsHeading}
          </h3>
          <div className="grid gap-2">
            <FormPair
              title={form.nameLabel}
              label={form.nameLabel}
              placeholder={form.namePlaceholder}
              onChange={(patch) =>
                updateForm({
                  ...(patch.label !== undefined ? { nameLabel: patch.label } : {}),
                  ...(patch.placeholder !== undefined ? { namePlaceholder: patch.placeholder } : {}),
                })
              }
              copy={copy}
            />
            <FormPair
              title={form.emailLabel}
              label={form.emailLabel}
              placeholder={form.emailPlaceholder}
              onChange={(patch) =>
                updateForm({
                  ...(patch.label !== undefined ? { emailLabel: patch.label } : {}),
                  ...(patch.placeholder !== undefined ? { emailPlaceholder: patch.placeholder } : {}),
                })
              }
              copy={copy}
            />
            <FormPair
              title={form.phoneLabel}
              label={form.phoneLabel}
              placeholder={form.phonePlaceholder}
              onChange={(patch) =>
                updateForm({
                  ...(patch.label !== undefined ? { phoneLabel: patch.label } : {}),
                  ...(patch.placeholder !== undefined ? { phonePlaceholder: patch.placeholder } : {}),
                })
              }
              copy={copy}
            />
            <FormPair
              title={form.questionLabel}
              label={form.questionLabel}
              placeholder={form.questionPlaceholder}
              onChange={(patch) =>
                updateForm({
                  ...(patch.label !== undefined ? { questionLabel: patch.label } : {}),
                  ...(patch.placeholder !== undefined ? { questionPlaceholder: patch.placeholder } : {}),
                })
              }
              copy={copy}
            />
            <div className="rounded-2xl bg-black/20 p-3 ring-1 ring-white/[0.06]">
              <p className="mb-2 text-[10px] font-extrabold uppercase tracking-[0.12em] text-white/35">
                {copy.enquiry.submitHeading}
              </p>
              <div className="grid gap-2 sm:grid-cols-3">
                <TextField
                  label={copy.enquiry.submitLabelField}
                  value={form.submitLabel}
                  onChange={(value) => updateForm({ submitLabel: value })}
                  maxLength={50}
                  required
                />
                <TextField
                  label={copy.enquiry.sendingLabelField}
                  value={form.sendingLabel}
                  onChange={(value) => updateForm({ sendingLabel: value })}
                  maxLength={50}
                  required
                />
                <TextField
                  label={copy.enquiry.sendAnotherField}
                  value={form.sendAnotherLabel}
                  onChange={(value) => updateForm({ sendAnotherLabel: value })}
                  maxLength={50}
                  required
                />
              </div>
            </div>
          </div>
        </SectionCard>

        <SectionCard
          id="enquiry-validation"
          icon={TriangleAlert}
          title={copy.enquiry.validationHeading}
          body={copy.enquiry.validationBody}
        >
          <div className="grid gap-3 sm:grid-cols-3">
            <TextField
              label={copy.enquiry.requiredMessageLabel}
              value={form.requiredLabel}
              onChange={(value) => updateForm({ requiredLabel: value })}
              maxLength={50}
              required
            />
            <TextField
              label={copy.enquiry.invalidEmailMessageLabel}
              value={form.invalidEmailLabel}
              onChange={(value) => updateForm({ invalidEmailLabel: value })}
              maxLength={100}
              required
            />
            <TextField
              label={copy.enquiry.invalidPhoneMessageLabel}
              value={form.invalidPhoneLabel}
              onChange={(value) => updateForm({ invalidPhoneLabel: value })}
              maxLength={100}
              required
            />
          </div>
        </SectionCard>

        <SectionCard
          id="enquiry-outcome"
          icon={CheckCircle2}
          title={copy.enquiry.outcomeHeading}
          body={copy.enquiry.outcomeBody}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField
              label={copy.enquiry.successHeadingLabel}
              value={form.successHeading}
              onChange={(value) => updateForm({ successHeading: value })}
              maxLength={200}
              required
            />
            <TextAreaField
              label={copy.enquiry.successBodyLabel}
              value={form.successBody}
              onChange={(value) => updateForm({ successBody: value })}
              maxLength={500}
              rows={2}
              required
            />
            <TextField
              label={copy.enquiry.failureHeadingLabel}
              value={form.failureHeading}
              onChange={(value) => updateForm({ failureHeading: value })}
              maxLength={200}
              required
            />
            <TextAreaField
              label={copy.enquiry.failureBodyLabel}
              value={form.failureBody}
              onChange={(value) => updateForm({ failureBody: value })}
              maxLength={500}
              rows={2}
              required
            />
            <div className="sm:col-span-2">
              <TextField
                label={copy.enquiry.slowDownMessageLabel}
                value={form.slowDownLabel}
                onChange={(value) => updateForm({ slowDownLabel: value })}
                maxLength={200}
                required
              />
            </div>
          </div>
        </SectionCard>

        {error && (
          <p role="alert" className="rounded-2xl bg-red/10 px-4 py-3 text-[12px] font-bold text-red-200 ring-1 ring-red/30">
            {error}
          </p>
        )}

        <div className="sticky bottom-4 z-20 flex flex-wrap items-center justify-between gap-3 rounded-[22px] border border-white/10 bg-[#081126]/95 p-3 shadow-[0_18px_60px_rgba(0,0,0,0.55)] ring-1 ring-white/[0.04] backdrop-blur">
          <p className="px-1 text-[10px] font-extrabold uppercase tracking-[0.1em] text-white/35">
            {dirty ? copy.enquiry.unsavedLabel : copy.enquiry.cleanLabel}
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              suppressHydrationWarning
              type="button"
              onClick={reset}
              disabled={!dirty || busy}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3 text-[11px] font-extrabold text-white/60 ring-1 ring-white/10 transition-all hover:bg-white/[0.05] hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
            >
              <RotateCcw aria-hidden className="h-3.5 w-3.5" />
              {copy.enquiry.resetLabel}
            </button>
            <button
              suppressHydrationWarning
              type="submit"
              disabled={!dirty || busy}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-red px-3 text-[11px] font-extrabold text-white ring-1 ring-red/40 transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {busy ? <Loader2 aria-hidden className="h-3.5 w-3.5 animate-spin" /> : <Save aria-hidden className="h-3.5 w-3.5" />}
              {busy ? copy.enquiry.savingLabel : copy.enquiry.saveLabel}
            </button>
          </div>
        </div>
      </form>

      <aside className="space-y-4 xl:sticky xl:top-6">
        <section className="overflow-hidden rounded-[26px] border border-white/[0.08] bg-white/[0.02] p-4 ring-1 ring-white/[0.03] sm:p-5">
          <div className="flex items-center gap-2">
            <Sparkles aria-hidden className="h-4 w-4 text-red-200/70" />
            <div>
              <h2 className="text-lg font-extrabold tracking-tight text-white">{copy.previewHeading}</h2>
              <p className="mt-0.5 text-[11px] font-semibold text-white/40">{copy.previewBody}</p>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-1">
            {[
              ['#enquiry-intro', copy.heroLabel],
              ['#enquiry-form', copy.formLabel],
              ['#enquiry-validation', copy.enquiry.validationHeading],
              ['#enquiry-outcome', copy.enquiry.outcomeHeading],
            ].map(([href, label]) => (
              <a
                key={href}
                href={href}
                className="rounded-full bg-white/[0.04] px-2 py-1 text-[8px] font-extrabold text-white/45 ring-1 ring-white/10 transition-colors hover:bg-white/[0.08] hover:text-white"
              >
                {label}
              </a>
            ))}
          </div>

          <div className="mt-3 max-h-[calc(100vh-14rem)] min-h-[320px] space-y-2 overflow-y-auto pr-1">
            <MiniSection label={copy.heroLabel}>
              <p className="text-[7px] font-extrabold uppercase tracking-[0.18em] text-red-200/60">{draft.eyebrow}</p>
              <p className="mt-1 text-[15px] font-black leading-tight tracking-tight text-white">{draft.heading}</p>
              <p className="mt-1 line-clamp-3 text-[9px] font-semibold leading-relaxed text-white/60">{draft.subheading}</p>
              <span aria-hidden className="mt-2 block h-[2px] w-12 rounded-full bg-gradient-to-r from-blue via-[#7aa2ff] to-red" />
            </MiniSection>

            <MiniSection label={copy.formLabel}>
              <div className="space-y-1.5">
                {[
                  [form.nameLabel, form.namePlaceholder],
                  [form.emailLabel, form.emailPlaceholder],
                  [form.phoneLabel, form.phonePlaceholder],
                  [form.questionLabel, form.questionPlaceholder],
                ].map(([label, placeholder], index) => (
                  <div key={`enquiry-preview-field-${index}`} className="rounded-lg bg-white/[0.04] px-2 py-1 ring-1 ring-white/10">
                    <p className="text-[6px] font-extrabold uppercase tracking-[0.1em] text-white/35">{label}</p>
                    <p className="truncate text-[7px] font-semibold text-white/30">{placeholder}</p>
                  </div>
                ))}
                <div className="flex justify-end">
                  <span className="rounded-full bg-red px-2 py-0.5 text-[7px] font-bold text-white">{form.submitLabel}</span>
                </div>
              </div>
            </MiniSection>

            <MiniSection label={copy.socialsLabel}>
              <div className="flex flex-wrap gap-1">
                {rail.socials.map((social) => (
                  <span key={social.id} className="rounded-full bg-white/[0.05] px-1.5 py-0.5 text-[7px] font-bold text-white/55 ring-1 ring-white/10">
                    {social.label}
                  </span>
                ))}
              </div>
              <p className="mt-1 text-[6px] font-extrabold uppercase tracking-[0.12em] text-white/30">{rail.contactHeading}</p>
              <p className="mt-0.5 line-clamp-2 text-[7px] font-semibold leading-snug text-white/45">{rail.address}</p>
              <p className="mt-1 text-[7px] font-bold text-red-200/70">{rail.directionsLabel}</p>
              <p className="mt-1 text-[7px] font-semibold text-white/25">{copy.enquiry.sharedRailNote}</p>
              <a href="/super-admin/site-config/footer" className="mt-1 inline-block text-[7px] font-bold text-blue-200/70 hover:text-white">
                {copy.footerLabel} →
              </a>
            </MiniSection>

            <MiniSection label={copy.enquiry.outcomeHeading}>
              <div className="space-y-1">
                <div className="rounded-lg bg-emerald-400/[0.06] p-1.5 ring-1 ring-emerald-400/20">
                  <p className="text-[7px] font-bold text-emerald-200">{form.successHeading}</p>
                  <p className="line-clamp-2 text-[7px] font-semibold leading-snug text-white/45">{form.successBody}</p>
                </div>
                <div className="rounded-lg bg-red/10 p-1.5 ring-1 ring-red/20">
                  <p className="text-[7px] font-bold text-red-200">{form.failureHeading}</p>
                  <p className="line-clamp-2 text-[7px] font-semibold leading-snug text-white/45">{form.failureBody}</p>
                </div>
              </div>
            </MiniSection>
          </div>
        </section>
      </aside>
    </div>
  )
}
