import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { getSuperAdmins, getUi } from '@/data/site'
import { SuperAdminsManager } from '@/components/super-admin/super-admins-manager'

export const dynamic = 'force-dynamic'

// Main Super-Admin only. Other Super-Admins can use the rest of the console
// but cannot see or manage the team.
export default async function SuperAdminsPage() {
  const jar = await cookies()
  const { sessionUser, refreshBoost, refreshCookieName } = await import('@/lib/auth.js')
  const session =
    (await sessionUser(jar.get('saif_access')?.value)) ?? (await refreshBoost(jar.get(refreshCookieName())?.value))
  if (!session) redirect('/super-admin/login')
  if (session.role !== 'super-admin') redirect('/admin/bookings')
  if (session.user.isMainSuperAdmin !== true) redirect('/super-admin')

  const [ui, superAdmins] = await Promise.all([getUi(), getSuperAdmins()])
  return (
    <section className="mx-auto max-w-5xl px-4 py-6">
      <SuperAdminsManager
        initial={superAdmins}
        currentId={session.id}
        copy={ui.staff.superAdmins}
      />
    </section>
  )
}
