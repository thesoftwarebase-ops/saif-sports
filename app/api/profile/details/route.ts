import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { profileDetailsInputSchema } from '@/data/schemas'

/*
 * POST /api/profile/details — updates the player's display name, email and
 * tagline. Session required. Username trims to 1–100 chars, email must be
 * valid and unused, tagline to 0–200. Works on mock rows and Atlas alike.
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
  const email = parsed.data.email?.trim().toLowerCase() ?? ''
  if (email) {
    const { getUserByEmail } = await import('@/data/site')
    const owner = await getUserByEmail(email)
    if (owner && owner.id !== session.id) {
      return NextResponse.json({ ok: false, code: 'email-taken' }, { status: 409 })
    }
  }

  const patch = { username: parsed.data.username, tagline: parsed.data.tagline }
  if (parsed.data.email !== undefined) {
    if (email) {
      Object.assign(patch, { email })
    }
  }

  if (process.env.DATA_PROVIDER === 'atlas') {
    try {
      const { getDb } = await import('@/lib/db')
      const db = await getDb()
      const update =
        parsed.data.email !== undefined && !email
          ? { $set: patch, $unset: { email: '' } }
          : { $set: patch }
      await db.collection('users').updateOne({ _id: session.id }, update)
    } catch (error) {
      if ((error as { code?: number })?.code === 11000) {
        return NextResponse.json({ ok: false, code: 'email-taken' }, { status: 409 })
      }
      return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
    }
  } else {
    const { users } = await import('@/data/mock/people/users.js')
    const row = users.find((u) => u.id === session.id)
    if (!row) {
      return NextResponse.json({ ok: false, code: 'no-account' }, { status: 404 })
    }
    Object.assign(row, patch)
    if (parsed.data.email !== undefined && !email) delete (row as { email?: string }).email
  }

  const { logAudit } = await import('@/lib/audit.js')
  await logAudit({
    actor: session.id,
    action: 'profile.details',
    meta: { username: patch.username, email: email || null },
  })
  return NextResponse.json(
    { ok: true, username: patch.username, email: email || '', tagline: patch.tagline },
    { status: 200 },
  )
}
