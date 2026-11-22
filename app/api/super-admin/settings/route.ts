import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { settingsWriteInputSchema } from '@/data/schemas'

/*
 * Staff settings — super-admin only (same gate as courts CRUD).
 * Booking numbers only (window, fallback length, fallback advance,
 * hold time): venue words live with page settings. GET reads the live
 * numbers; PATCH saves the fields sent (1+ required), each validated.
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
    const { getSettings } = await import('@/data/site')
    const settings = await getSettings()
    return NextResponse.json(
      {
        ok: true,
        settings: {
          bookingWindowDays: settings.bookingWindowDays,
          defaultSlotLengthMinutes: settings.defaultSlotLengthMinutes,
          defaultAdvancePercent: settings.defaultAdvancePercent,
          holdMinutes: settings.holdMinutes,
          unpaidExpiryMinutes: settings.unpaidExpiryMinutes,
        },
      },
      { status: 200 },
    )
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
  const jar = await cookies()
  const { sessionUser } = await import('@/lib/auth.js')
  const session = await sessionUser(jar.get('saif_access')?.value)
  if (!session || session.role !== 'super-admin') {
    return NextResponse.json({ ok: false, code: 'unauthorized' }, { status: 401 })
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
  const parsed = settingsWriteInputSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }

  try {
    if (process.env.DATA_PROVIDER === 'atlas') {
      const { getDb } = await import('@/lib/db')
      const db = await getDb()
      const res = await db.collection('settings').updateOne({ _id: 'site' }, { $set: parsed.data })
      if (res.matchedCount === 0) {
        return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
      }
    } else {
      const { settings } = await import('@/data/mock/settings.js')
      Object.assign(settings, parsed.data)
    }
  } catch {
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }

  const { logAudit } = await import('@/lib/audit.js')
  await logAudit({ actor: session.id, action: 'settings.edit', target: Object.keys(parsed.data).join(',') })
  return NextResponse.json({ ok: true }, { status: 200 })
}
