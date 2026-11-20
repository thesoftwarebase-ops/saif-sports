import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { profileDetailsInputSchema } from '@/data/schemas'

/*
 * POST /api/profile/details — renames the player's display name + tagline.
 * Session required. Username trims to 1–100 chars, tagline to 0–200.
 * Works on mock rows and the Atlas `users` collection alike.
 */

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

  const parsed = profileDetailsInputSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }
  const patch = { username: parsed.data.username, tagline: parsed.data.tagline }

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

  const { logAudit } = await import('@/lib/audit.js')
  await logAudit({ actor: session.id, action: 'profile.details', meta: { username: patch.username } })
  return NextResponse.json({ ok: true, username: patch.username, tagline: patch.tagline }, { status: 200 })
}
