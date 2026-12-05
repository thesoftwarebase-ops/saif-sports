import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { enquiryStatusInputSchema } from '@/data/schemas'

/*
 * GET/PATCH /api/super-admin/enquiries - Super-Admin only.
 * GET lists every public enquiry newest-first; PATCH moves one between
 * unread / read / archived. Enquiries are never deleted from here.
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
    const { getEnquiries } = await import('@/data/site')
    return NextResponse.json({ ok: true, items: await getEnquiries() })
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
  const parsed = enquiryStatusInputSchema.safeParse(body)
  if (!parsed.success) return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  const { id, status } = parsed.data

  try {
    if (process.env.DATA_PROVIDER === 'atlas') {
      const { getDb } = await import('@/lib/db.js')
      const db = await getDb()
      const result = await db.collection('enquiries').updateOne(
        { $or: [{ _id: id }, { id }] },
        { $set: { status, updatedAt: new Date().toISOString() } },
      )
      if (result.matchedCount === 0) {
        return NextResponse.json({ ok: false, code: 'not-found' }, { status: 404 })
      }
    } else {
      const { enquiries } = await import('@/data/mock/people/enquiries.js')
      const item = enquiries.find((enquiry) => enquiry.id === id)
      if (!item) return NextResponse.json({ ok: false, code: 'not-found' }, { status: 404 })
      item.status = status
    }
  } catch {
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }

  const { revalidatePath } = await import('next/cache')
  revalidatePath('/super-admin/enquiries')

  const { logAudit } = await import('@/lib/audit.js')
  await logAudit({ actor: session.id, action: 'enquiries.status', target: id })
  return NextResponse.json({ ok: true, id, status }, { status: 200 })
}
