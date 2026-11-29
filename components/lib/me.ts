'use client'

/*
 * Shared identity read. Five chrome pieces (navbar CTA, player sidebar,
 * staff chrome, mobile top bar, session guard) used to fire their own
 * `fetch('/api/me', { cache: 'no-store' })` on every mount — StrictMode
 * doubled that in dev and a single dashboard load sprayed 8+ calls at
 * Atlas. Now every call shares one 30s memory cache plus one in-flight
 * request; `force` skips the cache (refresh buttons, tab re-taps) while
 * still sharing the flight. Components keep their own sessionStorage
 * paint; this only dedupes the network.
 */

import { authedFetch } from '@/components/lib/authed-fetch'

export interface Me {
  id: string
  role: string
  main: boolean
  username: string
  tagline: string
  avatarPath: string | null
  avatarBg: string | null
  bgSwatch: string | null
}

const TTL_MS = 30_000

let mem: { at: number; me: Me | null } | null = null
// Shared PARSED result — never the Response itself: a body can be read
// exactly once, so sharing the response starved whoever parsed second
// (guard read "dead" while gates read "alive": the login loop, and the
// sidebar identity that never loaded).
let inflight: Promise<{ status: number; data: unknown }> | null = null
let listening = false

function fetchOnce(): Promise<{ status: number; data: unknown }> {
  if (inflight) return inflight
  const p: Promise<{ status: number; data: unknown }> = (async () => {
    try {
      const res = await authedFetch('/api/me', { cache: 'no-store', session: true })
      const data = await res.json().catch(() => null)
      return { status: res.status, data }
    } catch {
      return { status: 0, data: null }
    }
  })()
  inflight = p
  const clear = () => {
    if (inflight === p) inflight = null
  }
  p.then(clear, clear)
  return p
}

if (typeof window !== 'undefined' && !listening) {
  listening = true
  // Profile saves repaint chrome through storage + state; drop the
  // memory copies too so the next read refetches instead of serving stale.
  window.addEventListener('saif-me-changed', () => {
    mem = null
    probeMem = null
  })
}

function toMe(data: unknown): Me | null {
  const d = data as {
    ok?: boolean
    id?: string
    role?: string
    main?: boolean
    username?: string
    tagline?: string
    avatarPath?: string | null
    avatarBg?: string | null
    bgSwatch?: string | null
  } | null
  if (!d?.ok) return null
  return {
    id: typeof d.id === 'string' ? d.id : '',
    role: typeof d.role === 'string' ? d.role : '',
    main: d.main === true,
    username: typeof d.username === 'string' ? d.username : 'Player',
    tagline: typeof d.tagline === 'string' ? d.tagline : '',
    avatarPath: d.avatarPath ?? null,
    avatarBg: d.avatarBg ?? null,
    bgSwatch: d.bgSwatch ?? null,
  }
}

export async function getMe(force = false): Promise<Me | null> {
  if (!force && mem && Date.now() - mem.at < TTL_MS) return mem.me
  const { status, data } = await fetchOnce()
  const me = status >= 200 && status < 300 ? toMe(data) : null
  if (me) mem = { at: Date.now(), me }
  return me
}

/*
 * Guard-grade probe: 'alive' only on an authoritative yes, 'dead' only
 * on an authoritative no (4xx with ok:false), 'unknown' for everything
 * transient — the guard never logs out on 'unknown'. Fresh 'alive'
 * answers are shared for 30s (focus flutters and tab re-taps reuse
 * them); anything else is always re-verified live so a dead session
 * still bounces promptly.
 */
let probeMem: { at: number; state: 'alive' | 'dead' | 'unknown' } | null = null

export async function probeSession(): Promise<'alive' | 'dead' | 'unknown'> {
  if (probeMem && probeMem.state === 'alive' && Date.now() - probeMem.at < TTL_MS) return 'alive'
  try {
    const { status, data } = await fetchOnce()
    if (status === 0) return 'unknown'
    if (status >= 200 && status < 300 && (data as { ok?: boolean } | null)?.ok) {
      probeMem = { at: Date.now(), state: 'alive' }
      return 'alive'
    }
    if (status >= 500) return 'unknown'
    return 'dead'
  } catch {
    return 'unknown'
  }
}
