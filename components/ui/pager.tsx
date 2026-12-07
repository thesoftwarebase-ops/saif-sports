'use client'

/*
 * The staff pager - one control for every long list in the staff
 * console: the bookings console (orders of a day) and the Admin's weekly
 * calendar (the orders of a day and the all-pending list).
 *
 * It shows where the staff are ("Showing 9-16 of 24") and never hides a
 * page they cannot reach: the page numbers keep the first, the last and
 * the neighbours of the current page.
 *
 * Every word arrives via props - nothing hardcoded.
 */

export function Pager({
  page,
  pages,
  from,
  to,
  total,
  onPage,
  ariaLabel,
  prevLabel,
  nextLabel,
  showingLabel,
  ofLabel,
}: {
  page: number
  pages: number
  /** The first row on this page (1-based). */
  from: number
  /** The last row on this page (1-based). */
  to: number
  /** Every row the filter matched. */
  total: number
  onPage: (page: number) => void
  ariaLabel: string
  prevLabel: string
  nextLabel: string
  showingLabel: string
  ofLabel: string
}) {
  if (pages <= 1) return null
  const numbers = [...new Set([1, pages, page - 1, page, page + 1])]
    .filter((n) => n >= 1 && n <= pages)
    .sort((a, b) => a - b)

  return (
    <nav className="mt-4 flex flex-wrap items-center justify-between gap-3" aria-label={ariaLabel}>
      <p className="text-[12px] font-bold text-white/45 tabular-nums">
        {showingLabel} {from}–{to} {ofLabel} {total}
      </p>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onPage(page - 1)}
          aria-label={prevLabel}
          disabled={page <= 1}
          className={`flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full ring-1 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-[0.97] disabled:opacity-40 ${
            page <= 1 ? 'text-white/25 ring-white/[0.08]' : 'text-white/65 ring-white/10 hover:bg-white/[0.05] hover:text-white'
          }`}
        >
          <span aria-hidden className="text-lg font-black leading-none">
            ‹
          </span>
        </button>
        {numbers.map((n, i, arr) => {
          const showGap = i > 0 && n - arr[i - 1]! > 1
          return (
            <span key={n} className="flex items-center gap-1.5">
              {showGap && (
                <span aria-hidden className="px-0.5 text-[12px] font-black text-white/30">
                  …
                </span>
              )}
              <button
                type="button"
                onClick={() => onPage(n)}
                aria-label={`${n}`}
                aria-current={n === page ? 'page' : undefined}
                className={`flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-[12px] font-extrabold tabular-nums transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-[0.97] ${
                  n === page
                    ? 'bg-red text-white'
                    : 'text-white/55 ring-1 ring-white/[0.08] hover:bg-white/[0.04] hover:text-white'
                }`}
              >
                {n}
              </button>
            </span>
          )
        })}
        <button
          type="button"
          onClick={() => onPage(page + 1)}
          aria-label={nextLabel}
          disabled={page >= pages}
          className={`flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full ring-1 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-[0.97] disabled:opacity-40 ${
            page >= pages ? 'text-white/25 ring-white/[0.08]' : 'text-white/65 ring-white/10 hover:bg-white/[0.06] hover:text-white'
          }`}
        >
          <span aria-hidden className="text-lg font-black leading-none">
            ›
          </span>
        </button>
      </div>
    </nav>
  )
}
