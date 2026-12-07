import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { getEnquiries, getUi } from '@/data/site'
import {
  EnquiriesInbox,
  type InboxEnquiry,
} from '@/components/super-admin/enquiries-inbox'

export const dynamic = 'force-dynamic'

function formatReceived(iso: string) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Kolkata',
  }).format(date)
}

export default async function SuperAdminEnquiriesPage() {
  const jar = await cookies()
  const { sessionUser, refreshBoost, refreshCookieName } = await import('@/lib/auth.js')
  const session =
    (await sessionUser(jar.get('saif_access')?.value)) ??
    (await refreshBoost(jar.get(refreshCookieName())?.value))
  if (!session) redirect('/super-admin/login')
  if (session.role !== 'super-admin') {
    redirect(session.role === 'admin' ? '/admin/bookings' : '/dashboard')
  }

  const [ui, rows, integrations] = await Promise.all([
    getUi(),
    getEnquiries(),
    import('@/lib/integrations.js')
      .then((module) => module.getIntegrationConfig())
      .catch(() => null),
  ])
  const items: InboxEnquiry[] = (rows as Array<Omit<InboxEnquiry, 'receivedLabel'>>)
    .slice()
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((enquiry) => ({
      ...enquiry,
      receivedLabel: formatReceived(enquiry.createdAt),
    }))
  const emailReady = Boolean(integrations?.email?.accessKey)

  return (
    <section className="mx-auto max-w-5xl px-4 py-6">
      <EnquiriesInbox
        items={items}
        copy={ui.staff.enquiries}
        emailReady={emailReady}
      />
    </section>
  )
}
