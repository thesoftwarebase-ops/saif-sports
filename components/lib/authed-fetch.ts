/*
 * Session-aware fetch for client islands. Attaches the double-submit
 * CSRF token (bootstrapping it via GET /api/csrf for pre-login forms),
 * and — when `session: true` — heals an expired access token with one
 * silent rotation before retrying. Public calls (login, register, OTP)
 * pass no flag: their 401s are semantic (wrong password), never a cue
 * to rotate. On a dead refresh the player is sent back to login.
 */

function csrfFromCookie(): string | null {
  if (typeof document === 'undefined') return null
  for (const part of document.cookie.split(';')) {
    const i = part.indexOf('=')
    if (i < 0) continue
    if (part.slice(0, i).trim() === 'saif_csrf') return part.slice(i + 1).trim()
  }
  return null
}

async function ensureCsrf(): Promise<string | null> {
  let token = csrfFromCookie()
  if (!token) {
    try {
      await fetch('/api/csrf', { method: 'GET' })
    } catch {
      // Bootstrap is best-effort; the route fails closed without it.
    }
    token = csrfFromCookie()
  }
  return token
}

export interface AuthedOptions extends RequestInit {
  session?: boolean
}

// Single-flight refresh: when the 15-minute access token lapses, every
// mounted session-aware caller 401s at once. Without this, each fires its
// own /api/refresh with the SAME refresh token — the second looks like a
// replay, trips reuse detection, and nukes all sessions. One shared
// promise per tab: concurrent callers queue on it instead of racing.
let inflightRefresh: Promise<{ ok: boolean; code?: string }> | null = null

function queuedRefresh(token: string | null): Promise<{ ok: boolean; code?: string }> {
  if (!inflightRefresh) {
    inflightRefresh = (async () => {
      try {
        // Never let a hung refresh spin the UI forever — 8s and out.
        const rotated = await fetch('/api/refresh', {
          method: 'POST',
          headers: token ? { 'x-csrf-token': token } : {},
          signal: AbortSignal.timeout(8000),
        })
        if (rotated.ok) return { ok: true }
        const data = await rotated.json().catch(() => null)
        return { ok: false, code: typeof data?.code === 'string' ? data.code : undefined }
      } catch {
        return { ok: false }
      } finally {
        inflightRefresh = null
      }
    })()
  }
  return inflightRefresh
}

export async function authedFetch(input: RequestInfo | URL, init: AuthedOptions = {}): Promise<Response> {
  const { session, ...rest } = init
  const token = await ensureCsrf()
  const headers = { ...((rest.headers as Record<string, string> | undefined) ?? {}) }
  if (token) headers['x-csrf-token'] = token
  // No call hangs forever: file saves recompile the dev server and the
  // network can stall — default 25s cap unless the caller sets its own.
  const withTimeout: RequestInit =
    rest.signal != null ? rest : { ...rest, signal: AbortSignal.timeout(25000) }
  let res = await fetch(input, { ...withTimeout, headers })
  if (session && res.status === 401) {
    const outcome = await queuedRefresh(token)
    if (outcome.ok) {
      res = await fetch(input, { ...withTimeout, headers })
    } else if (typeof window !== 'undefined' && outcome.code && ['reuse', 'expired', 'no-session', 'no-account'].includes(outcome.code)) {
      try {
        window.sessionStorage.removeItem('saif-me')
      } catch {
        // Private mode: nothing cached.
      }
      // Session is dead (reuse/expired): hard navigation is intentional —
      // this module has no router, and the login gate must re-run server-side.
      // Each role returns to its own door.
      const path = window.location.pathname
      const door = path.startsWith('/admin')
        ? '/admin/login'
        : path.startsWith('/super-admin')
          ? '/super-admin/login'
          : '/login'
      window.location.href = door
    }
  }
  return res
}
