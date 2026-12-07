import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { getAvatars, getPlayersDirectory, getUi } from '@/data/site'
import { PlayersDirectory } from '@/components/super-admin/players-directory'

export const dynamic = 'force-dynamic'

const PAGE_SIZE = 12
const SORTS = ['newest', 'oldest', 'name', 'nameDesc', 'phone'] as const
const KINDS = ['all', 'registered', 'manual', 'unregistered'] as const
type Sort = (typeof SORTS)[number]
type Kind = (typeof KINDS)[number]

// Admin players directory - the Super-Admin directory without the
// management actions (creating players and editing accounts stay with the
// Super-Admin). Read-only here: an Admin can find a player, not a
// Super-Admin power.
export default async function AdminPlayersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string; sort?: string; kind?: string }>
}) {
  const jar = await cookies()
  const { sessionUser, refreshBoost, refreshCookieName } = await import('@/lib/auth.js')
  const session =
    (await sessionUser(jar.get('saif_access')?.value)) ?? (await refreshBoost(jar.get(refreshCookieName())?.value))
  if (!session) redirect('/admin/login')
  if (session.role === 'super-admin') redirect('/super-admin/money')
  if (session.role !== 'admin') redirect('/dashboard')

  const sp = await searchParams
  const query = typeof sp.q === 'string' ? sp.q.trim().slice(0, 80) : ''
  const sort: Sort = (SORTS as readonly string[]).includes(sp.sort ?? '') ? (sp.sort as Sort) : 'newest'
  const kind: Kind = (KINDS as readonly string[]).includes(sp.kind ?? '') ? (sp.kind as Kind) : 'all'
  const requestedPage = typeof sp.page === 'string' ? parseInt(sp.page, 10) : 1

  const [ui, directory, avatars] = await Promise.all([
    getUi(),
    getPlayersDirectory({ page: requestedPage, pageSize: PAGE_SIZE, query, sort, kind }),
    getAvatars(),
  ])
  const avatarPathById = new Map(avatars.map((a: { id: string; path: string }) => [a.id, a.path]))
  const bgSwatches = new Map(ui.profile.avatarBgOptions.map((option: { id: string; swatch: string }) => [option.id, option.swatch]))
  const players = directory.items.map((player: { avatarId: string | null; avatarBg: string | null }) => ({
    ...player,
    avatarPath: player.avatarId ? (avatarPathById.get(player.avatarId) ?? null) : null,
    avatarBgSwatch: player.avatarBg ? (bgSwatches.get(player.avatarBg) ?? null) : null,
  }))

  return (
    <section className="mx-auto max-w-6xl px-4 py-6">
      <PlayersDirectory
        players={players}
        copy={ui.staff.players}
        canManage={false}
        total={directory.total}
        allTotal={directory.allTotal}
        registeredTotal={directory.registeredTotal}
        manualTotal={directory.manualTotal}
        unregisteredTotal={directory.unregisteredTotal}
        newThisMonth={directory.newThisMonth}
        page={directory.page}
        pages={directory.pages}
        pageSize={directory.pageSize}
        query={directory.query}
        sort={directory.sort}
        kind={directory.kind}
      />
    </section>
  )
}
