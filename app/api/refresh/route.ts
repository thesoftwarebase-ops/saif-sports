import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'

/*
 * POST /api/refresh — rotates the session pair.
 *
 * Valid refresh JWT + known hash → the old hash dies, a fresh pair is
 * issued and stored (single-use rotation). Valid JWT + UNKNOWN hash →
 * the token was already rotated or revoked: possible theft, so every
 * session for that user dies (mock + Atlas) and the caller re-logs in.
 * Expired/invalid JWT → plain 401, nothing revoked.
 */

function cookie(name: string, value: string, maxAge: number) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : ''
  return `${name}=${value}; Path=/; HttpOnly; SameSite=Lax${secure}; Max-Age=${maxAge}`
}

export async function POST(request: Request) {
  const { verifyCsrf } = await import('@/lib/csrf.js')
  if (!verifyCsrf(request)) {
    return NextResponse.json({ ok: false, code: 'csrf' }, { status: 403 })
  }

  const { rotateSession, refreshCookieName } = await import('@/lib/auth.js')
  const jar = await cookies()
  const presented = jar.get(refreshCookieName())?.value
  if (!presented) return NextResponse.json({ ok: false, code: 'no-session' }, { status: 401 })

  const rotated = await rotateSession(presented)
  if (!rotated.ok) {
    return NextResponse.json({ ok: false, code: rotated.code }, { status: 401 })
  }
  const { access, refresh } = rotated as { access: string; refresh: string }

  const res = NextResponse.json({ ok: true }, { status: 200 })
  res.headers.append('Set-Cookie', cookie('saif_access', access, 15 * 60))
  res.headers.append('Set-Cookie', cookie(refreshCookieName(), refresh, 30 * 24 * 3600))
  return res
}
