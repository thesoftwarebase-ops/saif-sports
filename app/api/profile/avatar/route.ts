import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { z } from 'zod'

/*
 * POST /api/profile/avatar — sets the player's avatar + backdrop. Session
 * required; avatarId must be a built-in avatar, avatarBg one of the mock
 * backdrops (or null). Either field may be sent alone. Works on mock rows
 * and the Atlas `users` collection alike.
 */

const bodySchema = z.object({
  avatarId: z.string().min(1).max(50).optional(),
  avatarBg: z.string().min(1).max(30).nullable().optional(),
})

export async function POST(request: Request) {
  const jar = await cookies()
  const { sessionUser } = await import('@/lib/auth.js')
  const session = await sessionUser(jar.get('saif_access')?.value)
  if (!session || session.role !== 'player') {
    return NextResponse.json({ ok: false, code: 'unauthorized' }, { status: 401 })
  }

  const { verifyCsrf } = await import('@/lib/csrf.js')
  if (!verifyCsrf(request)) {
    return NextResponse.json({ ok: false, code: 'csrf' }, { status: 403 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ ok: false, code: 'bad-body' }, { status: 400 })
  }

  const parsed = bodySchema.safeParse(body)
  if (!parsed.success || (parsed.data.avatarId === undefined && parsed.data.avatarBg === undefined)) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }

  const { getAvatars, getUi } = await import('@/data/site')
  const [avatars, ui] = await Promise.all([getAvatars(), getUi()])
  const patch: { avatarId?: string | null; avatarBg?: string | null } = {}
  if (parsed.data.avatarId !== undefined) {
    const picked = avatars.find((a: { id: string }) => a.id === parsed.data.avatarId)
    if (!picked) {
      return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
    }
    patch.avatarId = picked.id
  }
  if (parsed.data.avatarBg !== undefined) {
    const allowed = ui.profile.avatarBgOptions.map((o: { id: string }) => o.id)
    if (parsed.data.avatarBg !== null && !allowed.includes(parsed.data.avatarBg)) {
      return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
    }
    patch.avatarBg = parsed.data.avatarBg
  }

  if (process.env.DATA_PROVIDER === 'atlas') {
    try {
      const { getDb } = await import('@/lib/db')
      const db = await getDb()
      await db.collection('users').updateOne({ _id: session.id }, { $set: patch })
    } catch {
      return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
    }
  } else {
    const { users } = await import('@/data/mock/people/users.js')
    const row = users.find((u) => u.id === session.id)
    if (!row) {
      return NextResponse.json({ ok: false, code: 'no-account' }, { status: 404 })
    }
    Object.assign(row, patch)
  }

  const finalId = patch.avatarId ?? session.user.avatarId ?? null
  const finalBg = (patch.avatarBg !== undefined ? patch.avatarBg : session.user.avatarBg) ?? null
  const avatarPath = finalId ? avatars.find((a: { id: string }) => a.id === finalId)?.path ?? null : null
  const bgSwatch = finalBg ? ui.profile.avatarBgOptions.find((o: { id: string }) => o.id === finalBg)?.swatch ?? null : null
  const { logAudit } = await import('@/lib/audit.js')
  await logAudit({ actor: session.id, action: 'profile.avatar', meta: { avatarId: finalId, avatarBg: finalBg } })
  return NextResponse.json({ ok: true, avatarId: finalId, avatarPath, avatarBg: finalBg, bgSwatch }, { status: 200 })
}
