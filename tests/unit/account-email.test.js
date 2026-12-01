import { describe, expect, it } from 'vitest'
import { profileDetailsInputSchema, registerInputSchema } from '../../data/schemas.js'

const baseRegister = {
  username: 'Anish',
  phone: '9488990495',
  password: 'password123',
  tagline: '',
  securityQuestionId: 'sq1',
  securityAnswer: 'cricket',
}

describe('account email capture', () => {
  it('accepts registration without an email', () => {
    const parsed = registerInputSchema.parse(baseRegister)
    expect(parsed.email).toBeUndefined()
  })

  it('accepts and normalizes an optional registration email', () => {
    const parsed = registerInputSchema.parse({ ...baseRegister, email: '  ANISH@Example.COM ' })
    expect(parsed.email).toBe('anish@example.com')
  })

  it('treats a blank registration email as empty', () => {
    expect(registerInputSchema.parse({ ...baseRegister, email: '' }).email).toBe('')
  })

  it('rejects a malformed registration email', () => {
    expect(registerInputSchema.safeParse({ ...baseRegister, email: 'anish@2004' }).success).toBe(false)
  })

  it('accepts profile email changes and clearing', () => {
    expect(
      profileDetailsInputSchema.parse({ username: 'Anish', tagline: '', email: 'PLAYER@Example.com' }).email,
    ).toBe('player@example.com')
    expect(profileDetailsInputSchema.parse({ username: 'Anish', tagline: '', email: '' }).email).toBe('')
  })

  it('rejects a malformed profile email', () => {
    expect(profileDetailsInputSchema.safeParse({ username: 'Anish', tagline: '', email: 'no-at-sign' }).success).toBe(
      false,
    )
  })
})
