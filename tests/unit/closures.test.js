import { describe, expect, it } from 'vitest'
import { closureSchema } from '@/data/schemas.js'
import { closureForBlock } from '@/lib/closures.js'

describe('closureSchema', () => {
  const base = { date: '2026-12-25', note: 'District finals' }

  it('accepts all four levels', () => {
    expect(closureSchema.parse({ ...base, sport: null, court: null, start: null, end: null })).toMatchObject({ sport: null })
    expect(closureSchema.parse({ ...base, sport: 'badminton', court: null, start: null, end: null }).sport).toBe('badminton')
    expect(
      closureSchema.parse({ ...base, sport: 'badminton', court: 'bd-1', start: null, end: null }).court,
    ).toBe('bd-1')
    expect(
      closureSchema.parse({ ...base, sport: null, court: null, start: '10:00', end: '14:00' }).start,
    ).toBe('10:00')
  })

  it('rejects a court without its sport and half windows', () => {
    expect(() =>
      closureSchema.parse({ ...base, sport: null, court: 'bd-1', start: null, end: null }),
    ).toThrow()
    expect(() => closureSchema.parse({ ...base, sport: null, court: null, start: '10:00', end: null })).toThrow()
    expect(() => closureSchema.parse({ ...base, sport: null, court: null, start: '10:00', end: '10:00' })).toThrow()
  })
})

describe('closureForBlock', () => {
  const date = '2026-12-25'
  const at = (over) => ({ date, note: 'x', sport: null, court: null, start: null, end: null, ...over })
  const who = { sportId: 'badminton', courtId: 'bd-1' }

  it('returns null on open blocks and matches each level', () => {
    expect(closureForBlock([], { ...who, start: '09:00' })).toBeNull()
    expect(closureForBlock([at({ note: 'venue' })], { ...who, start: '09:00' })?.note).toBe('venue')
    expect(
      closureForBlock([at({ note: 'sport', sport: 'cricket-football' })], { ...who, start: '09:00' }),
    ).toBeNull()
    expect(
      closureForBlock([at({ note: 'court', sport: 'badminton', court: 'bd-2' })], { ...who, start: '09:00' }),
    ).toBeNull()
    expect(
      closureForBlock([at({ note: 'win', sport: 'badminton', court: 'bd-1', start: '10:00', end: '12:00' })], {
        ...who,
        start: '09:00',
      }),
    ).toBeNull()
  })

  it('narrower scope wins the note', () => {
    const rows = [
      at({ note: 'venue' }),
      at({ note: 'sport', sport: 'badminton' }),
      at({ note: 'court', sport: 'badminton', court: 'bd-1' }),
      at({ note: 'win', sport: 'badminton', court: 'bd-1', start: '10:00', end: '12:00' }),
    ]
    expect(closureForBlock(rows, { ...who, start: '09:00' })?.note).toBe('court')
    expect(closureForBlock(rows, { ...who, start: '10:30' })?.note).toBe('win')
    expect(closureForBlock(rows, { sportId: 'badminton', courtId: 'bd-2', start: '10:30' })?.note).toBe('sport')
  })
})
