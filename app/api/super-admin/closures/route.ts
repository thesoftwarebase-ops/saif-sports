import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { closureSchema } from '@/data/schemas'

/*
 * Staff closures — super-admin only (same gate as courts CRUD).
 * One row shuts blocks at four levels: picked time window, full
 * court, full sport, or entire day (all sports). Narrower scope wins
 * the display; prices underneath never change — removing the row
 * restores normal pricing. No past dates.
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

function todayLocal() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

// The referenced sport/court must exist, and a court row must belong to
// its sport. Athletic docs with ObjectId _ids match like courts do.
async function scopeExists(sport: string | null, court: string | null) {
  const { getSports } = await import('@/data/site')
  const sports = await getSports()
  if (sport !== null && !sports.some((s: { slug: string }) => s.slug === sport)) {
    return false
  }
  if (court !== null) {
    if (process.env.DATA_PROVIDER === 'atlas') {
      const { getDb } = await import('@/lib/db')
      const db = await getDb()
      const row =
        (await db.collection('courts').findOne({ _id: court })) ??
        (await db.collection('courts').findOne({ id: court }))
      if (!row) return false
      if (sport !== null && row.sportId !== sport) return false
    } else {
      const { courts } = await import('@/data/mock/catalog/courts.js')
      const row = courts.find((c) => c.id === court)
      if (!row) return false
      if (sport !== null && row.sportId !== sport) return false
    }
  }
  return true
}

export async function GET(request: Request) {
  const session = await staffSession()
  if (!session) return NextResponse.json({ ok: false, code: 'unauthorized' }, { status: 401 })
  try {
    const { getClosures } = await import('@/data/site')
    const { searchParams } = new URL(request.url)
    const date = searchParams.get('date')
    const all = await getClosures()
    const rows = date ? all.filter((c: { date: string }) => c.date === date) : all
    return NextResponse.json({ ok: true, closures: rows }, { status: 200 })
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
  const parsed = closureSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }
  if (parsed.data.date < todayLocal()) {
    return NextResponse.json({ ok: false, code: 'elapsed' }, { status: 422 })
  }
  if (!(await scopeExists(parsed.data.sport, parsed.data.court))) {
    return NextResponse.json({ ok: false, code: 'no-target' }, { status: 404 })
  }

  try {
    const key = {
      date: parsed.data.date,
      sport: parsed.data.sport,
      court: parsed.data.court,
      start: parsed.data.start,
      end: parsed.data.end,
    }
    if (process.env.DATA_PROVIDER === 'atlas') {
      const { getDb } = await import('@/lib/db')
      const db = await getDb()
      const dupe = await db.collection('closures').findOne(key)
      if (dupe) return NextResponse.json({ ok: false, code: 'exists' }, { status: 409 })
      const count = await db.collection('closures').countDocuments()
      let n = count + 1
      while (await db.collection('closures').findOne({ _id: `cl-${n}` })) n += 1
      const id = `cl-${n}`
      await db.collection('closures').insertOne({ _id: id, ...parsed.data, createdAt: new Date() })
      const { logAudit } = await import('@/lib/audit.js')
      await logAudit({ actor: gate.session.id, action: 'closures.add', target: id })
      return NextResponse.json({ ok: true, id }, { status: 201 })
    }
    const { closures } = await import('@/data/mock/booking/closures.js')
    const dupe = closures.find(
      (c) =>
        c.date === key.date && c.sport === key.sport && c.court === key.court && c.start === key.start && c.end === key.end,
    )
    if (dupe) return NextResponse.json({ ok: false, code: 'exists' }, { status: 409 })
    let n = closures.length + 1
    while (closures.some((c) => (c as { id?: string }).id === `cl-${n}`)) n += 1
    const id = `cl-${n}`
    closures.push({ id, ...parsed.data } as never)
    const { logAudit } = await import('@/lib/audit.js')
    await logAudit({ actor: gate.session.id, action: 'closures.add', target: id })
    return NextResponse.json({ ok: true, id }, { status: 201 })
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
      const { ObjectId } = await import('mongodb')
      const db = await getDb()
      let gone = (await db.collection('closures').deleteOne({ _id: id })).deletedCount > 0
      if (!gone && /^[0-9a-fA-F]{24}$/.test(id)) {
        gone = (await db.collection('closures').deleteOne({ _id: new ObjectId(id) })).deletedCount > 0
      }
      if (!gone) return NextResponse.json({ ok: false, code: 'stale' }, { status: 404 })
    } else {
      const { closures } = await import('@/data/mock/booking/closures.js')
      const at = closures.findIndex((c) => (c as { id?: string }).id === id)
      if (at < 0) return NextResponse.json({ ok: false, code: 'stale' }, { status: 404 })
      closures.splice(at, 1)
    }
    const { logAudit } = await import('@/lib/audit.js')
    await logAudit({ actor: gate.session.id, action: 'closures.remove', target: id })
    return NextResponse.json({ ok: true, id }, { status: 200 })
  } catch {
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }
}
