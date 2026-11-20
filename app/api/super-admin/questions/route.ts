import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { z } from 'zod'
import { ObjectId } from 'mongodb'

/*
 * Staff recovery questions — super-admin only (same gate as courts
 * CRUD). The player picks one at register and answers it; recovery
 * checks the answer. Ids never change after (player rows point at
 * them); only the wording edits. Hand-seeded rows carry ObjectId
 * _ids while app-created rows use string ids — match the string
 * first, then the ObjectId (same tolerance as courts).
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

async function staffSession() {
  const jar = await cookies()
  const { sessionUser } = await import('@/lib/auth.js')
  const session = await sessionUser(jar.get('saif_access')?.value)
  if (!session || session.role !== 'super-admin') return null
  return session
}

async function guard(request: Request) {
  const session = await staffSession()
  if (!session) return { error: NextResponse.json({ ok: false, code: 'unauthorized' }, { status: 401 }) }
  const { verifyCsrf } = await import('@/lib/csrf.js')
  if (!verifyCsrf(request)) {
    return { error: NextResponse.json({ ok: false, code: 'csrf' }, { status: 403 }) }
  }
  return { session }
}

const textInput = z.object({ question: z.string().trim().min(1).max(300) })

async function matchOne(
  db: { collection: (name: string) => { findOne: (...args: never[]) => Promise<unknown> } },
  id: string,
) {
  const col = db.collection('securityQuestions')
  const direct = await col.findOne({ _id: id } as never)
  if (direct) return direct
  const byLegacy = await col.findOne({ id } as never)
  if (byLegacy) return byLegacy
  if (/^[0-9a-fA-F]{24}$/.test(id)) {
    try {
      return await col.findOne({ _id: new ObjectId(id) } as never)
    } catch {
      return null
    }
  }
  return null
}

export async function GET() {
  const session = await staffSession()
  if (!session) return NextResponse.json({ ok: false, code: 'unauthorized' }, { status: 401 })
  try {
    const { getSecurityQuestions } = await import('@/data/site')
    return NextResponse.json({ ok: true, questions: await getSecurityQuestions() }, { status: 200 })
  } catch {
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }
}

export async function POST(request: Request) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown'
  const retryAfter = limited(ip)
  if (retryAfter > 0) {
    const res = NextResponse.json({ ok: false, code: 'slow-down', retryAfterSecs: retryAfter }, { status: 429 })
    res.headers.set('Retry-After', String(retryAfter))
    return res
  }
  const gate = await guard(request)
  if (gate.error) return gate.error

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ ok: false, code: 'bad-body' }, { status: 400 })
  }
  const parsed = textInput.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }

  try {
    let id: string
    if (process.env.DATA_PROVIDER === 'atlas') {
      const { getDb } = await import('@/lib/db')
      const db = await getDb()
      const count = await db.collection('securityQuestions').countDocuments()
      let n = count + 1
      while (await matchOne(db, `sq-${n}`)) n += 1
      id = `sq-${n}`
      await db.collection('securityQuestions').insertOne({ _id: id, question: parsed.data.question })
    } else {
      const { securityQuestions } = await import('@/data/mock/people/security-questions.js')
      let n = securityQuestions.length + 1
      while (securityQuestions.some((q) => q.id === `sq-${n}`)) n += 1
      id = `sq-${n}`
      securityQuestions.push({ id, question: parsed.data.question })
    }
    const { logAudit } = await import('@/lib/audit.js')
    await logAudit({ actor: gate.session.id, action: 'questions.add', target: id })
    return NextResponse.json({ ok: true, id }, { status: 201 })
  } catch {
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }
}

export async function PATCH(request: Request) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown'
  const retryAfter = limited(ip)
  if (retryAfter > 0) {
    const res = NextResponse.json({ ok: false, code: 'slow-down', retryAfterSecs: retryAfter }, { status: 429 })
    res.headers.set('Retry-After', String(retryAfter))
    return res
  }
  const gate = await guard(request)
  if (gate.error) return gate.error

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ ok: false, code: 'bad-body' }, { status: 400 })
  }
  const parsed = textInput.extend({ id: z.string().min(1).max(100) }).safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }

  try {
    if (process.env.DATA_PROVIDER === 'atlas') {
      const { getDb } = await import('@/lib/db')
      const db = await getDb()
      const row = await matchOne(db, parsed.data.id)
      if (!row) return NextResponse.json({ ok: false, code: 'stale' }, { status: 404 })
      const key = (row as { _id?: unknown })._id !== undefined ? { _id: (row as { _id: unknown })._id } : { id: parsed.data.id }
      await db.collection('securityQuestions').updateOne(key as never, { $set: { question: parsed.data.question } })
    } else {
      const { securityQuestions } = await import('@/data/mock/people/security-questions.js')
      const row = securityQuestions.find((q) => q.id === parsed.data.id)
      if (!row) return NextResponse.json({ ok: false, code: 'stale' }, { status: 404 })
      row.question = parsed.data.question
    }
    const { logAudit } = await import('@/lib/audit.js')
    await logAudit({ actor: gate.session.id, action: 'questions.edit', target: parsed.data.id })
    return NextResponse.json({ ok: true, id: parsed.data.id }, { status: 200 })
  } catch {
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }
}

export async function DELETE(request: Request) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown'
  const retryAfter = limited(ip)
  if (retryAfter > 0) {
    const res = NextResponse.json({ ok: false, code: 'slow-down', retryAfterSecs: retryAfter }, { status: 429 })
    res.headers.set('Retry-After', String(retryAfter))
    return res
  }
  const gate = await guard(request)
  if (gate.error) return gate.error

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ ok: false, code: 'bad-body' }, { status: 400 })
  }
  const id = (body as { id?: unknown })?.id
  if (typeof id !== 'string' || !id) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }

  try {
    if (process.env.DATA_PROVIDER === 'atlas') {
      const { getDb } = await import('@/lib/db')
      const db = await getDb()
      const row = await matchOne(db, id)
      if (!row) return NextResponse.json({ ok: false, code: 'stale' }, { status: 404 })
      const key = (row as { _id?: unknown })._id !== undefined ? { _id: (row as { _id: unknown })._id } : { id }
      await db.collection('securityQuestions').deleteOne(key as never)
    } else {
      const { securityQuestions } = await import('@/data/mock/people/security-questions.js')
      const at = securityQuestions.findIndex((q) => q.id === id)
      if (at < 0) return NextResponse.json({ ok: false, code: 'stale' }, { status: 404 })
      securityQuestions.splice(at, 1)
    }
    const { logAudit } = await import('@/lib/audit.js')
    await logAudit({ actor: gate.session.id, action: 'questions.remove', target: id })
    return NextResponse.json({ ok: true, id }, { status: 200 })
  } catch {
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }
}
