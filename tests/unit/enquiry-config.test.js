import { describe, expect, it } from 'vitest'
import { enquiryPageSchema } from '@/data/schemas'
import { enquiryPage } from '@/data/mock/pages/enquiry.js'

describe('enquiry page config', () => {
  it('accepts the live mock content', () => {
    expect(enquiryPageSchema.safeParse(enquiryPage).success).toBe(true)
  })

  it('rejects a form missing its submit copy', () => {
    const input = structuredClone(enquiryPage)
    input.form.submitLabel = ''
    expect(enquiryPageSchema.safeParse(input).success).toBe(false)
  })

  it('rejects overlong validation copy', () => {
    const input = structuredClone(enquiryPage)
    input.form.invalidEmailLabel = 'x'.repeat(101)
    expect(enquiryPageSchema.safeParse(input).success).toBe(false)
  })
})
