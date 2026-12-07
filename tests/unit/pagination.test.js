import { describe, expect, it } from 'vitest'
import { pageOf, pageRange } from '@/lib/pagination.js'

describe('paging maths', () => {
  it('cuts a list into pages and names the range', () => {
    const items = Array.from({ length: 24 }, (_, i) => i + 1)
    const first = pageOf(items, 1, 8)
    expect(first.pages).toBe(3)
    expect(first.rows).toHaveLength(8)
    expect(first.rows[0]).toBe(1)
    expect(first.from).toBe(1)
    expect(first.to).toBe(8)
    expect(first.total).toBe(24)

    const last = pageOf(items, 3, 8)
    expect(last.rows).toEqual([17, 18, 19, 20, 21, 22, 23, 24])
    expect(last.from).toBe(17)
    expect(last.to).toBe(24)
  })

  it('never hands back a page off the list', () => {
    const items = Array.from({ length: 9 }, (_, i) => i + 1)
    const past = pageOf(items, 99, 8)
    expect(past.page).toBe(2)
    expect(past.rows).toHaveLength(1)
    expect(past.from).toBe(9)
    expect(past.to).toBe(9)

    const before = pageOf(items, 0, 8)
    expect(before.page).toBe(1)
    expect(before.rows[0]).toBe(1)
  })

  it('handles an empty list without a strange range', () => {
    const empty = pageOf([], 1, 8)
    expect(empty.pages).toBe(1)
    expect(empty.rows).toEqual([])
    expect(empty.from).toBe(0)
    expect(empty.to).toBe(0)
    expect(empty.total).toBe(0)
  })

  it('counts the range of a page the server already cut', () => {
    const range = pageRange(2, 5, 12)
    expect(range).toMatchObject({ page: 2, pages: 3, from: 6, to: 10, total: 12 })
  })

  it('survives a broken page or size', () => {
    expect(pageRange(Number.NaN, 8, 20).page).toBe(1)
    expect(pageRange(2, 0, 20).perPage).toBe(1)
    expect(pageRange(2, 8, -5).total).toBe(0)
  })
})
