import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'

/*
 * GET /api/me — session probe for client chrome (navbar CTA swap,
 * sidebar identity). Reads the httpOnly session cookie server-side and
 * reports { ok, id, role, username, avatarPath } — never the token.
 *
 * Self-healing: a dead access token with a live refresh token rotates
 * inline (reuse-checked) and the new pair ships as cookies, so full
 * reloads after access expiry never kick a live player to login.
 * Unknown/expired → { ok: false }.
 */

export async function GET() {
  const jar = await cookies()
  const { sessionUser, rotateSession, refreshBoost, refreshCookieName } = await import('@/lib/auth.js')
  let session = await sessionUser(jar.get('saif_access')?.value)
  let healed = null
  if (!session) {
    const rotated = await rotateSession(jar.get(refreshCookieName())?.value ?? null)
    if (rotated.ok) {
      healed = rotated
      session = { id: rotated.user.id, role: rotated.role, user: rotated.user }
    } else if (rotated.code === 'reuse') {
      // Stolen token replay — the kill already happened; stay logged out.
      return NextResponse.json({ ok: false }, { status: 200 })
    } else {
      // Refresh-dead: fall back to the signature-only boost so asterisk
      // renders don't flash logged-out before the client redirects.
      const boosted = await refreshBoost(jar.get(refreshCookieName())?.value)
      if (!boosted) return NextResponse.json({ ok: false }, { status: 200 })
      session = boosted
    }
  }
  const { getAvatars, getUi } = await import('@/data/site')
  const [avatars, ui] = await Promise.all([getAvatars(), getUi()])
  let avatarPath = null
  if (session.user.avatarId) {
    avatarPath = avatars.find((a: { id: string }) => a.id === session.user.avatarId)?.path ?? null
  }
  const bgSwatch = session.user.avatarBg
    ? ui.profile.avatarBgOptions.find((o: { id: string }) => o.id === session.user.avatarBg)?.swatch ?? null
    : null
  const username = session.user.username ?? session.user.email ?? 'Player'
  const tagline = typeof session.user.tagline === 'string' ? session.user.tagline : ''
  const res = NextResponse.json(
    {
      ok: true,
      id: session.user.id,
      role: session.role,
      main: session.user.isMainSuperAdmin === true,
      username,
      tagline,
      avatarPath,
      avatarBg: session.user.avatarBg ?? null,
      bgSwatch,
    },
    { status: 200 },
  )
  if (healed) {
    const secure = process.env.NODE_ENV === 'production' ? '; Secure' : ''
    res.headers.append('Set-Cookie', `saif_access=${healed.access}; Path=/; HttpOnly; SameSite=Lax${secure}; Max-Age=${15 * 60}`)
    res.headers.append(
      'Set-Cookie',
      `${refreshCookieName()}=${healed.refresh}; Path=/; HttpOnly; SameSite=Lax${secure}; Max-Age=${30 * 24 * 3600}`,
    )
  }
  return res
}
