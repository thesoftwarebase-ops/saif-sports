import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { getUi } from '@/data/site'
import { BookingsConsole } from '@/components/super-admin/bookings-console'

export const dynamic = 'force-dynamic'

// Admin bookings history - the same console as the Super-Admin (month
// calendar with live dots, status tabs, search, paging, order rooms),
// mounted on the Admin URL so the Admin never walks a Super-Admin path.
export default async function AdminBookingsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; date?: string; month?: string; q?: string; phone?: string; status?: string }>
}) {
  const jar = await cookies()
  const { sessionUser, refreshBoost, refreshCookieName } = await import('@/lib/auth.js')
  const session =
    (await sessionUser(jar.get('saif_access')?.value)) ?? (await refreshBoost(jar.get(refreshCookieName())?.value))
  if (!session) redirect('/admin/login')
  if (session.role === 'super-admin') redirect('/super-admin/money')
  if (session.role !== 'admin') redirect('/dashboard')

  const [ui, sp] = await Promise.all([getUi(), searchParams])
  return (
    <BookingsConsole
      basePath="/admin"
      heading={ui.staff.adminOps.bookingsHeading}
      body={ui.staff.adminOps.bookingsBody}
      searchParams={sp}
    />
  )
}
