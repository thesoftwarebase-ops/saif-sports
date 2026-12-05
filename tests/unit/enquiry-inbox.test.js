import { describe, expect, it } from 'vitest'
import { enquirySchema, enquiryStatusInputSchema } from '@/data/schemas'

const row = {
  id: 'enq-test-1',
  name: 'Test Enquirer',
  email: 'test@example.com',
  phone: '9876543210',
  question: 'Do you have a slot tomorrow?',
  createdAt: '2026-12-05T10:00:00.000Z',
}

describe('enquiry inbox schema', () => {
  it('reads older rows as unread', () => {
    const parsed = enquirySchema.parse(row)
    expect(parsed.status).toBe('new')
  })

  it('keeps a stored status', () => {
    expect(enquirySchema.parse({ ...row, status: 'read' }).status).toBe('read')
    expect(enquirySchema.parse({ ...row, status: 'archived' }).status).toBe('archived')
  })

  it('accepts only the three inbox actions', () => {
    expect(enquiryStatusInputSchema.safeParse({ id: row.id, status: 'new' }).success).toBe(true)
    expect(enquiryStatusInputSchema.safeParse({ id: row.id, status: 'read' }).success).toBe(true)
    expect(enquiryStatusInputSchema.safeParse({ id: row.id, status: 'archived' }).success).toBe(true)
    expect(enquiryStatusInputSchema.safeParse({ id: row.id, status: 'deleted' }).success).toBe(false)
    expect(enquiryStatusInputSchema.safeParse({ status: 'read' }).success).toBe(false)
  })
})
