import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { getUi } from '@/data/site'

export const dynamic = 'force-dynamic'

// Super-admin console root. Role-gated: players and strangers bounce to
// the staff door. Navigation lives in the hamburger drawer (StaffChrome);
// the catalog + settings screens mount here next.
export default async function SuperAdminPage() {
  const jar = await cookies()
  const { sessionUser, refreshBoost, refreshCookieName } = await import('@/lib/auth.js')
  const session =
    (await sessionUser(jar.get('saif_access')?.value)) ?? (await refreshBoost(jar.get(refreshCookieName())?.value))
  if (!session || (session.role !== 'admin' && session.role !== 'super-admin')) {
    // Players bounce to their own dashboard, strangers to the staff door.
    redirect(session ? '/dashboard' : '/super-admin/login')
  }

  const ui = await getUi()

  return (
    <section className="mx-auto max-w-5xl px-4 py-6">
      <p className="text-xs font-bold uppercase tracking-wide text-red-300">{ui.staff.drawerLabel}</p>
      <h1 className="mt-1 text-2xl font-extrabold">{ui.staff.title}</h1>
      <p className="mt-1 text-sm text-white/60">{ui.staff.body}</p>
    </section>
  )
}
