import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { eventsPageSchema } from '@/data/schemas'

/*
 * GET/PATCH /api/super-admin/site-config/events — Super-Admin only.
 * Page content lives in the `events-page` siteContent row. The schema is the
 * hard gate: every event carries exactly three reels (10 seconds max) and a
 * six-or-seven photo gallery.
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

export async function GET() {
  const session = await staffSession()
  if (!session) return NextResponse.json({ ok: false, code: 'unauthorized' }, { status: 401 })
  try {
    const { getEventsPage } = await import('@/data/site')
    return NextResponse.json({ ok: true, config: await getEventsPage() })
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
  const { verifyCsrf } = await import('@/lib/csrf.js')
  if (!verifyCsrf(request)) {
    return NextResponse.json({ ok: false, code: 'csrf' }, { status: 403 })
  }
  const session = await staffSession()
  if (!session) return NextResponse.json({ ok: false, code: 'unauthorized' }, { status: 401 })

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ ok: false, code: 'bad-body' }, { status: 400 })
  }
  const parsed = eventsPageSchema.safeParse(body)
  if (!parsed.success) return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  const data = parsed.data
  let oldDoc: unknown = null

  try {
    if (process.env.DATA_PROVIDER === 'atlas') {
      const { getDb } = await import('@/lib/db.js')
      const db = await getDb()
      oldDoc = await db.collection('siteContent').findOne({ slug: 'events-page' })
      await db.collection('siteContent').updateOne(
        { slug: 'events-page' },
        { $set: { page: data, updatedAt: new Date() } },
        { upsert: true },
      )
    } else {
      const { eventsPage } = await import('@/data/mock/pages/events.js')
      Object.assign(eventsPage, data)
    }
  } catch {
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }

  const { revalidatePath } = await import('next/cache')
  revalidatePath('/events')

  const { cleanupReplacedMedia } = await import('@/lib/media-cleanup.js')
  await cleanupReplacedMedia(oldDoc)

  const { logAudit } = await import('@/lib/audit.js')
  await logAudit({ actor: session.id, action: 'site-config.events', target: 'events' })
  return NextResponse.json({ ok: true, config: data }, { status: 200 })
}
