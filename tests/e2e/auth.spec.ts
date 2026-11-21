import { test, expect, request, type APIRequestContext } from '@playwright/test'

/*
 * Auth E2E (Phase 2 exit). Real HTTP against the running app on the mock
 * provider — register → login → recovery → profile, plus the armor:
 * lockout, rotation/reuse, CSRF, rate-limit Retry-After. Each test mints
 * its own phone + X-Forwarded-For bucket, so budgets never collide.
 * Run: boot a mock server (DATA_PROVIDER=mock) on :3100, then
 * CI=1 PLAYWRIGHT_BASE_URL=http://localhost:3100 npx playwright test
 */

const BASE = process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:3000'

function freshPhone() {
  let tail = ''
  for (let i = 0; i < 8; i++) tail += Math.floor(Math.random() * 10)
  return `91${tail}`
}

async function isoContext(tag: string) {
  return request.newContext({
    baseURL: BASE,
    extraHTTPHeaders: { 'X-Forwarded-For': `e2e-${tag}-${Date.now().toString(36)}` },
  })
}

async function csrfToken(ctx: APIRequestContext) {
  const boot = await ctx.get('/api/csrf')
  expect(boot.ok()).toBeTruthy()
  const jar = await ctx.cookies()
  const token = jar.find((c) => c.name === 'saif_csrf')?.value
  expect(token).toBeTruthy()
  return token as string
}

async function post(ctx: APIRequestContext, path: string, body: unknown) {
  // Token is re-read per call: login/register rotate it, and the jar
  // always holds the current one (browsers dedupe same-name cookies).
  const jar = await ctx.cookies()
  const token = jar.find((c) => c.name === 'saif_csrf')?.value
  expect(token).toBeTruthy()
  return ctx.post(path, {
    data: body,
    headers: { 'Content-Type': 'application/json', 'x-csrf-token': token as string },
  })
}

async function inboxOtp(ctx: APIRequestContext, e164: string) {
  const r = await ctx.get('/api/otp/inbox')
  expect(r.ok()).toBeTruthy()
  const items = (await r.json()).items.filter((i: { to: string; otp: string }) => i.to === e164 && i.otp)
  expect(items.length).toBeGreaterThan(0)
  return items[items.length - 1].otp as string
}

async function registerUser(ctx: APIRequestContext, overrides: Record<string, string> = {}) {
  const digits = freshPhone()
  const e164 = `+91${digits}`
  const sent = await post(ctx, '/api/otp/send', { phone: digits })
  expect(sent.ok()).toBeTruthy()
  const otp = await inboxOtp(ctx, e164)
  const reg = await post(
    ctx,
    '/api/register',
    {
      username: 'E2EPlayer',
      phone: digits,
      password: 'password123',
      tagline: 'e2e',
      securityQuestionId: 'sq1',
      securityAnswer: 'cricket',
      otp,
      ...overrides,
    },
  )
  expect(reg.status()).toBe(201)
  return { digits, e164 }
}

async function loginUser(ctx: APIRequestContext, digits: string, password: string) {
  return post(ctx, '/api/login', { phone: digits, password })
}

test('happy path: register → login → me → logout → me-false, gates hold', async () => {
  const ctx = await isoContext('happy')
  await csrfToken(ctx)
  const { digits } = await registerUser(ctx)

  const me = await ctx.get('/api/me')
  expect(me.ok()).toBeTruthy()
  expect((await me.json()).username).toBe('E2EPlayer')

  const dash = await ctx.get('/dashboard')
  expect(dash.ok()).toBeTruthy()

  const out = await post(ctx, '/api/logout', {})
  expect(out.ok()).toBeTruthy()
  const meAfter = await ctx.get('/api/me')
  expect((await meAfter.json()).ok).toBe(false)

  const anon = await (await request.newContext({ baseURL: BASE })).get('/dashboard', { maxRedirects: 0 })
  expect(anon.status()).toBe(307)
  expect(anon.headers().location).toContain('/login')
  await ctx.dispose()
})

test('taken phone refuses with 409', async () => {
  const ctx = await isoContext('taken')
  await csrfToken(ctx)
  const { digits } = await registerUser(ctx)
  const again = await post(ctx, '/api/otp/send', { phone: digits })
  expect(again.status()).toBe(409)
  await ctx.dispose()
})

test('lockout: 5 wrong passwords → 423 locked, even the right one stays locked', async () => {
  const ctx = await isoContext('lockout')
  await csrfToken(ctx)
  const { digits } = await registerUser(ctx)
  for (let i = 0; i < 4; i++) {
    const r = await loginUser(ctx, digits, 'wrongpass1')
    expect(r.status()).toBe(401)
  }
  const fifth = await loginUser(ctx, digits, 'wrongpass1')
  expect(fifth.status()).toBe(423)
  expect(fifth.headers()['retry-after']).toBeTruthy()
  expect((await fifth.json()).code).toBe('locked')
  const right = await loginUser(ctx, digits, 'password123')
  expect(right.status()).toBe(423)
  await ctx.dispose()
})

test('rotation: stale retry dies quietly, true replay still nukes sessions', async () => {
  const ctx = await isoContext('reuse')
  await csrfToken(ctx)
  const { digits } = await registerUser(ctx)
  await loginUser(ctx, digits, 'password123')

  const r1 = (await ctx.cookies()).find((c) => c.name === 'saif_refresh')?.value
  if (!r1) throw new Error('missing refresh token')
  // Six rotations: r1 ages out of the 5-deep grace ring.
  for (let i = 0; i < 6; i += 1) {
    expect((await post(ctx, '/api/refresh', null)).ok()).toBeTruthy()
  }
  const live = (await ctx.cookies()).find((c) => c.name === 'saif_refresh')?.value
  if (!live || live === r1) throw new Error('rotation did not advance')

  const replayCtx = await request.newContext({
    baseURL: BASE,
    extraHTTPHeaders: { 'X-Forwarded-For': `e2e-reuse-replay-${Date.now().toString(36)}` },
  })
  const replayToken = await csrfToken(replayCtx)
  const replay = async (token: string) =>
    replayCtx.post('/api/refresh', {
      data: null,
      headers: { 'x-csrf-token': replayToken, Cookie: `saif_refresh=${token}; saif_csrf=${replayToken}` },
    })

  // Previous-hash retry (two tabs racing, guard + chrome together):
  // dies quietly as expired, everyone else keeps working.
  const lir = (await ctx.cookies()).find((c) => c.name === 'saif_refresh')?.value
  if (!lir) throw new Error('missing live token')
  expect((await post(ctx, '/api/refresh', null)).ok()).toBeTruthy()
  const prev = (await ctx.cookies()).find((c) => c.name === 'saif_refresh')?.value
  if (!prev) throw new Error('missing previous token')
  const stale = await replay(lir)
  expect(stale.status()).toBe(401)
  expect((await stale.json()).code).toBe('expired')
  expect((await post(ctx, '/api/refresh', null)).ok()).toBeTruthy()

  // Aged-out replay is genuine theft: 401 reuse, every session revoked.
  const theft = await replay(r1)
  expect(theft.status()).toBe(401)
  expect((await theft.json()).code).toBe('reuse')

  const dead = await post(ctx, '/api/refresh', null)
  expect(dead.status()).toBe(401)
  await ctx.dispose()
  await replayCtx.dispose()
})

test('csrf: mutation without token → 403', async () => {
  const ctx = await isoContext('csrf')
  const bare = await ctx.post('/api/login', {
    data: { phone: '9100000000', password: 'x' },
    headers: { 'Content-Type': 'application/json' },
  })
  expect(bare.status()).toBe(403)
  expect((await bare.json()).code).toBe('csrf')
  await ctx.dispose()
})

test('rate limits carry Retry-After', async () => {
  const ctx = await isoContext('ratelimit')
  await csrfToken(ctx)
  for (let i = 0; i < 5; i++) {
    await post(ctx, '/api/otp/send', { phone: '123' })
  }
  const sixth = await post(ctx, '/api/otp/send', { phone: '123' })
  expect(sixth.status()).toBe(429)
  expect(sixth.headers()['retry-after']).toBeTruthy()
  expect((await sixth.json()).retryAfterSecs).toBeGreaterThan(0)
  await ctx.dispose()
})

test('profile chain: details → phone swap → password → security → recovery', async () => {
  const ctx = await isoContext('chain')
  await csrfToken(ctx)
  const { digits } = await registerUser(ctx)

  const edit = await post(ctx, '/api/profile/details', { username: 'E2ERenamed', tagline: 'still-e2e' })
  expect(edit.ok()).toBeTruthy()
  expect((await edit.json()).username).toBe('E2ERenamed')

  const newDigits = freshPhone()
  const sent = await post(ctx, '/api/otp/send', { phone: newDigits })
  expect(sent.ok()).toBeTruthy()
  const otp = await inboxOtp(ctx, `+91${newDigits}`)
  const swap = await post(ctx, '/api/profile/phone', { phone: newDigits, otp })
  expect(swap.ok()).toBeTruthy()

  const pw = await post(ctx, '/api/profile/password', { currentPassword: 'password123', newPassword: 'newpass123' })
  expect(pw.ok()).toBeTruthy()
  const sec = await post(
    ctx,
    '/api/profile/security',
    { currentPassword: 'newpass123', securityQuestionId: 'sq2', securityAnswer: 'riverside' },
  )
  expect(sec.ok()).toBeTruthy()

  const start = await post(ctx, '/api/recovery/start', { phone: newDigits })
  expect(start.ok()).toBeTruthy()
  const reset = await post(
    ctx,
    '/api/recovery/reset',
    { phone: newDigits, answer: 'riverside', newPassword: 'finalpass1' },
  )
  expect(reset.ok()).toBeTruthy()

  const fresh = await isoContext('chain-login')
  await csrfToken(fresh)
  const login = await loginUser(fresh, newDigits, 'finalpass1')
  expect(login.ok()).toBeTruthy()
  await ctx.dispose()
  await fresh.dispose()
})
