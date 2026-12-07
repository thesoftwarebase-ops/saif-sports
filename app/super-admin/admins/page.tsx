import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { getAdmins, getUi } from '@/data/site'
import { AdminsManager } from '@/components/super-admin/admins-manager'

export const dynamic = 'force-dynamic'

export default async function AdminsPage() {
  const jar = await cookies()
  const { sessionUser, refreshBoost, refreshCookieName } = await import('@/lib/auth.js')
  const session =
    (await sessionUser(jar.get('saif_access')?.value)) ?? (await refreshBoost(jar.get(refreshCookieName())?.value))
  if (!session) redirect('/super-admin/login')
  if (session.role !== 'super-admin') redirect('/admin/bookings')

  const [ui, admins] = await Promise.all([getUi(), getAdmins()])
  return (
    <section className="mx-auto max-w-6xl px-4 py-6">
      <AdminsManager initial={admins} copy={ui.staff.admins} />
    </section>
  )
}
