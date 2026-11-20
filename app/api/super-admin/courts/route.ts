import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { z } from 'zod'
import { ObjectId } from 'mongodb'
import { courtWriteInputSchema } from '@/data/schemas'

/*
 * Staff courts CRUD — super-admin only (same gate as sports CRUD).
 * Id derives from the sport on add (`<sport>-cNN`) and never changes
 * after (bookings and slot prices point at it). DELETE cascades the
 * court's slot prices, but refuses while live bookings exist.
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

async function guard(request: Request) {  const session = await staffSession()
  if (!session) return { error: NextResponse.json({ ok: false, code: 'unauthorized' }, { status: 401 }) }
  const { verifyCsrf } = await import('@/lib/csrf.js')
  if (!verifyCsrf(request)) {
    return { error: NextResponse.json({ ok: false, code: 'csrf' }, { status: 403 }) }
  }
  return { session }
}

// Atlas courts seeded by hand carry ObjectId _ids plus a legacy `id`
// field (bd-1/bd-2/ctf-1) while app-created courts use string _ids —
// match the string _id first, then the legacy `id` field, then fall
// back to ObjectId (same tolerance as getUserById).
async function updateCourt(db: { collection: (name: string) => { updateOne: (...args: unknown[]) => Promise<{ matchedCount: number }> } }, id: string, patch: Record<string, unknown>) {
  const byUnderscore = await db.collection('courts').updateOne({ _id: id }, { $set: patch })
  if (byUnderscore.matchedCount > 0) return byUnderscore
  const byLegacyId = await db.collection('courts').updateOne({ id: id }, { $set: patch })
  if (byLegacyId.matchedCount > 0) return byLegacyId
  if (/^[0-9a-fA-F]{24}$/.test(id)) {
    try {
      return await db.collection('courts').updateOne({ _id: new ObjectId(id) }, { $set: patch })
    } catch {
      return byLegacyId
    }
  }
  return byLegacyId
}

async function removeCourt(db: { collection: (name: string) => { deleteOne: (...args: unknown[]) => Promise<{ deletedCount: number }> } }, id: string) {
  const byUnderscore = await db.collection('courts').deleteOne({ _id: id })
  if (byUnderscore.deletedCount > 0) return byUnderscore
  const byLegacyId = await db.collection('courts').deleteOne({ id: id })
  if (byLegacyId.deletedCount > 0) return byLegacyId
  if (/^[0-9a-fA-F]{24}$/.test(id)) {
    try {
      return await db.collection('courts').deleteOne({ _id: new ObjectId(id) })
    } catch {
      return byLegacyId
    }
  }
  return byLegacyId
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
  const parsed = courtWriteInputSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }

  let id: string | null = null
  if (process.env.DATA_PROVIDER === 'atlas') {
    try {
      const { getDb } = await import('@/lib/db')
      const db = await getDb()
      if (!(await db.collection('sports').findOne({ slug: parsed.data.sportId }))) {
        return NextResponse.json({ ok: false, code: 'no-sport' }, { status: 404 })
      }
      const count = await db.collection('courts').countDocuments({ sportId: parsed.data.sportId })
      // Sequential per-sport ids (badminton-c3); bump past collisions.
      let n = count + 1
      while (await db.collection('courts').findOne({ _id: `${parsed.data.sportId}-c${n}` })) n += 1
      id = `${parsed.data.sportId}-c${n}`
      await db.collection('courts').insertOne({
        _id: id,
        sportId: parsed.data.sportId,
        name: parsed.data.name,
        order: count + 1,
        basePricePaise: parsed.data.basePricePaise,
        advancePercent: parsed.data.advancePercent,
        slotLengthMinutes: parsed.data.slotLengthMinutes,
        peakPricePaise: parsed.data.peakPricePaise,
    })
    } catch {
      return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
    }
  } else {
    const { sports } = await import('@/data/mock/catalog/sports.js')
    const { courts } = await import('@/data/mock/catalog/courts.js')
    if (!sports.some((s) => s.slug === parsed.data.sportId)) {
      return NextResponse.json({ ok: false, code: 'no-sport' }, { status: 404 })
    }
    const count = courts.filter((c) => c.sportId === parsed.data.sportId).length
    let n = count + 1
    while (courts.some((c) => c.id === `${parsed.data.sportId}-c${n}`)) n += 1
    id = `${parsed.data.sportId}-c${n}`
    courts.push({
      id,
      sportId: parsed.data.sportId,
      name: parsed.data.name,
      order: count + 1,
      basePricePaise: parsed.data.basePricePaise,
      advancePercent: parsed.data.advancePercent,
      slotLengthMinutes: parsed.data.slotLengthMinutes,
      peakPricePaise: parsed.data.peakPricePaise,
    })
  }

  const { logAudit } = await import('@/lib/audit.js')
  await logAudit({ actor: gate.session.id, action: 'courts.add', target: id })
  return NextResponse.json({ ok: true, id }, { status: 201 })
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
  const parsed = courtWriteInputSchema.extend({ id: z.string().min(1).max(100) }).safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }
  const patch = {
    name: parsed.data.name,
    basePricePaise: parsed.data.basePricePaise,
    advancePercent: parsed.data.advancePercent,
    slotLengthMinutes: parsed.data.slotLengthMinutes,
    peakPricePaise: parsed.data.peakPricePaise,
    }

  if (process.env.DATA_PROVIDER === 'atlas') {
    try {
      const { getDb } = await import('@/lib/db')
      const db = await getDb()
      const updated = await updateCourt(db, parsed.data.id, patch)
      if (updated.matchedCount === 0) {
        return NextResponse.json({ ok: false, code: 'stale' }, { status: 404 })
      }
    } catch {
      return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
    }
  } else {
    const { courts } = await import('@/data/mock/catalog/courts.js')
    const row = courts.find((c) => c.id === parsed.data.id)
    if (!row) {
      return NextResponse.json({ ok: false, code: 'stale' }, { status: 404 })
    }
    Object.assign(row, patch)
  }

  const { logAudit } = await import('@/lib/audit.js')
  await logAudit({ actor: gate.session.id, action: 'courts.edit', target: parsed.data.id })
  return NextResponse.json({ ok: true, id: parsed.data.id }, { status: 200 })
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

  if (process.env.DATA_PROVIDER === 'atlas') {
    try {
      const { getDb } = await import('@/lib/db')
      const db = await getDb()
      const live = await db.collection('bookings').findOne({
        courtId: id,
        status: { $in: ['pending', 'paid'] },
      })
      if (live) {
        return NextResponse.json({ ok: false, code: 'has-bookings' }, { status: 409 })
      }
      const removed = await removeCourt(db, id)
      if (removed.deletedCount === 0) {
        return NextResponse.json({ ok: false, code: 'stale' }, { status: 404 })
      }
      await db.collection('slotPrices').deleteMany({ courtId: id })
    } catch {
      return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
    }
  } else {
    const { courts } = await import('@/data/mock/catalog/courts.js')
    const { bookings } = await import('@/data/mock/booking/bookings.js')
    const { slotPrices } = await import('@/data/mock/catalog/slot-prices.js')
    const at = courts.findIndex((c) => c.id === id)
    if (at < 0) {
      return NextResponse.json({ ok: false, code: 'stale' }, { status: 404 })
    }
    if (bookings.some((b) => b.courtId === id && (b.status === 'pending' || b.status === 'paid'))) {
      return NextResponse.json({ ok: false, code: 'has-bookings' }, { status: 409 })
    }
    courts.splice(at, 1)
    const keptPrices = slotPrices.filter((p) => p.courtId !== id)
    slotPrices.length = 0
    slotPrices.push(...keptPrices)
  }

  const { logAudit } = await import('@/lib/audit.js')
  await logAudit({ actor: gate.session.id, action: 'courts.remove', target: id })
  return NextResponse.json({ ok: true, id }, { status: 200 })
}
