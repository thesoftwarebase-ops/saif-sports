import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import type { ReactNode } from 'react'

export const dynamic = 'force-dynamic'

export default async function SiteConfigLayout({ children }: { children: ReactNode }) {
  const jar = await cookies()
  const { sessionUser, refreshBoost, refreshCookieName } = await import('@/lib/auth.js')
  const session =
    (await sessionUser(jar.get('saif_access')?.value)) ?? (await refreshBoost(jar.get(refreshCookieName())?.value))
  if (!session) redirect('/super-admin/login')
  if (session.role !== 'super-admin') redirect('/admin/bookings')
  return <section className="mx-auto max-w-6xl px-4 py-6">{children}</section>
}
