import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({ role: 'super-admin' }))

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name) => (name === 'saif_access' ? { value: 'sess' } : undefined),
  }),
}))

vi.mock('@/lib/auth.js', () => ({
  sessionUser: async () => ({ user: { phone: '+919000000001' }, role: state.role }),
}))

vi.mock('@/lib/unpaid.js', () => ({
  releaseUnpaidExpired: async () => 0,
}))

import { GET } from '@/app/api/availability/route'
import { courts } from '@/data/mock/catalog/courts.js'
import { closures } from '@/data/mock/booking/closures.js'

const COURT = {
  id: 'avail-court-1',
  sportId: 'cricket-football',
  name: 'Court 1',
  order: 1,
  basePricePaise: null,
  advancePercent: null,
  slotLengthMinutes: null,
  peakPricePaise: null,
}

const originalClosures = closures.length

function request(date, { role = 'super-admin', allDates = false, ip = '10.0.0.1' } = {}) {
  state.role = role
  const url = `http://test/api/availability?sport=cricket-football&date=${date}${allDates ? '&allDates=1' : ''}`
  return GET(new Request(url, { headers: { 'x-forwarded-for': ip } }))
}

beforeEach(() => {
  vi.stubEnv('DATA_PROVIDER', 'mock')
  courts.length = 0
  courts.push(COURT)
  state.role = 'super-admin'
})

afterEach(() => {
  vi.unstubAllEnvs()
  courts.length = 0
  closures.length = originalClosures
})

describe('GET /api/availability on past dates', () => {
  it('marks every block of a past date as past for staff history', async () => {
    const res = await request('2001-04-02', { role: 'super-admin', allDates: true, ip: '10.0.0.2' })
    expect(res.status).toBe(200)
    const data = await res.json()
    const slots = data.courts[0].slots
    expect(slots.length).toBeGreaterThan(0)
    expect(slots.every((s) => s.status === 'past')).toBe(true)
  })

  it('lets the Admin read a past date with allDates=1 too', async () => {
    const res = await request('2001-04-02', { role: 'admin', allDates: true, ip: '10.0.0.3' })
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.courts[0].slots.every((s) => s.status === 'past')).toBe(true)
  })

  it('keeps players and non-allDates requests outside the window', async () => {
    const player = await request('2001-04-02', { role: 'player', allDates: true, ip: '10.0.0.4' })
    expect(player.status).toBe(422)

    const adminWindow = await request('2001-04-02', { role: 'admin', allDates: false, ip: '10.0.0.5' })
    expect(adminWindow.status).toBe(422)
  })

  it('keeps a closed block closed on a past date, not passed', async () => {
    closures.push({
      id: 'cl-avail-1',
      date: '2001-04-03',
      note: 'Rain',
      sport: null,
      court: null,
      start: '06:00',
      end: '07:00',
    })
    const res = await request('2001-04-03', { role: 'super-admin', allDates: true, ip: '10.0.0.6' })
    expect(res.status).toBe(200)
    const data = await res.json()
    const slots = data.courts[0].slots
    const closed = slots.filter((s) => s.status === 'closed')
    expect(closed.map((s) => s.start)).toEqual(['06:00', '06:30'])
    expect(closed.every((s) => s.note === 'Rain')).toBe(true)
    expect(slots.filter((s) => s.status !== 'closed').every((s) => s.status === 'past')).toBe(true)
  })

  it('keeps future staff dates free, not past', async () => {
    const res = await request('2099-01-01', { role: 'super-admin', allDates: true, ip: '10.0.0.7' })
    expect(res.status).toBe(200)
    const data = await res.json()
    const slots = data.courts[0].slots
    expect(slots.length).toBeGreaterThan(0)
    expect(slots.every((s) => s.status === 'free')).toBe(true)
  })
})
