import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import crypto from 'node:crypto'
import { playerCreateInputSchema } from '@/data/schemas'

/*
 * POST /api/super-admin/players — create a player account from the console.
 * Super-Admin only. Player self-registration remains the normal path; this
 * exists for counter staff creating a verified account without OTP.
 */

const WINDOW_MS = 60 * 60 * 1000
const MAX_PER_WINDOW = 20
const hits = new Map<string, { count: number; reset: number }>()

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

async function superSession() {
  const jar = await cookies()
  const { sessionUser } = await import('@/lib/auth.js')
  const session = await sessionUser(jar.get('saif_access')?.value)
  if (!session || session.role !== 'super-admin') return null
  return session
}

export async function POST(request: Request) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown'
  const retryAfter = limited(ip)
  if (retryAfter > 0) {
    const res = NextResponse.json({ ok: false, code: 'slow-down', retryAfterSecs: retryAfter }, { status: 429 })
    res.headers.set('Retry-After', String(retryAfter))
    return res
  }
  const { verifyCsrf } = await import('@/lib/csrf.js')
  if (!verifyCsrf(request)) return NextResponse.json({ ok: false, code: 'csrf' }, { status: 403 })
  const session = await superSession()
  if (!session) return NextResponse.json({ ok: false, code: 'unauthorized' }, { status: 401 })

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ ok: false, code: 'bad-body' }, { status: 400 })
  }
  const parsed = playerCreateInputSchema.safeParse(body)
  if (!parsed.success) return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  const { normalizePhone } = await import('@/lib/phone.js')
  const phone = normalizePhone(parsed.data.phone)
  if (!phone) return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  const email = parsed.data.email ? parsed.data.email.toLowerCase() : ''
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }

  try {
    const { getUserByEmail, getUserByPhone } = await import('@/data/site')
    const [phoneTaken, emailTaken] = await Promise.all([
      getUserByPhone(phone),
      email ? getUserByEmail(email) : Promise.resolve(null),
    ])
    if (phoneTaken || emailTaken) {
      return NextResponse.json({ ok: false, code: 'duplicate' }, { status: 409 })
    }

    const bcrypt = (await import('bcryptjs')).default
    const { getDb } = await import('@/lib/db.js')
    const db = await getDb()
    const now = new Date().toISOString()
    const id = `player-${crypto.randomUUID()}`
    await db.collection('users').insertOne({
      _id: id,
      username: parsed.data.username,
      phone,
      ...(email ? { email } : {}),
      passwordHash: await bcrypt.hash(parsed.data.password, 12),
      tagline: parsed.data.tagline ?? '',
      avatarId: null,
      avatarBg: null,
      securityQuestionId: '',
      securityAnswerHash: '',
      role: 'player',
      createdAt: now,
      updatedAt: now,
      createdBy: session.id,
    } as never)
    const { logAudit } = await import('@/lib/audit.js')
    await logAudit({ actor: session.id, action: 'player.create', target: phone })
    return NextResponse.json({ ok: true, phone }, { status: 201 })
  } catch (error) {
    if ((error as { code?: number })?.code === 11000) {
      return NextResponse.json({ ok: false, code: 'duplicate' }, { status: 409 })
    }
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }
}
