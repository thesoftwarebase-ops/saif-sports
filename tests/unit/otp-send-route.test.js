import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({ fail: 0, calls: [] }))

vi.mock('@/lib/csrf.js', () => ({ verifyCsrf: () => true }))
vi.mock('@/data/site', () => ({ getUserByPhone: async () => null }))
vi.mock('@/lib/notify.js', () => ({
  sendOtp: async (phone) => {
    state.calls.push(phone)
    if (state.fail > 0) {
      state.fail -= 1
      return { ok: false, provider: 'whatsapp', reason: 'network' }
    }
    return { ok: true, provider: 'mock' }
  },
}))

function send(phone, ip) {
  return new Request('http://test/api/otp/send', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': ip },
    body: JSON.stringify({ phone }),
  })
}

beforeEach(() => {
  state.fail = 0
  state.calls.length = 0
})

describe('POST /api/otp/send per-phone throttle', () => {
  it('allows five sends per phone across different IPs, then returns 429', async () => {
    const { POST } = await import('@/app/api/otp/send/route')
    const phone = '9111111111'
    for (let i = 0; i < 5; i += 1) {
      const res = await POST(send(phone, `10.0.0.${i + 1}`))
      expect(res.status).toBe(200)
    }
    expect(state.calls).toHaveLength(5)
    const blocked = await POST(send(phone, '10.0.0.6'))
    expect(blocked.status).toBe(429)
    expect(blocked.headers.get('Retry-After')).toBeTruthy()
    const data = await blocked.json()
    expect(data.ok).toBe(false)
    expect(data.code).toBe('slow-down')
    expect(data.retryAfterSecs).toBeGreaterThan(0)
    expect(state.calls).toHaveLength(5)
  })

  it('does not burn the phone quota when the provider send fails', async () => {
    const { POST } = await import('@/app/api/otp/send/route')
    const phone = '9222222222'
    state.fail = 5
    for (let i = 0; i < 5; i += 1) {
      const res = await POST(send(phone, `10.0.1.${i + 1}`))
      expect(res.status).toBe(503)
    }
    expect(state.calls).toHaveLength(5)
    const ok = await POST(send(phone, '10.0.1.6'))
    expect(ok.status).toBe(200)
    expect(state.calls).toHaveLength(6)
  })

  it('does not burn the IP quota when the provider send fails', async () => {
    const { POST } = await import('@/app/api/otp/send/route')
    const phone = '9333333333'
    const ip = '10.0.2.1'
    state.fail = 5
    for (let i = 0; i < 5; i += 1) {
      const res = await POST(send(phone, ip))
      expect(res.status).toBe(503)
    }
    expect(state.calls).toHaveLength(5)
    const ok = await POST(send(phone, ip))
    expect(ok.status).toBe(200)
    expect(state.calls).toHaveLength(6)
  })
})
