import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'

/*
 * POST /api/logout — signs the player out everywhere. Deletes the refresh
 * token (mock memory / Atlas `refreshTokens`) so a stolen copy dies too,
 * then clears both session cookies. Access tokens expire on their own
 * (15 minutes) and carry nothing revocable client-side.
 */

function clearCookie(name: string) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : ''
  return `${name}=; Path=/; HttpOnly; SameSite=Lax${secure}; Max-Age=0`
}

export async function POST(request: Request) {
  const { verifyCsrf } = await import('@/lib/csrf.js')
  if (!verifyCsrf(request)) {
    return NextResponse.json({ ok: false, code: 'csrf' }, { status: 403 })
  }
  const jar = await cookies()
  const { hashToken, removeMockRefresh, refreshCookieName } = await import('@/lib/auth.js')
  const refresh = jar.get(refreshCookieName())?.value
  if (refresh) {
    const tokenHash = hashToken(refresh)
    if (process.env.DATA_PROVIDER === 'atlas') {
      try {
        const { getDb } = await import('@/lib/db')
        const db = await getDb()
        await db.collection('refreshTokens').deleteOne({ tokenHash })
      } catch {
        // Cookie clearing below still signs the browser out.
      }
    } else {
      removeMockRefresh(tokenHash)
    }
  }

  const res = NextResponse.json({ ok: true }, { status: 200 })
  res.headers.append('Set-Cookie', clearCookie('saif_access'))
  res.headers.append('Set-Cookie', clearCookie(refreshCookieName()))
  try {
    const { sessionUser } = await import('@/lib/auth.js')
    const session = await sessionUser(jar.get('saif_access')?.value)
    const { logAudit } = await import('@/lib/audit.js')
    await logAudit({ actor: session?.id ?? 'unknown', action: 'logout' })
  } catch {
    // Signed out regardless — auditing never blocks it.
  }
  return res
}
