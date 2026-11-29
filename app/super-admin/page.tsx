import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'

export const dynamic = 'force-dynamic'

// The console landing opens on Money. Players/Admins/Super-Admins are their
// own pages now; this route only routes staff to the first working screen.
export default async function SuperAdminPage() {
  const jar = await cookies()
  const { sessionUser, refreshBoost, refreshCookieName } = await import('@/lib/auth.js')
  const session =
    (await sessionUser(jar.get('saif_access')?.value)) ?? (await refreshBoost(jar.get(refreshCookieName())?.value))
  if (!session || (session.role !== 'admin' && session.role !== 'super-admin')) {
    redirect(session ? '/dashboard' : '/super-admin/login')
  }
  redirect(session.role === 'admin' ? '/super-admin/bookings' : '/super-admin/money')
}
