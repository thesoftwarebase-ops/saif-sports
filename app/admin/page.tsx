import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { getUi } from '@/data/site'
import { BookingsConsole } from '@/components/super-admin/bookings-console'

export const dynamic = 'force-dynamic'

// Admin bookings - BRIEF 7.1 "Ongoing Orders / Pending Payments (entry
// page)". It runs the very same console the Super-Admin uses (month
// calendar with live dots, day navigation, counter search, paging, order
// rows with their money), scoped to the two categories the brief gives
// the Admin: Active (ongoing bookings) and Pending (money still owed).
// The forever history - All, Paid, Cancelled, Refund done - is a
// Super-Admin page (BRIEF 7.2 Transactions Calendar).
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
      tabs={['active', 'pending']}
      defaultStatus="active"
      searchParams={sp}
    />
  )
}
