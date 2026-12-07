import Link from 'next/link'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { ArrowLeft, CalendarDays, Phone, UserRound } from 'lucide-react'
import { getUi } from '@/data/site'
import { AdminPasswordForm } from '@/components/admin/admin-password-form'

export const dynamic = 'force-dynamic'

const dateFmt = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
})

const stampFmt = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'UTC',
})

function asDate(value: unknown) {
  if (value instanceof Date) return Number.isFinite(value.getTime()) ? value : null
  if (typeof value !== 'string' || !value) return null
  const parsed = new Date(value)
  return Number.isFinite(parsed.getTime()) ? parsed : null
}

// Admin profile: own account details and the Admin's own password. The
// Super-Admin keeps account management (name, phone, resets) on the Admins
// screen; an Admin never edits another account from here.
export default async function AdminProfilePage() {
  const jar = await cookies()
  const { sessionUser, refreshBoost, refreshCookieName } = await import('@/lib/auth.js')
  const session =
    (await sessionUser(jar.get('saif_access')?.value)) ?? (await refreshBoost(jar.get(refreshCookieName())?.value))
  if (!session) redirect('/admin/login')
  if (session.role === 'super-admin') redirect('/super-admin/money')
  if (session.role !== 'admin') redirect('/dashboard')

  const ui = await getUi()
  const c = ui.staff.adminProfile
  const user = session.user
  const name = typeof user.username === 'string' && user.username ? user.username : 'Admin'
  const phone = typeof user.phone === 'string' ? user.phone : ''
  const joined = asDate(user.createdAt)
  const lastLogin = asDate(user.lastLoginAt)
  const accountId = session.id

  return (
    <section className="mx-auto max-w-4xl px-4 py-6">
      <Link
        href="/admin"
        className="inline-flex min-h-[44px] items-center gap-2 rounded-full px-2 text-[13px] font-bold text-white/50 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red"
      >
        <ArrowLeft aria-hidden className="h-4 w-4" />
        {c.backLabel}
      </Link>

      <div className="mt-4 rounded-[26px] bg-gradient-to-br from-blue/60 via-white/10 to-red/60 p-[1.5px] shadow-[0_20px_70px_rgba(31,58,147,0.3)] ring-1 ring-white/10">
        <div className="relative overflow-hidden rounded-[24px] bg-[#081126]/95 p-5 backdrop-blur md:p-7">
          <span
            aria-hidden
            className="pointer-events-none absolute inset-x-8 top-0 h-[2px] rounded-full bg-gradient-to-r from-transparent via-red/60 to-transparent"
          />
          <div className="flex items-center gap-4">
            <span
              aria-hidden
              className="relative flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-red to-[#a31212] text-2xl font-extrabold text-white shadow-[0_10px_32px_rgba(220,38,38,0.45)] ring-1 ring-white/25"
            >
              {name.slice(0, 1).toUpperCase()}
            </span>
            <div className="min-w-0">
              <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-blue-200/70">
                {ui.staff.roleAdminLabel}
              </p>
              <h1 className="mt-1 truncate text-3xl font-black tracking-tight text-white">{name}</h1>
              <p className="mt-1 text-[13px] font-semibold text-white/50">{phone}</p>
            </div>
          </div>

          <div className="mt-5 grid gap-2.5 sm:grid-cols-3">
            <div className="rounded-2xl bg-white/[0.03] px-4 py-3 ring-1 ring-white/[0.07]">
              <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-white/40">{c.joinedLabel}</p>
              <p className="mt-1 text-[14px] font-extrabold text-white">{joined ? dateFmt.format(joined) : '—'}</p>
            </div>
            <div className="rounded-2xl bg-white/[0.03] px-4 py-3 ring-1 ring-white/[0.07]">
              <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-white/40">{c.lastLoginLabel}</p>
              <p className="mt-1 text-[14px] font-extrabold text-white">
                {lastLogin ? stampFmt.format(lastLogin) : c.neverSignedInLabel}
              </p>
            </div>
            <div className="rounded-2xl bg-white/[0.03] px-4 py-3 ring-1 ring-white/[0.07]">
              <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-white/40">{c.accountIdLabel}</p>
              <p className="mt-1 truncate font-mono text-[12px] font-bold text-white/80">{accountId}</p>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div className="rounded-[24px] bg-white/[0.03] p-5 ring-1 ring-white/10">
          <div className="flex items-center gap-2.5">
            <UserRound aria-hidden className="h-4 w-4 text-red-200" />
            <h2 className="text-lg font-extrabold tracking-tight text-white">{c.detailsHeading}</h2>
          </div>
          <dl className="mt-4 space-y-2.5 text-[13px]">
            <div className="flex items-center justify-between gap-3">
              <dt className="font-bold text-white/50">{c.nameLabel}</dt>
              <dd className="truncate font-extrabold text-white">{name}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="inline-flex items-center gap-1.5 font-bold text-white/50">
                <Phone aria-hidden className="h-3.5 w-3.5" />
                {c.phoneLabel}
              </dt>
              <dd className="font-extrabold tabular-nums text-white">{phone}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="font-bold text-white/50">{c.roleLabel}</dt>
              <dd className="rounded-full bg-red/15 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.14em] text-red-200 ring-1 ring-red/40">
                {c.roleValue}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="inline-flex items-center gap-1.5 font-bold text-white/50">
                <CalendarDays aria-hidden className="h-3.5 w-3.5" />
                {c.accessHeading}
              </dt>
              <dd className="text-right font-bold text-white/75">{c.accessBody}</dd>
            </div>
          </dl>
        </div>

        <AdminPasswordForm
          copy={{
            heading: c.passwordHeading,
            body: c.passwordBody,
            currentPasswordLabel: c.currentPasswordLabel,
            currentPasswordPlaceholder: c.currentPasswordPlaceholder,
            newPasswordLabel: c.newPasswordLabel,
            newPasswordPlaceholder: c.newPasswordPlaceholder,
            passwordSaveLabel: c.passwordSaveLabel,
            passwordSavingLabel: c.passwordSavingLabel,
            passwordSavedTitle: c.passwordSavedTitle,
            passwordSavedBody: c.passwordSavedBody,
            passwordInvalidCurrent: c.passwordInvalidCurrent,
            passwordInvalidNew: c.passwordInvalidNew,
            showPasswordLabel: c.showPasswordLabel,
            hidePasswordLabel: c.hidePasswordLabel,
          }}
        />
      </div>

      <p className="mt-4 rounded-2xl bg-amber-400/[0.05] px-4 py-3 text-[12px] font-semibold leading-relaxed text-amber-100/65 ring-1 ring-amber-300/20">
        {c.securityBody}
      </p>
    </section>
  )
}
