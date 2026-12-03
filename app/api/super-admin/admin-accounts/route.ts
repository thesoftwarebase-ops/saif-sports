import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import crypto from 'node:crypto'
import { z } from 'zod'
import { adminCreateInputSchema } from '@/data/schemas'

/*
 * Admin account management. Super-Admins can create/edit/remove role=admin
 * accounts; Super-Admins themselves live on /api/super-admin/admins and are
 * main-only. Passwords are hashed and never returned.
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

async function guard(request: Request) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown'
  const retryAfter = limited(ip)
  if (retryAfter > 0) {
    const res = NextResponse.json({ ok: false, code: 'slow-down', retryAfterSecs: retryAfter }, { status: 429 })
    res.headers.set('Retry-After', String(retryAfter))
    return { error: res }
  }
  const { verifyCsrf } = await import('@/lib/csrf.js')
  if (!verifyCsrf(request)) {
    return { error: NextResponse.json({ ok: false, code: 'csrf' }, { status: 403 }) }
  }
  const session = await superSession()
  if (!session) return { error: NextResponse.json({ ok: false, code: 'unauthorized' }, { status: 401 }) }
  return { session }
}

const updateInput = z
  .object({
    id: z.string().min(1).max(200),
    username: z.string().trim().min(1).max(100).optional(),
    phone: z.string().trim().min(10).max(16).optional(),
    password: z.string().min(8).max(128).optional(),
  })
  .strict()

const deleteInput = z.object({ id: z.string().min(1).max(200) }).strict()

export async function POST(request: Request) {
  const gate = await guard(request)
  if (gate.error) return gate.error
  const session = gate.session

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ ok: false, code: 'bad-body' }, { status: 400 })
  }
  const parsed = adminCreateInputSchema.safeParse(body)
  if (!parsed.success) return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  const { normalizePhone } = await import('@/lib/phone.js')
  const phone = normalizePhone(parsed.data.phone)
  if (!phone) return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })

  try {
    const { getDb } = await import('@/lib/db.js')
    const db = await getDb()
    const admins = db.collection('admins')
    const users = db.collection('users')
    const bcrypt = (await import('bcryptjs')).default
    const [adminTaken, userTaken, passwordHash] = await Promise.all([
      admins.findOne({ phone }),
      users.findOne({ phone }),
      bcrypt.hash(parsed.data.password, 12),
    ])
    if (adminTaken || userTaken) {
      return NextResponse.json({ ok: false, code: 'duplicate' }, { status: 409 })
    }

    const now = new Date()
    const id = `admin-${crypto.randomUUID()}`
    const admin = {
      _id: id,
      username: parsed.data.username,
      phone,
      passwordHash,
      role: 'admin',
      isMainSuperAdmin: false,
      createdBy: session.id,
      createdAt: now,
      updatedAt: now,
    }
    await admins.insertOne(admin as never)
    const { logAudit } = await import('@/lib/audit.js')
    await logAudit({ actor: session.id, action: 'admin.create', target: phone })
    return NextResponse.json(
      {
        ok: true,
        admin: {
          id,
          username: admin.username,
          phone,
          createdAt: now.toISOString(),
          updatedAt: now.toISOString(),
          lastLoginAt: null,
        },
      },
      { status: 201 },
    )
  } catch (error) {
    if ((error as { code?: number })?.code === 11000) {
      return NextResponse.json({ ok: false, code: 'duplicate' }, { status: 409 })
    }
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }
}

export async function PATCH(request: Request) {
  const gate = await guard(request)
  if (gate.error) return gate.error
  const session = gate.session

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ ok: false, code: 'bad-body' }, { status: 400 })
  }
  const parsed = updateInput.safeParse(body)
  if (!parsed.success) return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  const { normalizePhone } = await import('@/lib/phone.js')
  const requestedPhone = parsed.data.phone ? normalizePhone(parsed.data.phone) : undefined
  if (parsed.data.phone && !requestedPhone) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }

  try {
    const { getDb } = await import('@/lib/db.js')
    const db = await getDb()
    const admins = db.collection('admins')
    const bcrypt = (await import('bcryptjs')).default
    const [target, userTaken, passwordHash] = await Promise.all([
      admins.findOne({ _id: parsed.data.id }),
      requestedPhone ? db.collection('users').findOne({ phone: requestedPhone }) : Promise.resolve(null),
      parsed.data.password ? bcrypt.hash(parsed.data.password, 12) : Promise.resolve(null),
    ])
    if (!target || target.role !== 'admin') {
      return NextResponse.json({ ok: false, code: 'not-found' }, { status: 404 })
    }

    const now = new Date()
    const update: Record<string, unknown> = { updatedAt: now }
    if (parsed.data.username !== undefined) update.username = parsed.data.username
    if (requestedPhone !== undefined) {
      if (requestedPhone !== target.phone) {
        const adminTaken = await admins.findOne({ phone: requestedPhone, _id: { $ne: target._id } })
        if (adminTaken || userTaken) {
          return NextResponse.json({ ok: false, code: 'duplicate' }, { status: 409 })
        }
      }
      update.phone = requestedPhone
    }
    if (passwordHash) update.passwordHash = passwordHash

    await admins.updateOne({ _id: target._id }, { $set: update })
    if (parsed.data.password && String(target._id) !== session.id) {
      await db.collection('refreshTokens').deleteMany({ userId: String(target._id) })
    }
    const { logAudit } = await import('@/lib/audit.js')
    await logAudit({
      actor: session.id,
      action: 'admin.update',
      target: String(target._id),
      meta: { fields: Object.keys(parsed.data).filter((key) => key !== 'id' && key !== 'password') },
    })
    return NextResponse.json(
      {
        ok: true,
        admin: {
          id: String(target._id),
          username: (update.username as string | undefined) ?? target.username ?? '',
          phone: (update.phone as string | undefined) ?? target.phone ?? '',
          createdAt:
            target.createdAt instanceof Date
              ? target.createdAt.toISOString()
              : (target.createdAt ?? null),
          updatedAt: now.toISOString(),
          lastLoginAt:
            target.lastLoginAt instanceof Date
              ? target.lastLoginAt.toISOString()
              : (target.lastLoginAt ?? null),
        },
      },
      { status: 200 },
    )
  } catch (error) {
    if ((error as { code?: number })?.code === 11000) {
      return NextResponse.json({ ok: false, code: 'duplicate' }, { status: 409 })
    }
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }
}

export async function DELETE(request: Request) {
  const gate = await guard(request)
  if (gate.error) return gate.error
  const session = gate.session

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ ok: false, code: 'bad-body' }, { status: 400 })
  }
  const parsed = deleteInput.safeParse(body)
  if (!parsed.success) return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })

  try {
    const { getDb } = await import('@/lib/db.js')
    const db = await getDb()
    const admins = db.collection('admins')
    const target = await admins.findOne({ _id: parsed.data.id })
    if (!target || target.role !== 'admin') {
      return NextResponse.json({ ok: false, code: 'not-found' }, { status: 404 })
    }
    if (String(target._id) === session.id) {
      return NextResponse.json({ ok: false, code: 'self-protected' }, { status: 422 })
    }

    await admins.deleteOne({ _id: target._id })
    await db.collection('refreshTokens').deleteMany({ userId: String(target._id) })
    const { logAudit } = await import('@/lib/audit.js')
    await logAudit({
      actor: session.id,
      action: 'admin.delete',
      target: String(target._id),
      meta: { phone: target.phone },
    })
    return NextResponse.json({ ok: true, id: String(target._id) }, { status: 200 })
  } catch {
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }
}
