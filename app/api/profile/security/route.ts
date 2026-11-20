import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { profileSecurityInputSchema } from '@/data/schemas'

/*
 * POST /api/profile/security — swaps the recovery question + answer.
 * Session required; the current password must match (bcrypt) so a
 * borrowed session alone can't steal recovery. The answer hashes at
 * cost 12, trimmed, like registration. Question id must be built-in.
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

  const parsed = profileSecurityInputSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }

  const bcrypt = (await import('bcryptjs')).default
  const match = await bcrypt.compare(parsed.data.currentPassword, session.user.passwordHash)
  if (!match) {
    return NextResponse.json({ ok: false, code: 'wrong-current' }, { status: 422 })
  }

  const { getSecurityQuestions } = await import('@/data/site')
  const questions = await getSecurityQuestions()
  if (!questions.some((q: { id: string }) => q.id === parsed.data.securityQuestionId)) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }

  const patch = {
    securityQuestionId: parsed.data.securityQuestionId,
    securityAnswerHash: await bcrypt.hash(parsed.data.securityAnswer, 12),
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

  const { logAudit } = await import('@/lib/audit.js')
  await logAudit({ actor: session.id, action: 'profile.security' })
  return NextResponse.json({ ok: true }, { status: 200 })
}
