/**
 * Session auth (server-only). Player + admin sessions share this.
 *
 * Access token (short, `ACCESS_TOKEN_TTL`) proves identity per request.
 * Refresh token (long, `REFRESH_TOKEN_TTL`) mints new access tokens;
 * only its SHA-256 hash is stored (mock memory now, `refreshTokens`
 * collection on Atlas) so a DB read never leaks a live token.
 */
import 'server-only'
import crypto from 'node:crypto'
import { SignJWT, jwtVerify } from 'jose'

function secret(which) {
  const value = process.env[which]
  if (!value) throw new Error(`${which} is not set.`)
  return new TextEncoder().encode(value)
}

export async function signAccessToken({ id, role }) {
  return new SignJWT({ sub: id, role })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(process.env.ACCESS_TOKEN_TTL ?? '15m')
    .sign(secret('JWT_ACCESS_SECRET'))
}

export async function signRefreshToken({ id }) {
  // jti makes every mint unique — without it, two mints in the same
  // second are byte-identical and single-use rotation can't tell them
  // apart (caught live: replay inside the second rotated again).
  return new SignJWT({ sub: id, kind: 'refresh' })
    .setProtectedHeader({ alg: 'HS256' })
    .setJti(crypto.randomUUID())
    .setIssuedAt()
    .setExpirationTime(process.env.REFRESH_TOKEN_TTL ?? '30d')
    .sign(secret('JWT_REFRESH_SECRET'))
}

export function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex')
}

export async function verifyAccessToken(token) {
  try {
    const { payload } = await jwtVerify(token, secret('JWT_ACCESS_SECRET'))
    return { ok: true, id: payload.sub, role: payload.role }
  } catch {
    return { ok: false }
  }
}

export async function verifyRefreshToken(token) {
  try {
    const { payload } = await jwtVerify(token, secret('JWT_REFRESH_SECRET'))
    if (payload.kind !== 'refresh') return { ok: false }
    return { ok: true, id: payload.sub }
  } catch {
    return { ok: false }
  }
}

/*
 * `__Host-` refresh cookie in production (Secure + Path=/ + no Domain —
 * localhost HTTP can't set it, so dev keeps the plain name). The access
 * cookie stays plain in both: the brief prefixes the refresh token only.
 */
export function refreshCookieName() {
  return process.env.NODE_ENV === 'production' ? '__Host-saif_refresh' : 'saif_refresh'
}

/**
 * Full session check: valid signature AND the account still exists.
 * Deleted users lose access immediately — a live JWT alone is not enough.
 */
export async function sessionUser(token) {
  if (!token) return null
  const session = await verifyAccessToken(token)
  if (!session.ok) return null
  const { getUserById } = await import('../data/site.js')
  const user = await getUserById(session.id)
  if (!user) return null
  return { id: session.id, role: session.role, user }
}

// ── Mock refresh store (dev/test only; Atlas uses `refreshTokens`) ──

const mockRefreshTokens = new Map()

export function storeMockRefresh({ tokenHash, userId, expiresAt }) {
  mockRefreshTokens.set(tokenHash, { userId, expiresAt })
}

export function readMockRefresh(tokenHash) {
  return mockRefreshTokens.get(tokenHash) ?? null
}

export function removeMockRefresh(tokenHash) {
  mockRefreshTokens.delete(tokenHash)
}

// Reuse defense: drop every session belonging to a user.
export function removeAllMockRefreshForUser(userId) {
  for (const [hash, record] of mockRefreshTokens) {
    if (record.userId === userId) mockRefreshTokens.delete(hash)
  }
}

/*
 * Single-use rotation core, shared by /api/refresh and /api/me.
 * Valid JWT + known hash → old dies, fresh pair minted + stored.
 * Valid JWT + unknown hash → already rotated or revoked: theft
 * suspected, every session for the user dies. Expired/invalid JWT →
 * plain expiry, nothing revoked. Never throws audit; store failures
 * surface as { ok:false, code:'store-failed' }.
 */
export async function rotateSession(presented) {
  // Single-flight per presented token: parallel 401s (every mounted
  // caller at access expiry, two tabs at once) must queue on ONE
  // rotation. Without this, caller B's lookup lands after caller A's
  // delete, reads as a replay, and the reuse nuke logs the user out —
  // the login↔dashboard ping-pong. Genuinely sequential replays (after
  // completion) still hit reuse below, as theft defense requires.
  if (presented) {
    const key = hashToken(presented)
    const running = inflightRotations.get(key)
    if (running) return running
    const p = rotateSessionInner(presented)
    inflightRotations.set(key, p)
    try {
      return await p
    } finally {
      if (inflightRotations.get(key) === p) inflightRotations.delete(key)
    }
  }
  return rotateSessionInner(presented)
}

const inflightRotations = new Map()

async function rotateSessionInner(presented) {
  const { logAudit } = await import('./audit.js')
  const checked = await verifyRefreshToken(presented)
  if (!checked.ok) return { ok: false, code: 'expired' }
  const tokenHash = hashToken(presented)

  if (process.env.DATA_PROVIDER === 'atlas') {
    try {
      const { getDb } = await import('./db.js')
      const db = await getDb()
      const stored = await db.collection('refreshTokens').findOne({ tokenHash })
      if (!stored) {
        // Miss can mean theft — or an innocent race: a request that left
        // with the previous token while another rotation completed first
        // (two tabs, guard + chrome firing together). The previous hash
        // stays graced briefly after each rotation; a hit there dies
        // quietly as expired WITHOUT nuking every session. Anything else
        // is a genuine replay → revoke all.
        const { getUserById } = await import('../data/site.js')
        const owner = await getUserById(checked.id)
        const grace = owner?.prevRefresh ?? null
        if (grace?.hash === tokenHash && typeof grace.until === 'number' && grace.until > Date.now()) {
          await logAudit({ actor: checked.id, action: 'refresh.stale' })
          return { ok: false, code: 'expired' }
        }
        await db.collection('refreshTokens').deleteMany({ userId: checked.id })
        await logAudit({ actor: checked.id, action: 'refresh.reuse' })
        return { ok: false, code: 'reuse' }
      }
      if (stored.expiresAt.getTime() < Date.now()) {
        await db.collection('refreshTokens').deleteOne({ tokenHash })
        return { ok: false, code: 'expired' }
      }
      await db.collection('refreshTokens').deleteOne({ tokenHash })
    } catch {
      return { ok: false, code: 'store-failed' }
    }
  } else {
    const { getUserById: getMockUser } = await import('../data/site.js')
    const owner = await getMockUser(checked.id)
    const stored = readMockRefresh(tokenHash)
    if (!stored) {
      const grace = owner?.prevRefresh ?? null
      if (grace?.hash === tokenHash && typeof grace.until === 'number' && grace.until > Date.now()) {
        await logAudit({ actor: checked.id, action: 'refresh.stale' })
        return { ok: false, code: 'expired' }
      }
      removeAllMockRefreshForUser(checked.id)
      await logAudit({ actor: checked.id, action: 'refresh.reuse' })
      return { ok: false, code: 'reuse' }
    }
    if (stored.expiresAt < Date.now()) {
      removeMockRefresh(tokenHash)
      return { ok: false, code: 'expired' }
    }
    removeMockRefresh(tokenHash)
  }

  const { getUserById } = await import('../data/site.js')
  const user = await getUserById(checked.id)
  if (!user) return { ok: false, code: 'no-account' }
  const role = user.role ?? 'player'
  const [access, refresh] = await Promise.all([
    signAccessToken({ id: checked.id, role }),
    signRefreshToken({ id: checked.id }),
  ])
  const nextHash = hashToken(refresh)
  const refreshExpires = Date.now() + 30 * 24 * 3600 * 1000
  // Grace the just-consumed hash briefly: a request already in flight
  // with it is a race, not theft (see the miss path above).
  const graceUntil = Date.now() + 120 * 1000
  if (process.env.DATA_PROVIDER === 'atlas') {
    try {
      const { getDb } = await import('./db.js')
      const db = await getDb()
      await db.collection('refreshTokens').insertOne({
        tokenHash: nextHash,
        userId: checked.id,
        expiresAt: new Date(refreshExpires),
        createdAt: new Date(),
      })
      await db
        .collection('users')
        .updateOne({ _id: checked.id }, { $set: { prevRefresh: { hash: tokenHash, until: graceUntil } } })
        .catch(() => null)
      await db
        .collection('admins')
        .updateOne({ _id: checked.id }, { $set: { prevRefresh: { hash: tokenHash, until: graceUntil } } })
        .catch(() => null)
      // Hand-made docs carry ObjectId _ids under string JWT subs —
      // without this fallback the grace never lands and chiefs nuke.
      if (/^[0-9a-fA-F]{24}$/.test(checked.id)) {
        try {
          const { ObjectId } = await import('mongodb')
          const oid = new ObjectId(checked.id)
          await db
            .collection('users')
            .updateOne({ _id: oid }, { $set: { prevRefresh: { hash: tokenHash, until: graceUntil } } })
            .catch(() => null)
          await db
            .collection('admins')
            .updateOne({ _id: oid }, { $set: { prevRefresh: { hash: tokenHash, until: graceUntil } } })
            .catch(() => null)
        } catch {
          // Best-effort; unmatched docs simply skip grace.
        }
      }
    } catch {
      return { ok: false, code: 'store-failed' }
    }
  } else {
    storeMockRefresh({ tokenHash: nextHash, userId: checked.id, expiresAt: refreshExpires })
    try {
      // toPlain() copies — grace must land on the source row itself.
      const people = await import('../data/mock/people/users.js')
      const row = (people.users ?? []).find((u) => u?.id === checked.id) ?? (people.admins ?? []).find((a) => a?.id === checked.id) ?? null
      if (row) row.prevRefresh = { hash: tokenHash, until: graceUntil }
    } catch {
      // Best-effort; the miss path simply treats it as a replay.
    }
  }
  await logAudit({ actor: checked.id, action: 'refresh.ok' })
  return { ok: true, access, refresh, user, role }
}

/*
 * Gate-grade check for server-rendered pages: valid refresh signature +
 * account still exists. Store/reuse enforcement stays in the cookie-
 * setting routes (/api/refresh, /api/me) — pages can't set cookies, and
 * the client heals the pair on mount. Keeps full reloads after access
 * expiry from kicking a live player back to login.
 */
export async function refreshBoost(refreshToken) {
  if (!refreshToken) return null
  const checked = await verifyRefreshToken(refreshToken)
  if (!checked.ok) return null
  const { getUserById } = await import('../data/site.js')
  const user = await getUserById(checked.id)
  if (!user) return null
  return { id: checked.id, role: user.role ?? 'player', user }
}
