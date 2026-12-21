import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import type { AnyBulkWriteOperation, Collection } from 'mongodb'
import { homeConfigInputSchema } from '@/data/schemas'

/*
 * GET/PATCH /api/super-admin/site-config/home — Super-Admin only.
 * The home hero + sections live in the `home-hero` siteContent row;
 * testimonials live in their own collection so each quote can be edited
 * and reordered independently.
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
    const { getHomeHero, getTestimonials } = await import('@/data/site')
    const [home, testimonials] = await Promise.all([getHomeHero(), getTestimonials()])
    return NextResponse.json({
      ok: true,
      config: { hero: home.hero, sections: home.sections, testimonials },
    })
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
  const parsed = homeConfigInputSchema.safeParse(body)
  if (!parsed.success) return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  const data = parsed.data
  let oldDoc: unknown = null

  try {
    if (process.env.DATA_PROVIDER === 'atlas') {
      const { getDb } = await import('@/lib/db.js')
      const db = await getDb()
      oldDoc = await db.collection('siteContent').findOne({ slug: 'home-hero' })
      await db.collection('siteContent').updateOne(
        { slug: 'home-hero' },
        { $set: { hero: data.hero, sections: data.sections, updatedAt: new Date() } },
        { upsert: true },
      )

      type TestimonialDoc = {
        _id: string
        quote: string
        name: string
        handle: string
        order: number
      }
      const ids = data.testimonials.map((testimonial) => testimonial.id)
      const ops: AnyBulkWriteOperation<TestimonialDoc>[] = data.testimonials.map((testimonial, order) => ({
        updateOne: {
          filter: { _id: testimonial.id },
          update: {
            $set: {
              quote: testimonial.quote,
              name: testimonial.name,
              handle: testimonial.handle,
              order,
            },
          },
          upsert: true,
        },
      }))
      ops.push({
        deleteMany: { filter: ids.length > 0 ? { _id: { $nin: ids } } : {} },
      })
      const testimonialsCollection = db.collection('testimonials') as Collection<TestimonialDoc>
      await testimonialsCollection.bulkWrite(ops)
    } else {
      const [{ homeHero, homeSections }, { testimonials }] = await Promise.all([
        import('@/data/mock/pages/home.js'),
        import('@/data/mock/pages/testimonials.js'),
      ])
      Object.assign(homeHero, data.hero)
      Object.assign(homeSections, data.sections)
      testimonials.splice(0, testimonials.length, ...data.testimonials)
    }
  } catch {
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }

  const { revalidatePath } = await import('next/cache')
  revalidatePath('/')

  const { cleanupReplacedMedia } = await import('@/lib/media-cleanup.js')
  await cleanupReplacedMedia(oldDoc)

  const { logAudit } = await import('@/lib/audit.js')
  await logAudit({ actor: session.id, action: 'site-config.home', target: 'home' })
  return NextResponse.json({ ok: true, config: data }, { status: 200 })
}
