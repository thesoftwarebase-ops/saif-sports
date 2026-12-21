import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { navbarConfigInputSchema } from '@/data/schemas'

/*
 * PATCH /api/super-admin/site-config/navbar — Super-Admin only.
 * Writes the brand identity (settings/site) and the navbar copy (settings/ui)
 * together, so the live navbar, mobile drawer and footer branding stay in sync.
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
    const { getUi, getSettings } = await import('@/data/site')
    const [ui, settings] = await Promise.all([getUi(), getSettings()])
    return NextResponse.json({
      ok: true,
      config: {
        venueName: settings.venueName,
        venueArea: settings.venueArea,
        logoUrl: settings.logoUrl || '/saif-sports-logo.png',
        links: ui.navigation.links,
        loginLabel: ui.navigation.loginLabel,
        dashboardLabel: ui.navigation.dashboardLabel,
        menuOpenLabel: ui.navigation.menuOpenLabel,
        menuCloseLabel: ui.navigation.menuCloseLabel,
        skipLabel: ui.navigation.skipLabel,
        publicPagesLabel: ui.navigation.publicPagesLabel,
        primaryLabel: ui.navigation.primaryLabel,
        installTitle: ui.install.title,
        installCaption: ui.install.caption,
      },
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
  const parsed = navbarConfigInputSchema.safeParse(body)
  if (!parsed.success) return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  const data = parsed.data

  const navigation = {
    links: data.links,
    loginLabel: data.loginLabel,
    dashboardLabel: data.dashboardLabel,
    menuOpenLabel: data.menuOpenLabel,
    menuCloseLabel: data.menuCloseLabel,
    skipLabel: data.skipLabel,
    publicPagesLabel: data.publicPagesLabel,
    primaryLabel: data.primaryLabel,
  }
  const install = { title: data.installTitle, caption: data.installCaption }
  let oldDoc: unknown = null

  try {
    if (process.env.DATA_PROVIDER === 'atlas') {
      const { getDb } = await import('@/lib/db.js')
      const db = await getDb()
      oldDoc = await db.collection('settings').findOne({ _id: 'site' })
      const result = await db.collection('settings').bulkWrite([
        {
          updateOne: {
            filter: { _id: 'site' },
            update: {
              $set: {
                venueName: data.venueName,
                venueArea: data.venueArea,
                logoUrl: data.logoUrl,
              },
            },
          },
        },
        {
          updateOne: {
            filter: { _id: 'ui' },
            update: {
              $set: {
                'ui.navigation': navigation,
                'ui.install': install,
              },
            },
          },
        },
      ])
      if (result.matchedCount < 2) {
        return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
      }
    } else {
      const [{ settings }, { ui }] = await Promise.all([
        import('@/data/mock/settings.js'),
        import('@/data/mock/ui.js'),
      ])
      Object.assign(settings, {
        venueName: data.venueName,
        venueArea: data.venueArea,
        logoUrl: data.logoUrl,
      })
      Object.assign(ui.navigation, navigation)
      Object.assign(ui.install, install)
    }
  } catch {
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }

  // The navbar lives in the root layout, so every public page's cached
  // HTML must be rebuilt before the next visitor sees the new copy.
  const { revalidatePath } = await import('next/cache')
  revalidatePath('/', 'layout')

  const { cleanupReplacedMedia } = await import('@/lib/media-cleanup.js')
  await cleanupReplacedMedia(oldDoc)

  const { logAudit } = await import('@/lib/audit.js')
  await logAudit({ actor: session.id, action: 'site-config.navbar', target: 'navbar' })
  return NextResponse.json({ ok: true }, { status: 200 })
}
