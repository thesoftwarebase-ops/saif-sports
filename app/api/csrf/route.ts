import { NextResponse } from 'next/server'

/*
 * GET /api/csrf — plants the readable double-submit token for clients
 * that have no session yet (register/login forms). The client echoes it
 * in `x-csrf-token` on every POST. Safe to call any time; rotation is
 * harmless because the server keeps no per-token state.
 */

export async function GET() {
  const { issueCsrfToken } = await import('@/lib/csrf.js')
  const res = NextResponse.json({ ok: true }, { status: 200 })
  res.headers.append(
    'Set-Cookie',
    `saif_csrf=${issueCsrfToken()}; Path=/; SameSite=Lax; Max-Age=${30 * 24 * 3600}`,
  )
  return res
}
