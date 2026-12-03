import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { validateUpload, MAX_UPLOAD_BYTES } from '@/lib/media.js'

/*
 * Staff cover uploads — super-admin only (same gate as sports CRUD).
 * Multipart file → ImageKit CDN URL, stored organized:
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
  if (f.size === 0 || f.size > MAX_UPLOAD_BYTES) {
    return NextResponse.json({ ok: false, code: 'too-large' }, { status: 422 })
  }
  const check = validateUpload({ mime: f.type, bytes: f.size })
  if (!check.ok) {
    return NextResponse.json({ ok: false, code: 'invalid', reason: check.reason }, { status: 422 })
  }

  // Sequential placement: sport covers join the /saif-sports/sports
  // sequence under the next catalog number. Brand logos get their own folder
  // and are squared down so the navbar never downloads a full-resolution file.
  const kind = String(form.get('kind') ?? '')
  const isBrandLogo = kind === 'brand-logo'
  let folder = '/saif-sports/misc'
  let base: string | null = null
  if (kind === 'sport-cover') {
    folder = '/saif-sports/sports'
    try {
      const { getDb } = await import('@/lib/db')
      const db = await getDb()
      const nn = String((await db.collection('sports').countDocuments()) + 1).padStart(2, '0')
      base = `sport-${nn}`
    } catch {
      return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
    }
  } else if (isBrandLogo) {
    folder = '/saif-sports/brand'
    base = 'brand-logo'
  }

  try {
    let bytes = Buffer.from(await f.arrayBuffer())
    let mime = f.type
    if (isBrandLogo) {
      const sharp = (await import('sharp')).default
      bytes = await sharp(bytes)
        .resize(512, 512, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 88 })
        .toBuffer()
      mime = 'image/webp'
    }
    const { uploadMedia } = await import('@/lib/media.js')
    const saved = await uploadMedia({ bytes, mime, name: f.name, folder, base })
    // Mock mode has no CDN: keep a compact data URL so local previews and the
    // public navbar still show the uploaded mark. Live mode uses ImageKit.
    const url =
      isBrandLogo && saved.url.startsWith('/media/')
        ? `data:${mime};base64,${bytes.toString('base64')}`
        : saved.url
    const { logAudit } = await import('@/lib/audit.js')
    await logAudit({
      actor: session.id,
      action: isBrandLogo ? 'site-config.logo-upload' : 'sports.cover-upload',
      target: saved.fileId,
    })
    return NextResponse.json({ ok: true, url, fileId: saved.fileId, path: saved.path })
  } catch {
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }
}
