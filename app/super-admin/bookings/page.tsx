import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { getUi } from '@/data/site'
import { BookingsConsole } from '@/components/super-admin/bookings-console'

export const dynamic = 'force-dynamic'

// Staff bookings home - the same console the Super-Admin uses, mounted on
// the Super-Admin URL. The Admin console lives at /admin/bookings.
export default async function SuperAdminBookingsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; date?: string; month?: string; q?: string; phone?: string; status?: string }>
}) {
  const jar = await cookies()
  const { sessionUser, refreshBoost, refreshCookieName } = await import('@/lib/auth.js')
  const session =
    (await sessionUser(jar.get('saif_access')?.value)) ?? (await refreshBoost(jar.get(refreshCookieName())?.value))
  if (!session || (session.role !== 'admin' && session.role !== 'super-admin')) {
    // Players bounce to their own dashboard, strangers to the staff door.
    redirect(session ? '/dashboard' : '/super-admin/login')
  }

  const [ui, sp] = await Promise.all([getUi(), searchParams])
  return (
    <BookingsConsole
      basePath="/super-admin"
      heading={ui.staff.bookingsHeading}
      body={ui.staff.bookingsBody}
      searchParams={sp}
    />
  )
}
