import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { playerUpdateInputSchema } from '@/data/schemas'

/*
 * PATCH/DELETE /api/super-admin/players/[phone] — registered-player CRUD.
 * Manual-only people have no user row; they must be converted by creating an
 * account. Booking history is never deleted when a player account is removed.
 */

const WINDOW_MS = 60 * 60 * 1000
const MAX_PER_WINDOW = 30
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

function decodePhone(value: string) {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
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
  const parsed = playerUpdateInputSchema.safeParse(body)
  if (!parsed.success) return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })

  const { params } = context
  const oldPhone = decodePhone((await params).id)
  const { normalizePhone } = await import('@/lib/phone.js')
  const normalized = normalizePhone(oldPhone)
  if (!normalized) return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })

  try {
    const { getDb } = await import('@/lib/db.js')
    const { getUserByEmail, getUserByPhone } = await import('@/data/site')
    const db = await getDb()
    const users = db.collection('users')
    const target = await users.findOne({ phone: normalized, role: 'player' })
    if (!target) return NextResponse.json({ ok: false, code: 'not-found' }, { status: 404 })
    const targetId = String(target._id)

    let nextPhone = normalized
    if (parsed.data.phone) {
      const candidate = normalizePhone(parsed.data.phone)
      if (!candidate) return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
      if (candidate !== normalized) {
        if (await getUserByPhone(candidate)) {
          return NextResponse.json({ ok: false, code: 'duplicate' }, { status: 409 })
        }
        nextPhone = candidate
      }
    }

    const requestedEmail = parsed.data.email !== undefined ? parsed.data.email.toLowerCase() : undefined
    if (requestedEmail && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(requestedEmail)) {
      return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
    }
    if (requestedEmail && requestedEmail !== target.email) {
      if (await getUserByEmail(requestedEmail)) {
        return NextResponse.json({ ok: false, code: 'duplicate' }, { status: 409 })
      }
    }

    const now = new Date().toISOString()
    const update: Record<string, unknown> = { updatedAt: now }
    const unset: Record<string, ''> = {}
    if (parsed.data.username !== undefined) update.username = parsed.data.username
    if (parsed.data.tagline !== undefined) update.tagline = parsed.data.tagline
    if (parsed.data.phone) update.phone = nextPhone
    if (requestedEmail !== undefined) {
      if (requestedEmail) update.email = requestedEmail
      else unset.email = ''
    }
    if (parsed.data.password) {
      const bcrypt = (await import('bcryptjs')).default
      update.passwordHash = await bcrypt.hash(parsed.data.password, 12)
    }
    if (parsed.data.avatarId !== undefined) {
      if (parsed.data.avatarId === null) {
        update.avatarId = null
      } else {
        const { getAvatars } = await import('@/data/site')
        const avatars = await getAvatars()
        if (!avatars.some((avatar: { id: string }) => avatar.id === parsed.data.avatarId)) {
          return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
        }
        update.avatarId = parsed.data.avatarId
      }
    }
    if (parsed.data.avatarBg !== undefined) {
      if (parsed.data.avatarBg === null) {
        update.avatarBg = null
      } else {
        const { getUi } = await import('@/data/site')
        const ui = await getUi()
        if (!ui.profile.avatarBgOptions.some((option: { id: string }) => option.id === parsed.data.avatarBg)) {
          return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
        }
        update.avatarBg = parsed.data.avatarBg
      }
    }

    await users.updateOne(
      { _id: target._id },
      Object.keys(unset).length > 0 ? { $set: update, $unset: unset } : { $set: update },
    )
    if (nextPhone !== normalized) {
      await Promise.all([
        db.collection('bookings').updateMany({ userPhone: normalized }, { $set: { userPhone: nextPhone } }),
        db.collection('orders').updateMany({ userPhone: normalized }, { $set: { userPhone: nextPhone } }),
      ])
    }
    if (parsed.data.password) {
      await db.collection('refreshTokens').deleteMany({ userId: targetId })
    }
    const { logAudit } = await import('@/lib/audit.js')
    await logAudit({
      actor: session.id,
      action: 'player.update',
      target: targetId,
      meta: {
        oldPhone: normalized,
        newPhone: nextPhone,
        fields: Object.keys(parsed.data).filter((key) => key !== 'password'),
      },
    })
    return NextResponse.json({ ok: true, phone: nextPhone }, { status: 200 })
  } catch (error) {
    if ((error as { code?: number })?.code === 11000) {
      return NextResponse.json({ ok: false, code: 'duplicate' }, { status: 409 })
    }
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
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

  const { params } = context
  const phone = await normalizePhoneSafe(decodePhone((await params).id))
  if (!phone) return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })

  try {
    const { getDb } = await import('@/lib/db.js')
    const db = await getDb()
    const users = db.collection('users')
    const target = await users.findOne({ phone, role: 'player' })
    if (!target) return NextResponse.json({ ok: false, code: 'not-found' }, { status: 404 })
    const targetId = String(target._id)
    await users.deleteOne({ _id: target._id })
    await db.collection('refreshTokens').deleteMany({ userId: targetId })
    const { logAudit } = await import('@/lib/audit.js')
    await logAudit({ actor: session.id, action: 'player.delete', target: targetId, meta: { phone } })
    return NextResponse.json({ ok: true }, { status: 200 })
  } catch {
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }
}

async function normalizePhoneSafe(value: string) {
  const { normalizePhone } = await import('@/lib/phone.js')
  return normalizePhone(value)
}
