import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { z } from 'zod'
import { sportWriteInputSchema } from '@/data/schemas'

/*
 * Staff sports CRUD — super-admin only (settings are the owner's).
 * Slug derives from the name on add and never changes after (courts
 * point at it). DELETE cascades to the sport's courts + their slot
 * prices, but refuses while live bookings exist (409 has-bookings).
 */

const WINDOW_MS = 60 * 60 * 1000
const MAX_PER_WINDOW = 30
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

function slugify(name: string) {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100)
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
  const parsed = sportWriteInputSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }
  const slug = slugify(parsed.data.name)
  if (!slug) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }

  const { getDb } = await import('@/lib/db')
  if (process.env.DATA_PROVIDER === 'atlas') {
    try {
      const db = await getDb()
      if (await db.collection('sports').findOne({ slug })) {
        return NextResponse.json({ ok: false, code: 'taken' }, { status: 409 })
      }
      const count = await db.collection('sports').countDocuments()
      await db.collection('sports').insertOne({
        slug,
        name: parsed.data.name,
        description: parsed.data.description,
        image: parsed.data.image ?? null,
        order: count + 1,
        operatingHours: { open: parsed.data.open, close: parsed.data.close },
        slotLengthMinutes: parsed.data.slotLengthMinutes,
        advancePercent: parsed.data.advancePercent,
        basePricePaise: parsed.data.basePricePaise,
        peakStart: parsed.data.peakStart,
        peakEnd: parsed.data.peakEnd,
        peakPricePaise: parsed.data.peakPricePaise,
      } as Record<string, unknown>)
    } catch {
      return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
    }
  } else {
    const { sports } = await import('@/data/mock/catalog/sports.js')
    if (sports.some((s) => s.slug === slug)) {
      return NextResponse.json({ ok: false, code: 'taken' }, { status: 409 })
    }
    sports.push({
      slug,
      name: parsed.data.name,
      description: parsed.data.description,
      image: parsed.data.image ?? null,
      order: sports.length + 1,
      operatingHours: { open: parsed.data.open, close: parsed.data.close },
      slotLengthMinutes: parsed.data.slotLengthMinutes,
      advancePercent: parsed.data.advancePercent,
      basePricePaise: parsed.data.basePricePaise,
      peakStart: parsed.data.peakStart,
      peakEnd: parsed.data.peakEnd,
      peakPricePaise: parsed.data.peakPricePaise,
    })
  }

  const { logAudit } = await import('@/lib/audit.js')
  await logAudit({ actor: gate.session.id, action: 'sports.add', target: slug })
  return NextResponse.json({ ok: true, slug }, { status: 201 })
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
  const parsed = sportWriteInputSchema.extend({ slug: z.string().min(1).max(100) }).safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }
  const patch = {
    name: parsed.data.name,
    description: parsed.data.description,
    image: parsed.data.image ?? null,
    operatingHours: { open: parsed.data.open, close: parsed.data.close },
    slotLengthMinutes: parsed.data.slotLengthMinutes,
    advancePercent: parsed.data.advancePercent,
    basePricePaise: parsed.data.basePricePaise,
    peakStart: parsed.data.peakStart,
    peakEnd: parsed.data.peakEnd,
    peakPricePaise: parsed.data.peakPricePaise,
  }

  let oldDoc: unknown = null
  if (process.env.DATA_PROVIDER === 'atlas') {
    try {
      const { getDb } = await import('@/lib/db')
      const db = await getDb()
      oldDoc = await db.collection('sports').findOne({ slug: parsed.data.slug })
      const updated = await db.collection('sports').updateOne({ slug: parsed.data.slug }, { $set: patch })
      if (updated.matchedCount === 0) {
        return NextResponse.json({ ok: false, code: 'no-sport' }, { status: 404 })
      }
    } catch {
      return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
    }
  } else {
    const { sports } = await import('@/data/mock/catalog/sports.js')
    const row = sports.find((s) => s.slug === parsed.data.slug)
    if (!row) {
      return NextResponse.json({ ok: false, code: 'no-sport' }, { status: 404 })
    }
    Object.assign(row, patch)
  }

  const { cleanupReplacedMedia } = await import('@/lib/media-cleanup.js')
  await cleanupReplacedMedia(oldDoc)

  const { logAudit } = await import('@/lib/audit.js')
  await logAudit({ actor: gate.session.id, action: 'sports.edit', target: parsed.data.slug })
  return NextResponse.json({ ok: true, slug: parsed.data.slug }, { status: 200 })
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
  const slug = (body as { slug?: unknown })?.slug
  if (typeof slug !== 'string' || !slug) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }
  let oldDoc: unknown = null

  if (process.env.DATA_PROVIDER === 'atlas') {
    try {
      const { getDb } = await import('@/lib/db')
      const db = await getDb()
      const courts = await db.collection('courts').find({ sportId: slug }).toArray()
      const courtIds = courts.map((c: { _id: unknown }) => c._id)
      const live = await db.collection('bookings').findOne({
        $or: [{ sportSlug: slug }, { courtId: { $in: courtIds } }],
        status: { $in: ['pending', 'paid'] },
      })
      if (live) {
        return NextResponse.json({ ok: false, code: 'has-bookings' }, { status: 409 })
      }
      oldDoc = await db.collection('sports').findOne({ slug })
      const removed = await db.collection('sports').deleteOne({ slug })
      if (removed.deletedCount === 0) {
        return NextResponse.json({ ok: false, code: 'no-sport' }, { status: 404 })
      }
      await db.collection('courts').deleteMany({ sportId: slug })
      if (courtIds.length > 0) {
        await db.collection('slotPrices').deleteMany({ courtId: { $in: courtIds.map(String) } })
      }
    } catch {
      return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
    }
  } else {
    const { sports } = await import('@/data/mock/catalog/sports.js')
    const { courts } = await import('@/data/mock/catalog/courts.js')
    const { bookings } = await import('@/data/mock/booking/bookings.js')
    const { slotPrices } = await import('@/data/mock/catalog/slot-prices.js')
    const at = sports.findIndex((s) => s.slug === slug)
    if (at < 0) {
      return NextResponse.json({ ok: false, code: 'no-sport' }, { status: 404 })
    }
    const doomed = new Set(courts.filter((c) => c.sportId === slug).map((c) => c.id))
    if (bookings.some((b) => (b.sportSlug === slug || doomed.has(b.courtId)) && (b.status === 'pending' || b.status === 'paid'))) {
      return NextResponse.json({ ok: false, code: 'has-bookings' }, { status: 409 })
    }
    sports.splice(at, 1)
    const keptCourts = courts.filter((c) => !doomed.has(c.id))
    courts.length = 0
    courts.push(...keptCourts)
    const keptPrices = slotPrices.filter((p) => !doomed.has(p.courtId))
    slotPrices.length = 0
    slotPrices.push(...keptPrices)
  }

  const { cleanupReplacedMedia } = await import('@/lib/media-cleanup.js')
  await cleanupReplacedMedia(oldDoc)

  const { logAudit } = await import('@/lib/audit.js')
  await logAudit({ actor: gate.session.id, action: 'sports.remove', target: slug })
  return NextResponse.json({ ok: true, slug }, { status: 200 })
}
