/*
 * Route loader for the Super-Admin Money page.
 * The board frame paints at once while the server builds the month and
 * the selected day's money. Same frame as the loaded board, no layout jump.
 */
export default function MoneyLoading() {
  return (
    <section className="w-full px-4 py-6 lg:px-8" aria-busy="true" aria-label="Loading money">
      <div className="mx-auto max-w-[1600px]">
        <div className="rounded-[26px] bg-gradient-to-br from-blue/50 via-white/[0.06] to-red/40 p-[1.5px] shadow-[0_18px_60px_rgba(31,58,147,0.28)] ring-1 ring-white/10">
          <div className="animate-pulse rounded-[24px] bg-elevated/95 p-5 md:p-6">
            <div className="h-3 w-40 rounded bg-white/[0.08]" />
            <div className="mt-2.5 h-8 w-64 max-w-full rounded-lg bg-white/[0.09]" />
            <div className="mt-2 h-4 w-80 max-w-full rounded bg-white/[0.06]" />
            <div className="mt-3 h-6 w-44 rounded-full bg-white/[0.06]" />
            <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-16 rounded-2xl bg-white/[0.04]" />
              ))}
            </div>
            <div className="mt-4 grid grid-cols-7 gap-1.5 sm:gap-2.5">
              {Array.from({ length: 28 }, (_, i) => (
                <div key={i} className="min-h-[92px] rounded-2xl bg-white/[0.03] sm:min-h-[120px]" />
              ))}
            </div>
          </div>
        </div>
        <div className="mt-4 rounded-[26px] bg-gradient-to-br from-blue/50 via-white/[0.06] to-red/40 p-[1.5px] shadow-[0_18px_60px_rgba(31,58,147,0.28)] ring-1 ring-white/10">
          <div className="animate-pulse rounded-[24px] bg-elevated/95 p-5 md:p-6">
            <div className="h-3 w-36 rounded bg-white/[0.08]" />
            <div className="mt-2 h-6 w-72 max-w-full rounded-lg bg-white/[0.08]" />
            <div className="mt-4 space-y-2">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-14 rounded-xl bg-white/[0.04]" />
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
