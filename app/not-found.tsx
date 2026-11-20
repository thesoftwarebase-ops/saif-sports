import Link from 'next/link'
import { ArrowRight, Compass } from 'lucide-react'
import { getUi } from '@/data/site'

export default async function NotFound() {
  const ui = await getUi()
  const nf = ui.stubs.notFound
  return (
    <section className="relative overflow-hidden">
      {/* Ambient stage */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(55% 45% at 50% 30%, rgba(31,58,147,0.5), transparent 70%), radial-gradient(30% 30% at 80% 80%, rgba(220,38,38,0.12), transparent 70%)',
        }}
      />
      <span
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-10 -translate-x-1/2 select-none whitespace-nowrap text-[22vw] font-extrabold leading-none text-white/[0.03] md:text-[11rem]"
      >
        LOST
      </span>

      <div className="relative mx-auto flex min-h-[85svh] max-w-5xl flex-col items-center justify-center px-4 py-16 text-center">
        <p className="flex items-center gap-3 text-xs font-bold uppercase tracking-[0.24em] text-red-300">
          <span aria-hidden className="inline-block h-[2px] w-10 bg-gradient-to-r from-red to-red/10" />
          <span aria-hidden className="inline-block h-1.5 w-1.5 rounded-full bg-red" />
          {nf.eyebrow}
        </p>

        <p
          aria-hidden
          className="mt-4 select-none text-7xl font-extrabold leading-none tracking-tighter text-white md:text-8xl"
        >
          404<span className="text-red">.</span>
        </p>

        <h1 className="mt-2 text-3xl font-extrabold tracking-tight md:text-4xl">{nf.heading}</h1>
        <p className="mt-3 max-w-md text-sm leading-relaxed text-white/60 md:text-base">{nf.body}</p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/"
            className="rounded-full bg-blue px-10 py-4 text-sm font-bold text-white shadow-[0_8px_40px_rgba(31,58,147,0.55)] transition-transform hover:scale-[1.03] active:scale-[0.98]"
          >
            {nf.ctaLabel}
          </Link>
          <Link
            href="/dashboard"
            className="rounded-full border border-white/25 bg-white/5 px-10 py-4 text-sm font-bold text-white backdrop-blur transition-colors hover:bg-white/10"
          >
            {ui.dashboard.heading}
          </Link>
        </div>

        <div className="mt-12 w-full max-w-2xl">
          <p className="flex items-center justify-center gap-2 text-[11px] font-bold uppercase tracking-[0.24em] text-white/35">
            <Compass className="h-3.5 w-3.5" aria-hidden />
            {ui.app.tagline}
          </p>
          <nav aria-label={nf.navLabel} className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {ui.navigation.links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="group flex items-center justify-between rounded-2xl bg-white/[0.04] px-4 py-3 text-sm font-semibold text-white/80 ring-1 ring-white/10 transition-all hover:bg-white/[0.08] hover:text-white hover:ring-white/25"
              >
                {link.label}
                <ArrowRight
                  aria-hidden
                  className="h-4 w-4 text-white/30 transition-all group-hover:translate-x-0.5 group-hover:text-red"
                />
              </Link>
            ))}
          </nav>
        </div>
      </div>
    </section>
  )
}
