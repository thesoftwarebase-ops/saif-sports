import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { getUi } from '@/data/site'
import { PlayerCreateForm } from '@/components/super-admin/player-create-form'

export const dynamic = 'force-dynamic'

export default async function NewPlayerPage({
  searchParams,
}: {
  searchParams: Promise<{ name?: string; phone?: string }>
}) {
  const jar = await cookies()
  const { sessionUser, refreshBoost, refreshCookieName } = await import('@/lib/auth.js')
  const session =
    (await sessionUser(jar.get('saif_access')?.value)) ?? (await refreshBoost(jar.get(refreshCookieName())?.value))
  if (!session) redirect('/super-admin/login')
  if (session.role !== 'super-admin') redirect('/admin/bookings')

  const sp = await searchParams
  const initialName = typeof sp.name === 'string' ? sp.name.trim().slice(0, 100) : ''
  const initialPhone = typeof sp.phone === 'string' ? sp.phone.trim().slice(0, 20) : ''
  const ui = await getUi()
  const detail = ui.staff.playerDetail
  return (
    <section className="mx-auto max-w-5xl px-4 py-6">
      <PlayerCreateForm
        initialName={initialName}
        initialPhone={initialPhone}
        copy={{
          ...ui.staff.playerCreate,
          nameLabel: detail.nameLabel,
          namePlaceholder: detail.namePlaceholder,
          phoneLabel: detail.phoneLabel,
          phonePlaceholder: detail.phonePlaceholder,
          emailLabel: detail.emailLabel,
          emailPlaceholder: detail.emailPlaceholder,
          taglineLabel: detail.taglineLabel,
          taglinePlaceholder: detail.taglinePlaceholder,
          passwordLabel: detail.passwordLabel,
          passwordHint: detail.passwordHint,
        }}
      />
    </section>
  )
}
