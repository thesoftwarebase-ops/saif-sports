import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { getUi } from '@/data/site'

export const dynamic = 'force-dynamic'

export default async function PendingPage() {
  const jar = await cookies()
  const { sessionUser, refreshBoost, refreshCookieName } = await import('@/lib/auth.js')
  const session =
    (await sessionUser(jar.get('saif_access')?.value)) ?? (await refreshBoost(jar.get(refreshCookieName())?.value))
  if (!session) redirect('/login')
  // Players only — staff use a separate profile/tab.
  if (session.role !== 'player') redirect('/super-admin')
  const ui = await getUi()
  return (
    <>
      <section className="mx-auto max-w-5xl px-4 py-10">
      <h1 className="text-2xl font-extrabold">{ui.stubs.pending.heading}</h1>
      <p className="mt-2 text-sm text-white/60">{ui.stubs.pending.body}</p>
    </section>
    </>
  )
}
