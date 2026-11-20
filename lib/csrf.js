import 'server-only'
import crypto from 'node:crypto'

/*
 * CSRF double-submit (server-only). The server plants a random token in a
 * readable `saif_csrf` cookie; the client echoes it in the `x-csrf-token`
 * header on every POST. Equality is checked timing-safe. SameSite=Lax
 * cookies already block most cross-site posts — this closes the rest.
 * Never throws; a missing pair simply fails closed.
 */

const COOKIE = 'saif_csrf'
const HEADER = 'x-csrf-token'

function secret() {
  const value = process.env.CSRF_SECRET ?? process.env.JWT_ACCESS_SECRET
  if (!value) throw new Error('CSRF_SECRET is not set.')
  return value
}

export function issueCsrfToken() {
  const token = crypto.randomBytes(32).toString('hex')
  const sig = crypto.createHmac('sha256', secret()).update(token).digest('hex')
  return `${token}.${sig}`
}

export function verifyCsrf(request) {
  try {
    const header = request.headers.get(HEADER)
    const raw = request.cookies?.get?.(COOKIE)?.value ?? readCookie(request.headers.get('cookie'), COOKIE)
    if (!header || !raw || header !== raw) return false
    const [token, sig] = raw.split('.')
    if (!token || !sig) return false
    const expect = crypto.createHmac('sha256', secret()).update(token).digest('hex')
    return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expect))
  } catch {
    return false
  }
}

function readCookie(header, name) {
  if (!header) return null
  for (const part of header.split(';')) {
    const i = part.indexOf('=')
    if (i < 0) continue
    if (part.slice(0, i).trim() === name) return part.slice(i + 1).trim()
  }
  return null
}

export const csrfCookieName = COOKIE
export const csrfHeaderName = HEADER
