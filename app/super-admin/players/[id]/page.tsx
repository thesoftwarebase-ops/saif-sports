import Link from 'next/link'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { PlayerDetail } from '@/components/super-admin/player-detail'
import { getAvatars, getPlayerAdminDetail, getUi } from '@/data/site'

export const dynamic = 'force-dynamic'

// Player room: staff can read every account, booking, payment and charge for
// one phone. Only Super-Admins get the mutating controls.
export default async function SuperAdminPlayerPage({ params }: { params: Promise<{ id: string }> }) {
  const jar = await cookies()
  const { sessionUser, refreshBoost, refreshCookieName } = await import('@/lib/auth.js')
  const session =
    (await sessionUser(jar.get('saif_access')?.value)) ?? (await refreshBoost(jar.get(refreshCookieName())?.value))
  if (!session || (session.role !== 'admin' && session.role !== 'super-admin')) {
    redirect(session ? '/dashboard' : '/super-admin/login')
  }

  const { id } = await params
  let decoded = id
  try {
    decoded = decodeURIComponent(id)
  } catch {
    decoded = id
  }
  const { normalizePhone } = await import('@/lib/phone.js')
  const phone = normalizePhone(decoded)
  const [ui, avatars, detail] = await Promise.all([
    getUi(),
    getAvatars(),
    phone ? getPlayerAdminDetail(phone) : Promise.resolve(null),
  ])
  const staff = ui.staff

  if (!detail) {
    return (
      <section className="mx-auto max-w-5xl px-4 py-6">
        <Link
          href="/super-admin/players"
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-2 text-[12px] font-extrabold text-white/45 transition-colors hover:text-white"
        >
          <ArrowLeft aria-hidden className="h-4 w-4" />
          {staff.playerDetail.backLabel}
        </Link>
        <p role="alert" className="mt-4 rounded-2xl bg-red/10 px-4 py-3 text-sm font-bold text-red-200 ring-1 ring-red/40">
          {staff.playerDetail.missingLabel}
        </p>
      </section>
    )
  }

  const avatarPath = detail.player?.avatarId
    ? ((avatars as Array<{ id: string; path: string }>).find((avatar) => avatar.id === detail.player?.avatarId)?.path ?? null)
    : null

  return (
    <section className="mx-auto max-w-5xl px-4 py-6">
      <PlayerDetail
        detail={detail}
        avatarPath={avatarPath}
        avatars={avatars as Array<{ id: string; path: string; alt: string }>}
        avatarBgOptions={ui.profile.avatarBgOptions}
        copy={staff.playerDetail}
        canManage={session.role === 'super-admin'}
      />
    </section>
  )
}
