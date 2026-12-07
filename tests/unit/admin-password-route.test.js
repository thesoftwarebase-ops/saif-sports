import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
  role: 'admin',
  hash: 'HASH',
  audits: [],
}))

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name) => (name === 'saif_access' ? { value: 'sess' } : undefined),
  }),
}))

vi.mock('@/lib/auth.js', () => ({
  sessionUser: async () => ({ id: 'admin-1', role: state.role, user: { passwordHash: state.hash } }),
  refreshBoost: async () => null,
  refreshCookieName: () => 'saif_refresh',
  hashToken: (token) => `hashed:${token}`,
}))

vi.mock('@/lib/csrf.js', () => ({ verifyCsrf: () => true }))
vi.mock('@/lib/audit.js', () => ({
  logAudit: async (entry) => {
    state.audits.push(entry)
  },
}))

vi.mock('bcryptjs', () => ({
  default: {
    compare: async (plain, hash) => plain === 'right-one' && hash === 'HASH',
    hash: async (plain) => `HASHED:${plain}`,
  },
}))

const mockAdmins = vi.hoisted(() => [{ id: 'admin-1', username: 'Desk', passwordHash: 'HASH' }])
vi.mock('@/data/mock/people/users.js', () => ({ admins: mockAdmins, users: [] }))

function request(body) {
  return new Request('http://test/api/admin/profile/password', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
}

beforeEach(() => {
  state.role = 'admin'
  state.hash = 'HASH'
  state.audits.length = 0
  mockAdmins[0].passwordHash = 'HASH'
})

describe('POST /api/admin/profile/password', () => {
  it('refuses anyone who is not an Admin', async () => {
    state.role = 'player'
    const { POST } = await import('@/app/api/admin/profile/password/route')
    const res = await POST(request({ currentPassword: 'right-one', newPassword: 'long-enough-1' }))
    expect(res.status).toBe(401)
    expect(mockAdmins[0].passwordHash).toBe('HASH')
  })

  it('refuses a wrong current password', async () => {
    const { POST } = await import('@/app/api/admin/profile/password/route')
    const res = await POST(request({ currentPassword: 'nope', newPassword: 'long-enough-1' }))
    expect(res.status).toBe(422)
    expect((await res.json()).code).toBe('wrong-current')
    expect(mockAdmins[0].passwordHash).toBe('HASH')
  })

  it('hashes the new password and audits the change', async () => {
    const { POST } = await import('@/app/api/admin/profile/password/route')
    const res = await POST(request({ currentPassword: 'right-one', newPassword: 'long-enough-1' }))
    expect(res.status).toBe(200)
    expect(mockAdmins[0].passwordHash).toBe('HASHED:long-enough-1')
    expect(state.audits[0]).toMatchObject({ action: 'admin.password.change', target: 'admin-1' })
  })

  it('refuses a short new password', async () => {
    const { POST } = await import('@/app/api/admin/profile/password/route')
    const res = await POST(request({ currentPassword: 'right-one', newPassword: 'short' }))
    expect(res.status).toBe(422)
    expect(mockAdmins[0].passwordHash).toBe('HASH')
  })
})
