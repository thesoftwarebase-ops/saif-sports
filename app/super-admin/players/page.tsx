import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { getPlayers, getUi } from '@/data/site'
import { PlayersDirectory } from '@/components/super-admin/players-directory'

export const dynamic = 'force-dynamic'

export default async function PlayersPage() {
  const jar = await cookies()
  const { sessionUser, refreshBoost, refreshCookieName } = await import('@/lib/auth.js')
  const session =
    (await sessionUser(jar.get('saif_access')?.value)) ?? (await refreshBoost(jar.get(refreshCookieName())?.value))
  if (!session) redirect('/super-admin/login')
  if (session.role !== 'admin' && session.role !== 'super-admin') redirect('/dashboard')

  const [ui, players] = await Promise.all([getUi(), getPlayers()])
  return (
    <section className="mx-auto max-w-5xl px-4 py-6">
      <PlayersDirectory players={players} copy={ui.staff.players} />
    </section>
  )
}
