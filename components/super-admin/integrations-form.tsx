'use client'

import { useMemo, useState, type ReactNode } from 'react'
import {
  Check,
  Copy,
  CreditCard,
  Loader2,
  Mail,
  MessageCircle,
  ShieldCheck,
  TriangleAlert,
  X,
} from 'lucide-react'
import { authedFetch } from '@/components/lib/authed-fetch'

export type IntegrationSection = 'payments' | 'notifications' | 'email'
type Source = 'saved' | 'env' | 'none'

export interface SecretState {
  set: boolean
  source: Source
  value: string
}

export interface IntegrationView {
  mode: 'mock' | 'live'
  modes: Record<IntegrationSection, 'mock' | 'live'>
  environment: { dataProvider: 'mock' | 'atlas'; nodeEnv: string; appUrl: string }
  vaultReady: boolean
  vaultDedicated: boolean
  updatedAtLabel: string | null
  updatedBy: string | null
  webhookUrl: string
  payments: {
    provider: 'mock' | 'razorpay'
    keyId: string
    keySecret: SecretState
    webhookSecret: SecretState
    webhookUrl: string
  }
  notifications: {
    provider: 'mock' | 'whatsapp'
    adminPhone: string
    token: SecretState
    phoneId: string
    businessAccountId: string
    otpTemplate: string
    confirmationTemplate: string
    templateLanguage: string
    otpExpiryMinutes: number
  }
  email: {
    provider: 'mock' | 'web3forms'
    accessKey: SecretState
    toEmail: string
  }
}

export interface IntegrationsCopy {
  heading: string
  body: string
  encryptionNote: string
  revealHint: string
  vaultWarning: string
  lastSaved: string
  never: string
  saveLabel: string
  savingLabel: string
  importLabel: string
  importingLabel: string
  importedTitle: string
  importedEmptyLabel: string
  savedTitle: string
  savedBody: string
  failedLabel: string
  errMissingFields: string
  errInvalid: string
  errInvalidPhone: string
  errInvalidTemplate: string
  errInvalidTemplateLanguage: string
  errInvalidOtpExpiry: string
  errInvalidWebhookUrl: string
  errInvalidEmail: string
  testLabel: string
  testingLabel: string
  testOkTitle: string
  testOkBody: string
  testFailedTitle: string
  testFailedBody: string
  testHint: string
  testMissingLabel: string
  testNetworkLabel: string
  testRejectedLabel: string
  configuredLabel: string
  environmentLabel: string
  missingLabel: string
  secretHint: string
  clearLabel: string
  clearPendingLabel: string
  providerLabel: string
  mockLabel: string
  liveLabel: string
  modeMockHint: string
  modeLiveHint: string
  modeSectionMockHint: string
  modeSectionLiveHint: string
  liveOnlyHint: string
  emailServerHint: string
  modeBlockedLabel: string
  adapterPendingLabel: string
  webhookUrlLabel: string
  webhookUrlHint: string
  copyLabel: string
  copiedLabel: string
  noTestLabel: string
  tabs: Record<IntegrationSection, string>
  sections: Record<IntegrationSection, { title: string; body: string }>
  fields: {
    keyId: string
    keySecret: string
    webhookSecret: string
    adminPhone: string
    token: string
    phoneId: string
    businessAccountId: string
    otpTemplate: string
    confirmationTemplate: string
    templateLanguage: string
    otpExpiry: string
    accessKey: string
    toEmail: string
  }
  hints: {
    adminPhone: string
    token: string
    phoneId: string
    businessAccountId: string
    otpTemplate: string
    confirmationTemplate: string
    templateLanguage: string
    otpExpiry: string
  }
  placeholders: {
    adminPhone: string
    phoneId: string
    businessAccountId: string
    otpTemplate: string
    confirmationTemplate: string
    templateLanguage: string
    otpExpiry: string
  }
}

type TestCheck = {
  id: string
  label: string
  ok: boolean
  level: 'ok' | 'warn' | 'fail'
  detail: string
}

type TestReport = {
  section: IntegrationSection
  ok: boolean
  level: 'ok' | 'warn' | 'fail'
  message: string
  checks: TestCheck[]
  summary?: { passed: number; warnings: number; failed: number; total: number }
}

type FormState = {
  payments: {
    keyId: string
    keySecret: string
    webhookSecret: string
    webhookUrl: string
    clear: string[]
  }
  notifications: {
    adminPhone: string
    token: string
    phoneId: string
    businessAccountId: string
    otpTemplate: string
    confirmationTemplate: string
    templateLanguage: string
    otpExpiryMinutes: string
    clear: string[]
  }
  email: {
    accessKey: string
    toEmail: string
    clear: string[]
  }
}

function formsFromView(view: IntegrationView): FormState {
  return {
    payments: {
      keyId: view.payments.keyId,
      keySecret: view.payments.keySecret.value,
      webhookSecret: view.payments.webhookSecret.value,
      webhookUrl: view.payments.webhookUrl || view.webhookUrl,
      clear: [],
    },
    notifications: {
      adminPhone: view.notifications.adminPhone,
      token: view.notifications.token.value,
      phoneId: view.notifications.phoneId,
      businessAccountId: view.notifications.businessAccountId,
      otpTemplate: view.notifications.otpTemplate,
      confirmationTemplate: view.notifications.confirmationTemplate,
      templateLanguage: view.notifications.templateLanguage,
      otpExpiryMinutes: String(view.notifications.otpExpiryMinutes),
      clear: [],
    },
    email: {
      accessKey: view.email.accessKey.value,
      toEmail: view.email.toEmail,
      clear: [],
    },
  }
}

const inputClass =
  'min-h-[50px] w-full rounded-xl bg-black/30 px-3.5 text-[14px] font-bold text-white ring-1 ring-white/10 transition-all placeholder:text-white/25 focus:bg-black/40 focus:outline-none focus:ring-2 focus:ring-red aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-red'
const labelClass = 'mb-1.5 block text-[11px] font-extrabold uppercase tracking-[0.12em] text-white/50'

function ProviderButton({
  active,
  onClick,
  children,
  disabled,
  title,
}: {
  active: boolean
  onClick?: () => void
  children: ReactNode
  disabled?: boolean
  title?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-pressed={active}
      className={`flex min-h-[44px] flex-1 items-center justify-center rounded-xl px-3 text-[12px] font-extrabold transition-all active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45 ${
        active
          ? 'bg-white/[0.12] text-white ring-1 ring-white/25'
          : 'bg-white/[0.03] text-white/55 ring-1 ring-white/[0.08] hover:bg-white/[0.06] hover:text-white'
      }`}
    >
      {children}
    </button>
  )
}

function StatusPill({
  state,
  copy,
}: {
  state: SecretState
  copy: IntegrationsCopy
}) {
  if (!state.set) {
    return <span className="text-[10px] font-extrabold uppercase tracking-[0.08em] text-white/30">{copy.missingLabel}</span>
  }
  const env = state.source === 'env'
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-[0.08em] ring-1 ${
        env ? 'bg-amber-400/10 text-amber-200 ring-amber-400/30' : 'bg-emerald-400/10 text-emerald-200 ring-emerald-400/25'
      }`}
    >
      <ShieldCheck aria-hidden className="h-3 w-3" />
      {env ? copy.environmentLabel : copy.configuredLabel}
    </span>
  )
}

function TextField({
  label,
  value,
  onChange,
  placeholder,
  hint,
  type = 'text',
  autoComplete,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
  hint?: string
  type?: string
  autoComplete?: string
}) {
  return (
    <label className="block">
      <span className={labelClass}>{label}</span>
      <input
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        suppressHydrationWarning
        className={inputClass}
      />
      {hint && <p className="mt-1.5 text-[10px] font-semibold leading-snug text-white/35">{hint}</p>}
    </label>
  )
}

function SecretField({
  label,
  value,
  onChange,
  state,
  copy,
  clearPending,
  onToggleClear,
  hint,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  state: SecretState
  copy: IntegrationsCopy
  clearPending: boolean
  onToggleClear: () => void
  hint?: string
}) {
  return (
    <div>
      <div className="mb-1.5 flex min-h-[18px] items-center justify-between gap-2">
        <span className={`${labelClass} mb-0`}>{label}</span>
        <StatusPill state={state} copy={copy} />
      </div>
      <input
        type="text"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={state.set ? '••••••••••••' : copy.secretHint}
        autoComplete="off"
        spellCheck={false}
        suppressHydrationWarning
        className={`${inputClass} font-mono text-[13px]`}
      />
      {state.set && state.source === 'saved' && (
        <button
          type="button"
          onClick={onToggleClear}
          className={`mt-1.5 text-[10px] font-extrabold uppercase tracking-[0.08em] transition-colors ${
            clearPending ? 'text-amber-200' : 'text-white/30 hover:text-white/60'
          }`}
        >
          {clearPending ? copy.clearPendingLabel : copy.clearLabel}
        </button>
      )}
      {hint && <p className="mt-1.5 text-[10px] font-semibold leading-snug text-white/35">{hint}</p>}
    </div>
  )
}

export function IntegrationsForm({
  initial,
  copy,
}: {
  initial: IntegrationView
  copy: IntegrationsCopy
}) {
  const [view, setView] = useState(initial)
  const [forms, setForms] = useState<FormState>(() => formsFromView(initial))
  const [active, setActive] = useState<IntegrationSection>('payments')
  const [busy, setBusy] = useState<IntegrationSection | null>(null)
  const [modeBusy, setModeBusy] = useState(false)
  const [testing, setTesting] = useState<IntegrationSection | null>(null)
  const [notice, setNotice] = useState<{ section?: IntegrationSection; tone: 'ok' | 'bad'; text: string } | null>(null)
  const [report, setReport] = useState<TestReport | null>(null)
  const [copied, setCopied] = useState(false)

  const tabs = useMemo(
    () =>
      [
        { id: 'payments' as const, icon: CreditCard },
        { id: 'notifications' as const, icon: MessageCircle },
        { id: 'email' as const, icon: Mail },
      ] satisfies Array<{ id: IntegrationSection; icon: typeof CreditCard }>,
    [],
  )

  const setForm = (section: IntegrationSection, patch: Record<string, unknown>) => {
    setForms((previous) => ({
      ...previous,
      [section]: { ...previous[section], ...patch },
    }))
    setNotice(null)
    setReport(null)
  }

  const setSecret = (section: IntegrationSection, key: string, value: string) => {
    const current = forms[section] as Record<string, unknown>
    const clear = Array.isArray(current.clear) ? current.clear.filter((x) => x !== key) : []
    setForm(section, { [key]: value, clear })
  }

  const toggleClear = (section: IntegrationSection, key: string) => {
    const current = forms[section] as { clear: string[] }
    const next = current.clear.includes(key) ? current.clear.filter((x) => x !== key) : [...current.clear, key]
    setForm(section, { [key]: '', clear: next })
  }

  const fieldLabel = (key: string): string => {
    const labels = copy.fields as Record<string, string>
    return labels[key] ?? key
  }

  const errorText = (data: { code?: unknown; fields?: unknown } | null): string => {
    const code = typeof data?.code === 'string' ? data.code : ''
    const list = Array.isArray(data?.fields) ? data.fields.map(String).filter(Boolean) : []
    if (code === 'invalid-webhook-url') return copy.errInvalidWebhookUrl
    if (code === 'invalid-phone') return copy.errInvalidPhone
    if (code === 'invalid-template') return copy.errInvalidTemplate
    if (code === 'invalid-template-language') return copy.errInvalidTemplateLanguage
    if (code === 'invalid-otp-expiry') return copy.errInvalidOtpExpiry
    if (code === 'invalid-email') return copy.errInvalidEmail
    if (code === 'missing-keys') {
      return list.length > 0 ? `${copy.errMissingFields}: ${list.map(fieldLabel).join(', ')}` : copy.errMissingFields
    }
    if (code === 'invalid') {
      if (list.includes('adminPhone')) return copy.errInvalidPhone
      if (list.includes('otpTemplate') || list.includes('confirmationTemplate')) return copy.errInvalidTemplate
      if (list.includes('templateLanguage')) return copy.errInvalidTemplateLanguage
      if (list.includes('otpExpiryMinutes')) return copy.errInvalidOtpExpiry
      if (list.includes('webhookUrl')) return copy.errInvalidWebhookUrl
      if (list.includes('toEmail')) return copy.errInvalidEmail
      return copy.errInvalid
    }
    if (code === 'mode-blocked') {
      return list.length > 0 ? `${copy.modeBlockedLabel} ${list.map(fieldLabel).join(', ')}` : copy.modeBlockedLabel
    }
    if (code === 'live-only') return copy.liveOnlyHint
    return copy.failedLabel
  }

  const save = async (section: IntegrationSection) => {
    if (busy) return
    setBusy(section)
    setNotice(null)
    setReport(null)
    let values: Record<string, unknown> = {}
    if (section === 'payments') {
      const form = forms.payments
      values = {
        keyId: form.keyId,
        keySecret: form.keySecret || undefined,
        webhookSecret: form.webhookSecret || undefined,
        webhookUrl: form.webhookUrl,
        clearSecrets: form.clear,
      }
    } else if (section === 'notifications') {
      const form = forms.notifications
      values = {
        adminPhone: form.adminPhone,
        token: form.token || undefined,
        phoneId: form.phoneId,
        businessAccountId: form.businessAccountId,
        otpTemplate: form.otpTemplate,
        confirmationTemplate: form.confirmationTemplate,
        templateLanguage: form.templateLanguage,
        otpExpiryMinutes: form.otpExpiryMinutes.trim() === '' ? undefined : Number(form.otpExpiryMinutes),
        clearSecrets: form.clear,
      }
    } else {
      const form = forms.email
      values = {
        accessKey: form.accessKey || undefined,
        toEmail: form.toEmail,
        clearSecrets: form.clear,
      }
    }

    try {
      const res = await authedFetch('/api/super-admin/integrations', {
        method: 'PATCH',
        session: true,
        body: JSON.stringify({ section, values }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.view) {
        setNotice({ section, tone: 'bad', text: errorText(data) })
        return
      }
      setView(data.view as IntegrationView)
      setForms(formsFromView(data.view as IntegrationView))
      setNotice({ section, tone: 'ok', text: copy.savedTitle })
    } catch {
      setNotice({ section, tone: 'bad', text: copy.failedLabel })
    } finally {
      setBusy(null)
    }
  }

  const reportFromChecks = (section: IntegrationSection, checks: TestCheck[]): TestReport => {
    const failed = checks.filter((c) => c.level === 'fail')
    const warnings = checks.filter((c) => c.level === 'warn')
    const passed = checks.filter((c) => c.level === 'ok')
    return {
      section,
      ok: failed.length === 0,
      level: failed.length > 0 ? 'fail' : warnings.length > 0 ? 'warn' : 'ok',
      message:
        failed.length > 0
          ? failed[0]!.detail
          : warnings.length > 0
            ? `${passed.length} checks passed; ${warnings.length} warning${warnings.length === 1 ? '' : 's'}.`
            : `All ${checks.length} checks passed.`,
      checks,
      summary: { passed: passed.length, warnings: warnings.length, failed: failed.length, total: checks.length },
    }
  }

  const testValues = (section: IntegrationSection): Record<string, unknown> => {
    if (section === 'payments') {
      const form = forms.payments
      return {
        keyId: form.keyId,
        keySecret: form.keySecret || undefined,
        webhookSecret: form.webhookSecret || undefined,
        webhookUrl: form.webhookUrl,
        clearSecrets: form.clear,
      }
    }
    if (section === 'notifications') {
      const form = forms.notifications
      return {
        adminPhone: form.adminPhone,
        token: form.token || undefined,
        phoneId: form.phoneId,
        businessAccountId: form.businessAccountId,
        otpTemplate: form.otpTemplate,
        confirmationTemplate: form.confirmationTemplate,
        templateLanguage: form.templateLanguage,
        otpExpiryMinutes: form.otpExpiryMinutes.trim() === '' ? undefined : Number(form.otpExpiryMinutes),
        clearSecrets: form.clear,
      }
    }
    const form = forms.email
    return { accessKey: form.accessKey || undefined, toEmail: form.toEmail, clearSecrets: form.clear }
  }

  const testEmail = async (): Promise<TestReport> => {
    const accessKey = forms.email.accessKey || view.email.accessKey.value
    const toEmail = forms.email.toEmail.trim()
    const checks: TestCheck[] = [
      {
        id: 'environment',
        label: 'Environment',
        ok: true,
        level: 'ok',
        detail: `${view.environment.dataProvider === 'atlas' ? 'Atlas (production data)' : 'Mock data'} · ${view.environment.nodeEnv} · email: live`,
      },
      {
        id: 'access-key',
        label: 'Web3Forms access key',
        ok: !!accessKey,
        level: accessKey ? 'ok' : 'fail',
        detail: accessKey ? 'Saved or typed · used in this browser' : copy.testMissingLabel,
      },
      {
        id: 'to-email',
        label: 'Destination email',
        ok: !toEmail || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(toEmail),
        level: toEmail ? (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(toEmail) ? 'ok' : 'fail') : 'warn',
        detail: toEmail || 'Not set; Web3Forms uses the fallback sender address.',
      },
    ]
    if (!accessKey) {
      checks.push({ id: 'send', label: 'Test email', ok: false, level: 'fail', detail: copy.testMissingLabel })
      return reportFromChecks('email', checks)
    }
    try {
      const res = await fetch('https://api.web3forms.com/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          access_key: accessKey,
          subject: 'Saif Sports connection test',
          from_name: 'Saif Sports',
          name: 'Saif Sports',
          email: toEmail || view.email.toEmail || 'noreply@saif-sports.com',
          message:
            'This is a connection test from the Saif Sports Super-Admin settings page. No action is needed.',
        }),
      })
      const data = await res.json().catch(() => null)
      const detail = typeof data?.message === 'string' ? data.message.trim() : ''
      if (res.ok && data?.success === true) {
        checks.push({
          id: 'send',
          label: 'Test email',
          ok: true,
          level: 'ok',
          detail: detail || `Web3Forms accepted the message (HTTP ${res.status}).`,
        })
      } else {
        checks.push({
          id: 'send',
          label: 'Test email',
          ok: false,
          level: 'fail',
          detail: detail ? `${copy.testRejectedLabel} (HTTP ${res.status}). ${detail}` : `${copy.testRejectedLabel} (HTTP ${res.status}).`,
        })
      }
    } catch {
      checks.push({ id: 'send', label: 'Test email', ok: false, level: 'fail', detail: copy.testNetworkLabel })
    }
    return reportFromChecks('email', checks)
  }

  const test = async (section: IntegrationSection) => {
    if (testing) return
    setTesting(section)
    setNotice(null)
    setReport(null)

    if (section === 'email') {
      try {
        setReport(await testEmail())
      } catch {
        setReport(
          reportFromChecks('email', [
            { id: 'network', label: 'Test email', ok: false, level: 'fail', detail: copy.testNetworkLabel },
          ]),
        )
      } finally {
        setTesting(null)
      }
      return
    }

    try {
      const res = await authedFetch('/api/super-admin/integrations/test', {
        method: 'POST',
        session: true,
        body: JSON.stringify({ section, values: testValues(section) }),
      })
      const data = await res.json().catch(() => null)
      if (Array.isArray(data?.checks)) {
        setReport({
          section,
          ok: data.ok === true,
          level: data.level === 'ok' || data.level === 'warn' || data.level === 'fail' ? data.level : data.ok ? 'ok' : 'fail',
          message: typeof data.message === 'string' ? data.message : '',
          checks: data.checks,
          summary: data.summary,
        })
      } else {
        // Older/unknown response shape: keep the legacy single-line notice.
        const detail = typeof data?.message === 'string' ? data.message.trim() : ''
        setNotice({ section, tone: res.ok && data?.ok ? 'ok' : 'bad', text: detail || copy.testFailedTitle })
      }
    } catch {
      setReport(
        reportFromChecks(section, [
          { id: 'network', label: 'Network', ok: false, level: 'fail', detail: copy.testNetworkLabel },
        ]),
      )
    } finally {
      setTesting(null)
    }
  }

  const setMode = async (section: IntegrationSection, mode: 'mock' | 'live') => {
    if (modeBusy || mode === view.modes[section]) return
    setModeBusy(true)
    setNotice(null)
    setReport(null)
    try {
      const res = await authedFetch('/api/super-admin/integrations/mode', {
        method: 'POST',
        session: true,
        body: JSON.stringify({ section, mode }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data?.view) {
        setNotice({ tone: 'bad', text: errorText(data) })
        return
      }
      setView(data.view as IntegrationView)
      setForms(formsFromView(data.view as IntegrationView))
      setNotice({ tone: 'ok', text: copy.savedTitle })
    } catch {
      setNotice({ tone: 'bad', text: copy.failedLabel })
    } finally {
      setModeBusy(false)
    }
  }

  const copyWebhook = async () => {
    try {
      await navigator.clipboard.writeText(forms.payments.webhookUrl)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      // Clipboard can be blocked; the URL remains visible for manual copy.
    }
  }

  const fields = copy.fields
  const payments = forms.payments
  const notifications = forms.notifications
  const email = forms.email
  const savedAt = view.updatedAtLabel ?? copy.never
  const secretState = (key: 'keySecret' | 'webhookSecret' | 'token' | 'accessKey') => {
    if (key === 'keySecret') return view.payments.keySecret
    if (key === 'webhookSecret') return view.payments.webhookSecret
    if (key === 'token') return view.notifications.token
    return view.email.accessKey
  }

  return (
    <section className="mt-8 overflow-hidden rounded-[26px] border border-white/[0.08] bg-white/[0.02] ring-1 ring-white/[0.03]">
      <div className="border-b border-white/[0.07] px-5 py-5 sm:px-6">
        <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-red-300">{copy.heading}</p>
        <p className="mt-1.5 max-w-2xl text-[13px] font-semibold leading-relaxed text-white/55">{copy.body}</p>
        <p className="mt-3 flex items-center gap-1.5 text-[10px] font-bold text-white/35">
          <ShieldCheck aria-hidden className="h-3.5 w-3.5 text-emerald-300/70" />
          {copy.encryptionNote}
        </p>
        <p className="mt-1 text-[10px] font-semibold text-white/25">{copy.revealHint}</p>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-white/25 tabular-nums">
            {copy.lastSaved}: {savedAt}
            {view.updatedBy ? ` · ${view.updatedBy}` : ''}
          </p>
        </div>
        <div className="mt-4 rounded-2xl bg-black/20 p-3 ring-1 ring-white/[0.08]">
          <div className="flex items-center justify-between gap-2">
            <span className={labelClass}>
              {copy.tabs[active]} · {copy.providerLabel}
            </span>
            {modeBusy && <Loader2 aria-hidden className="h-4 w-4 animate-spin text-white/40" />}
          </div>
          {active === 'email' ? (
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/10 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.08em] text-emerald-200 ring-1 ring-emerald-400/30">
                <ShieldCheck aria-hidden className="h-3 w-3" />
                {copy.liveLabel}
              </span>
              <span className="text-[10px] font-semibold leading-snug text-white/35">{copy.liveOnlyHint}</span>
            </div>
          ) : (
            <>
              <div className="flex gap-1.5">
                <ProviderButton active={view.modes[active] === 'mock'} onClick={() => setMode(active, 'mock')}>
                  {copy.mockLabel}
                </ProviderButton>
                <ProviderButton active={view.modes[active] === 'live'} onClick={() => setMode(active, 'live')}>
                  {copy.liveLabel}
                </ProviderButton>
              </div>
              <p className="mt-2 text-[10px] font-semibold leading-snug text-white/35">
                {view.modes[active] === 'mock' ? copy.modeSectionMockHint : copy.modeSectionLiveHint}
              </p>
            </>
          )}
        </div>
        {!view.vaultDedicated && (
          <p className="mt-3 flex items-start gap-2 rounded-xl bg-amber-400/[0.07] px-3 py-2 text-[11px] font-semibold leading-snug text-amber-200/80 ring-1 ring-amber-400/20">
            <TriangleAlert aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            {copy.vaultWarning}
          </p>
        )}
      </div>

      <div className="grid grid-cols-2 gap-1 border-b border-white/[0.07] p-2 sm:grid-cols-3">
        {tabs.map(({ id, icon: Icon }) => {
          const on = id === active
          return (
            <button
              key={id}
              type="button"
              onClick={() => { setActive(id); setNotice(null); setReport(null) }}
              aria-pressed={on}
              className={`flex min-h-[52px] items-center justify-center gap-2 rounded-xl px-2 text-[11px] font-extrabold transition-all active:scale-[0.98] ${
                on
                  ? 'bg-white/[0.1] text-white ring-1 ring-white/20'
                  : 'text-white/45 hover:bg-white/[0.04] hover:text-white/75'
              }`}
            >
              <Icon aria-hidden className="h-4 w-4" />
              <span className="truncate">{copy.tabs[id]}</span>
            </button>
          )
        })}
      </div>

      <div className="p-4 sm:p-5">
        <div>
          <h2 className="text-lg font-black tracking-tight text-white">{copy.sections[active].title}</h2>
          <p className="mt-0.5 text-[12px] font-semibold leading-relaxed text-white/45">{copy.sections[active].body}</p>
        </div>

        {active === 'payments' && (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <TextField
              label={fields.keyId}
              value={payments.keyId}
              onChange={(value) => setForm('payments', { keyId: value })}
              autoComplete="off"
            />
            <div className="hidden sm:block" />
            <SecretField
              label={fields.keySecret}
              value={payments.keySecret}
              onChange={(value) => setSecret('payments', 'keySecret', value)}
              state={secretState('keySecret')}
              copy={copy}
              clearPending={payments.clear.includes('keySecret')}
              onToggleClear={() => toggleClear('payments', 'keySecret')}
            />
            <SecretField
              label={fields.webhookSecret}
              value={payments.webhookSecret}
              onChange={(value) => setSecret('payments', 'webhookSecret', value)}
              state={secretState('webhookSecret')}
              copy={copy}
              clearPending={payments.clear.includes('webhookSecret')}
              onToggleClear={() => toggleClear('payments', 'webhookSecret')}
            />
            <div className="sm:col-span-2">
              <span className={labelClass}>{copy.webhookUrlLabel}</span>
              <div className="flex items-stretch gap-2">
                <input
                  type="url"
                  value={payments.webhookUrl}
                  onChange={(event) => setForm('payments', { webhookUrl: event.target.value })}
                  placeholder="https://your-domain.com/api/payments/webhook"
                  autoComplete="off"
                  spellCheck={false}
                  suppressHydrationWarning
                  className={`${inputClass} min-w-0 flex-1 font-mono text-[12px]`}
                />
                <button
                  type="button"
                  onClick={copyWebhook}
                  className="flex min-h-[50px] shrink-0 items-center gap-1.5 rounded-xl px-3 text-[11px] font-extrabold text-white/60 ring-1 ring-white/10 transition-all hover:bg-white/[0.06] hover:text-white"
                >
                  {copied ? <Check aria-hidden className="h-3.5 w-3.5 text-emerald-300" /> : <Copy aria-hidden className="h-3.5 w-3.5" />}
                  {copied ? copy.copiedLabel : copy.copyLabel}
                </button>
              </div>
              <p className="mt-1.5 text-[10px] font-semibold leading-snug text-white/35">{copy.webhookUrlHint}</p>
            </div>
          </div>
        )}

        {active === 'notifications' && (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <TextField
              label={fields.adminPhone}
              value={notifications.adminPhone}
              onChange={(value) => setForm('notifications', { adminPhone: value })}
              placeholder={copy.placeholders.adminPhone}
              hint={copy.hints.adminPhone}
              autoComplete="tel"
            />
            <TextField
              label={fields.phoneId}
              value={notifications.phoneId}
              onChange={(value) => setForm('notifications', { phoneId: value })}
              placeholder={copy.placeholders.phoneId}
              hint={copy.hints.phoneId}
            />
            <SecretField
              label={fields.token}
              value={notifications.token}
              onChange={(value) => setSecret('notifications', 'token', value)}
              state={secretState('token')}
              copy={copy}
              clearPending={notifications.clear.includes('token')}
              onToggleClear={() => toggleClear('notifications', 'token')}
              hint={copy.hints.token}
            />
            <TextField
              label={fields.businessAccountId}
              value={notifications.businessAccountId}
              onChange={(value) => setForm('notifications', { businessAccountId: value })}
              placeholder={copy.placeholders.businessAccountId}
              hint={copy.hints.businessAccountId}
            />
            <TextField
              label={fields.otpTemplate}
              value={notifications.otpTemplate}
              onChange={(value) => setForm('notifications', { otpTemplate: value })}
              placeholder={copy.placeholders.otpTemplate}
              hint={copy.hints.otpTemplate}
            />
            <TextField
              label={fields.confirmationTemplate}
              value={notifications.confirmationTemplate}
              onChange={(value) => setForm('notifications', { confirmationTemplate: value })}
              placeholder={copy.placeholders.confirmationTemplate}
              hint={copy.hints.confirmationTemplate}
            />
            <TextField
              label={fields.templateLanguage}
              value={notifications.templateLanguage}
              onChange={(value) => setForm('notifications', { templateLanguage: value })}
              placeholder={copy.placeholders.templateLanguage}
              hint={copy.hints.templateLanguage}
            />
            <TextField
              label={fields.otpExpiry}
              value={notifications.otpExpiryMinutes}
              onChange={(value) => setForm('notifications', { otpExpiryMinutes: value })}
              placeholder={copy.placeholders.otpExpiry}
              hint={copy.hints.otpExpiry}
              type="number"
            />
          </div>
        )}

        {active === 'email' && (
          <>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <SecretField
                label={fields.accessKey}
                value={email.accessKey}
                onChange={(value) => setSecret('email', 'accessKey', value)}
                state={secretState('accessKey')}
                copy={copy}
                clearPending={email.clear.includes('accessKey')}
                onToggleClear={() => toggleClear('email', 'accessKey')}
              />
              <TextField
                label={fields.toEmail}
                value={email.toEmail}
                onChange={(value) => setForm('email', { toEmail: value })}
                autoComplete="email"
              />
            </div>
            <p className="mt-2 text-[10px] font-semibold leading-snug text-amber-200/60">
              {copy.emailServerHint}
            </p>
          </>
        )}

        {notice && (notice.section === undefined || notice.section === active) && (
          <p
            role={notice.tone === 'ok' ? 'status' : 'alert'}
            className={`mt-4 rounded-xl px-3.5 py-2.5 text-[12px] font-bold ring-1 ${
              notice.tone === 'ok'
                ? 'bg-emerald-400/10 text-emerald-200 ring-emerald-400/25'
                : 'bg-red/10 text-red-200 ring-red/30'
            }`}
          >
            {notice.text}
          </p>
        )}

        {report && report.section === active && (
          <div
            role={report.level === 'fail' ? 'alert' : 'status'}
            className={`mt-4 rounded-xl px-3.5 py-3 ring-1 ${
              report.level === 'fail'
                ? 'bg-red/[0.06] ring-red/25'
                : report.level === 'warn'
                  ? 'bg-amber-400/[0.06] ring-amber-400/25'
                  : 'bg-emerald-400/[0.06] ring-emerald-400/25'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p
                className={`text-[12px] font-black ${
                  report.level === 'fail' ? 'text-red-200' : report.level === 'warn' ? 'text-amber-100' : 'text-emerald-100'
                }`}
              >
                {report.level === 'fail' ? copy.testFailedTitle : copy.testOkTitle}
              </p>
              {report.summary && (
                <span className="rounded-full bg-black/20 px-2 py-0.5 text-[10px] font-black text-white/55 tabular-nums ring-1 ring-white/10">
                  {report.summary.passed}/{report.summary.total}
                </span>
              )}
            </div>
            <ul className="mt-2.5 space-y-2">
              {report.checks.map((check) => (
                <li key={check.id} className="flex items-start gap-2">
                  <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center">
                    {check.level === 'ok' ? (
                      <Check aria-hidden className="h-3.5 w-3.5 text-emerald-300" strokeWidth={3} />
                    ) : check.level === 'warn' ? (
                      <TriangleAlert aria-hidden className="h-3.5 w-3.5 text-amber-300" />
                    ) : (
                      <X aria-hidden className="h-3.5 w-3.5 text-red-300" strokeWidth={3} />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-extrabold text-white/80">{check.label}</p>
                    <p className="mt-0.5 break-words text-[11px] font-semibold leading-snug text-white/45">{check.detail}</p>
                  </div>
                </li>
              ))}
            </ul>
            {report.message && (
              <p className="mt-2.5 border-t border-white/10 pt-2 text-[11px] font-bold leading-snug text-white/55">
                {report.message}
              </p>
            )}
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => save(active)}
            disabled={busy !== null}
            className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-red px-5 text-[13px] font-black text-white shadow-[0_8px_28px_rgba(220,38,38,0.4)] transition-all hover:brightness-110 active:scale-[0.99] disabled:opacity-60 sm:flex-none sm:min-w-[170px]"
          >
            {busy === active && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />}
            {busy === active ? copy.savingLabel : copy.saveLabel}
          </button>
          <button
            type="button"
            onClick={() => test(active)}
            disabled={testing !== null}
            className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-white/[0.04] px-4 text-[12px] font-extrabold text-white/65 ring-1 ring-white/10 transition-all hover:bg-white/[0.07] hover:text-white active:scale-[0.99] disabled:opacity-50"
          >
            {testing === active && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />}
            {testing === active ? copy.testingLabel : copy.testLabel}
          </button>
        </div>
        <p className="mt-2 text-[10px] font-semibold leading-snug text-white/35">{copy.testHint}</p>
      </div>
    </section>
  )
}
