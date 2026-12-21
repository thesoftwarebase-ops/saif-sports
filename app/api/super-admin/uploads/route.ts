import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import {
  validateUpload,
  localMediaEnabled,
  MAX_UPLOAD_BYTES,
  MAX_VIDEO_BYTES,
} from '@/lib/media.js'

/*
 * Staff cover uploads — super-admin only (same gate as sports CRUD).
 * Multipart file → ImageKit CDN URL (or local `/media/*` URL when
 * MEDIA_PROVIDER=local), stored organized:
 * sport covers land in /saif-sports/sports as sport-NN-<stamp>.<ext>,
 * NN being the next catalog number so the library stays sequential.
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

export async function POST(request: Request) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown'
  const retryAfter = limited(ip)
  if (retryAfter > 0) {
    const res = NextResponse.json({ ok: false, code: 'slow-down', retryAfterSecs: retryAfter }, { status: 429 })
    res.headers.set('Retry-After', String(retryAfter))
    return res
  }
  const session = await staffSession()
  if (!session) return NextResponse.json({ ok: false, code: 'unauthorized' }, { status: 401 })
  const { verifyCsrf } = await import('@/lib/csrf.js')
  if (!verifyCsrf(request)) {
    return NextResponse.json({ ok: false, code: 'csrf' }, { status: 403 })
  }

  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return NextResponse.json({ ok: false, code: 'bad-body' }, { status: 400 })
  }
  const file = form.get('file')
  if (!file || typeof file !== 'object' || typeof (file as File).arrayBuffer !== 'function') {
    return NextResponse.json({ ok: false, code: 'no-file' }, { status: 422 })
  }
  const f = file as File
  const kind = String(form.get('kind') ?? '')
  const isBrandLogo = kind === 'brand-logo'
  const isVideoUpload =
    kind === 'hero-video' || kind === 'about-video' || kind === 'event-video'
  const isSportCover = kind === 'sport-cover'
  const isSiteImage =
    kind === 'site-image' ||
    kind === 'home-hero-poster' ||
    kind === 'home-experience-image' ||
    kind === 'home-visit-image' ||
    kind === 'about-hero-image' ||
    kind === 'about-owner-image' ||
    kind === 'event-photo'
  // Event photos expose a compression switch in the editor. Everything else
  // keeps the existing automatic optimisation. Off means the original bytes
  // are uploaded unchanged (still within the size limit).
  const compressImage = kind !== 'event-photo' || form.get('compress') !== '0'
  const maxBytes = isVideoUpload ? MAX_VIDEO_BYTES : MAX_UPLOAD_BYTES
  if (f.size === 0 || f.size > maxBytes) {
    return NextResponse.json({ ok: false, code: 'too-large' }, { status: 422 })
  }
  const check = validateUpload({
    mime: f.type,
    bytes: f.size,
    name: f.name,
    kind: isVideoUpload ? 'video' : 'image',
  })
  if (!check.ok) {
    return NextResponse.json({ ok: false, code: 'invalid', reason: check.reason }, { status: 422 })
  }
  if (isVideoUpload) {
    const { getIntegrationConfig } = await import('@/lib/integrations.js')
    const integration = await getIntegrationConfig()
    if (!localMediaEnabled() && integration.media.provider !== 'imagekit') {
      return NextResponse.json({ ok: false, code: 'media-live-required' }, { status: 422 })
    }
  }

  // One tidy ImageKit tree. New assets drop straight into the surface they
  // belong to, so the library reads like the site itself.
  const FOLDERS = {
    'brand-logo': '/saif-sports/branding',
    'sport-cover': '/saif-sports/sports/covers',
    'hero-video': '/saif-sports/home/hero/videos',
    'home-hero-poster': '/saif-sports/home/hero/posters',
    'home-experience-image': '/saif-sports/home/experience',
    'home-visit-image': '/saif-sports/home/first-visit',
    'about-video': '/saif-sports/about/videos',
    'about-hero-image': '/saif-sports/about/hero',
    'about-owner-image': '/saif-sports/about/owner',
    'event-video': '/saif-sports/events/videos',
    'event-photo': '/saif-sports/events/photos',
    'site-image': '/saif-sports/site',
  } as const
  const BASES = {
    'brand-logo': 'brand-logo',
    'hero-video': 'hero-video',
    'home-hero-poster': 'hero-poster',
    'home-experience-image': 'experience',
    'home-visit-image': 'first-visit',
    'about-video': 'about-video',
    'about-hero-image': 'about-hero',
    'about-owner-image': 'owner',
    'event-video': 'event-video',
    'event-photo': 'event-photo',
    'site-image': 'site-image',
  } as const
  let folder: string = FOLDERS[kind as keyof typeof FOLDERS] ?? '/saif-sports/misc'
  let base: string | null = BASES[kind as keyof typeof BASES] ?? 'asset'
  if (isSportCover) {
    try {
      const { getDb } = await import('@/lib/db')
      const db = await getDb()
      const nn = String((await db.collection('sports').countDocuments()) + 1).padStart(2, '0')
      base = `sport-${nn}`
    } catch {
      return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
    }
  }

  try {
    let bytes = Buffer.from(await f.arrayBuffer())
    let mime = check.mime
    if (isBrandLogo) {
      try {
        const sharp = (await import('sharp')).default
        bytes = await sharp(bytes)
          .resize(512, 512, { fit: 'inside', withoutEnlargement: true })
          .webp({ quality: 88 })
          .toBuffer()
        mime = 'image/webp'
      } catch {
        // Keep the original format if sharp cannot decode it.
      }
    } else if (isSportCover && mime !== 'image/gif' && mime !== 'image/svg+xml') {
      // Sport covers never render larger than a console/dashboard card.
      // Compress future uploads only — existing covers stay untouched and
      // are served through delivery transforms.
      try {
        const sharp = (await import('sharp')).default
        bytes = await sharp(bytes)
          .resize(1200, 1200, { fit: 'inside', withoutEnlargement: true })
          .webp({ quality: 82 })
          .toBuffer()
        mime = 'image/webp'
      } catch {
        // Unknown image codec: ImageKit still gets the original bytes.
      }
    } else if (
      isSiteImage &&
      compressImage &&
      mime !== 'image/gif' &&
      mime !== 'image/svg+xml'
    ) {
      // Site photography is displayed at 1600px max; keep the CDN asset
      // (and the mock data URL) compact without touching the crop. GIFs
      // and SVGs keep their animation/vector form.
      try {
        const sharp = (await import('sharp')).default
        bytes = await sharp(bytes)
          .resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
          .webp({ quality: 88 })
          .toBuffer()
        mime = 'image/webp'
      } catch {
        // Unknown image codec: ImageKit still gets the original bytes.
      }
    }
    const { uploadMedia } = await import('@/lib/media.js')
    const saved = await uploadMedia({
      bytes,
      mime,
      name: f.name,
      folder,
      base,
      kind: isVideoUpload ? 'video' : 'image',
      // One brand logo in ImageKit: later replacements overwrite this file.
      fixedName: isBrandLogo ? 'brand-logo' : null,
    })
    // Mock mode has no CDN: keep a compact data URL so local previews and the
    // public page still show the uploaded media. Local `/media/*` uploads and
    // ImageKit live mode return real URLs.
    const url =
      !saved.local &&
      (isBrandLogo || isSiteImage || isSportCover) &&
      saved.url.startsWith('/media/')
        ? `data:${mime};base64,${bytes.toString('base64')}`
        : saved.url
    const { logAudit } = await import('@/lib/audit.js')
    await logAudit({
      actor: session.id,
      action: isBrandLogo
        ? 'site-config.logo-upload'
        : isSiteImage
          ? 'site-config.image-upload'
          : isVideoUpload
            ? 'site-config.video-upload'
            : isSportCover
              ? 'sports.cover-upload'
              : 'media.upload',
      target: saved.fileId,
    })
    return NextResponse.json({ ok: true, url, fileId: saved.fileId, path: saved.path })
  } catch {
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }
}
