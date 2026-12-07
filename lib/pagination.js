/*
 * Paging maths (pure).
 *
 * One place decides what a page is: how many pages a list has, which
 * page a request means (clamped, never off the list) and the range to
 * show ("Showing 9-16 of 24"). The staff console and the Admin's weekly
 * calendar both page with it, so the numbers can never disagree.
 */

/**
 * @param {number} page  the page asked for (1-based)
 * @param {number} size  rows per page
 * @param {number} total rows in the whole list
 */
export function pageRange(page, size, total) {
  const rows = Number.isFinite(total) && total > 0 ? Math.floor(total) : 0
  const perPage = Math.max(1, Math.floor(size) || 1)
  const pages = Math.max(1, Math.ceil(rows / perPage))
  const wanted = Number.isFinite(page) ? Math.floor(page) : 1
  const current = Math.min(Math.max(1, wanted), pages)
  return {
    page: current,
    pages,
    perPage,
    from: rows === 0 ? 0 : (current - 1) * perPage + 1,
    to: Math.min(current * perPage, rows),
    total: rows,
  }
}

/**
 * One page of a list: the rows on it plus the range to show.
 * @template T
 * @param {T[]} items
 * @param {number} page
 * @param {number} size
 */
export function pageOf(items, page, size) {
  const list = Array.isArray(items) ? items : []
  const range = pageRange(page, size, list.length)
  return { ...range, rows: list.slice((range.page - 1) * range.perPage, range.page * range.perPage) }
}
