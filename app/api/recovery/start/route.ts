import { NextResponse } from 'next/server'
import { recoveryStartSchema } from '@/data/schemas'

/*
 * POST /api/recovery/start — forgot-password step one. Looks up the phone
 * and returns the player's security question (id + text). Unknown phones
 * read 404 no-account — same honesty rule as login.
 */

const WINDOW_MS = 60 * 60 * 1000
const MAX_PER_WINDOW = 10
const hits = new Map<string, { count: number; reset: number }>()

// Returns 0 when allowed, otherwise seconds until the window resets.
function limited(ip: string) {
  const now = Date.now()
  const record = hits.get(ip)
  if (!record || now > record.reset) {
    hits.set(ip, { count: 1, reset: now + WINDOW_MS })
    return 0
  }
  record.count += 1
  if (record.count <= MAX_PER_WINDOW) return 0
  return Math.ceil((record.reset - now) / 1000)
}

export async function POST(request: Request) {
  const ip =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown'
  const retryAfter = limited(ip)
  if (retryAfter > 0) {
    const res = NextResponse.json({ ok: false, code: 'slow-down', retryAfterSecs: retryAfter }, { status: 429 })
    res.headers.set('Retry-After', String(retryAfter))
    return res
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

  const parsed = recoveryStartSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }

  const { getUserByPhone, getSecurityQuestions } = await import('@/data/site')
  const { normalizePhone } = await import('@/lib/phone.js')
  const phone = normalizePhone(parsed.data.phone)
  if (!phone) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }
  const user = await getUserByPhone(phone)
  if (!user || user.role !== 'player') {
    return NextResponse.json({ ok: false, code: 'no-account' }, { status: 404 })
  }

  const questions = await getSecurityQuestions()
  const question = questions.find((q: { id: string }) => q.id === user.securityQuestionId)
  if (!question) {
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }

  return NextResponse.json(
    { ok: true, questionId: question.id, question: question.question },
    { status: 200 },
  )
}
