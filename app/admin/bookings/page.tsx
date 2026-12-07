import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { getSports, getUi } from '@/data/site'
import { venueToday } from '@/lib/venue-time.js'
import { adminSheetCopy } from '@/lib/admin-copy.js'
import { BookingsConsole } from '@/components/super-admin/bookings-console'
import { NewBookingButton } from '@/components/admin/new-booking-button'

export const dynamic = 'force-dynamic'

// Admin bookings - BRIEF 7.1 "Ongoing Orders / Pending Payments (entry
// page)". It runs the very same console the Super-Admin uses (month
// calendar with live dots, day navigation, counter search, paging, order
// rows with their money), scoped to the two categories the brief gives
// the Admin: Active (ongoing bookings) and Pending (money still owed).
// The forever history - All, Paid, Cancelled, Refund done - is a
// Super-Admin page (BRIEF 7.2 Transactions Calendar).
//
// The Admin also books at the counter (STACK 15): the same walk-in sheet
// with the cash/GPay hand and extra charges, but only on the Admin's own
// pages.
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

  const [ui, sp, sports] = await Promise.all([getUi(), searchParams, getSports()])
  const day =
    typeof sp.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : venueToday()

  return (
    <BookingsConsole
      basePath="/admin"
      heading={ui.staff.adminOps.bookingsHeading}
      body={ui.staff.adminOps.bookingsBody}
      tabs={['ongoing', 'paid', 'pending']}
      defaultStatus="ongoing"
      searchParams={sp}
      action={
        <NewBookingButton
          date={day}
          sports={sports.map((s: { slug: string; name: string }) => ({ slug: s.slug, name: s.name }))}
          copy={adminSheetCopy(ui)}
          label={ui.staff.adminOps.newBookingLabel}
        />
      }
    />
  )
}
