import { NextResponse } from 'next/server'
import { enquirySchema } from '@/data/schemas'

/*
 * POST /api/enquiries — saves an enquiry for the Super-Admin dashboard.
 *
 * Mock provider: validates the 4 brief fields, rate-limits per IP, appends
 * to the in-memory mock rows (resets on restart — dev only), and returns
 * the saved record. Atlas provider: same validation, inserts into the
 * `enquiries` collection. Email notification (Web3Forms) fires separately
 * and never blocks the save — storage first, notify second.
 *
 * GET /api/enquiries — dev-only peephole into saved rows (the Phase 7
 * dashboard will list them properly). Refused in production.
 */

const bodySchema = enquirySchema.pick({
  name: true,
  email: true,
  phone: true,
  question: true,
})

// 10 submissions per IP per hour — generous for humans, cheap against bots.
const WINDOW_MS = 60 * 60 * 1000
const MAX_PER_WINDOW = 10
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

export async function POST(request: Request) {
  const ip =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown'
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

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ ok: false, code: 'bad-body' }, { status: 400 })
  }

  const parsed = bodySchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, code: 'invalid', issues: parsed.error.issues.map((i) => i.path.join('.')) },
      { status: 422 },
    )
  }

  const record = {
    id: `enq-${Date.now().toString(36)}`,
    ...parsed.data,
    createdAt: new Date().toISOString(),
  }

  if (process.env.DATA_PROVIDER === 'atlas') {
    try {
      const { getDb } = await import('@/lib/db')
      const db = await getDb()
      await db.collection('enquiries').insertOne({ ...record, _id: record.id })
    } catch {
      return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
    }
  } else {
    const { enquiries } = await import('@/data/mock/people/enquiries.js')
    enquiries.push(enquirySchema.parse(record))
  }

  // Notify the owner (Web3Forms email). Fire-and-forget by contract:
  // notifyEnquiry never throws, and the save above already succeeded,
  // so a mail failure can never lose the submission.
  const { notifyEnquiry } = await import('@/lib/email.js')
  await notifyEnquiry(parsed.data)

  return NextResponse.json({ ok: true, id: record.id }, { status: 201 })
}

export async function GET() {
  if (process.env.NODE_ENV === 'production') {
    return NextResponse.json({ ok: false }, { status: 404 })
  }
  if (process.env.DATA_PROVIDER === 'atlas') {
    try {
      const { getDb } = await import('@/lib/db')
      const db = await getDb()
      const docs = await db.collection('enquiries').find({}).sort({ createdAt: -1 }).toArray()
      return NextResponse.json({ ok: true, items: docs })
    } catch {
      return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
    }
  }
  const { enquiries } = await import('@/data/mock/people/enquiries.js')
  return NextResponse.json({ ok: true, items: enquiries })
}
