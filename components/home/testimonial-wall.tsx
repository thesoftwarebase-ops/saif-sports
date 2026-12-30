'use client'

interface WallItem {
  id: string
  quote: string
  name: string
  handle: string
}

function Quote({ text, mention }: { text: string; mention: string }) {
  return (
    <>
      {text.split('\n\n').map((para, j) => (
        <p key={j} className={j > 0 ? 'mt-3' : ''}>
          {para.split(mention).map((part, k, arr) =>
            k < arr.length - 1 ? (
              <span key={k}>
                {part}
                <span className="font-semibold text-wall-mention">{mention}</span>
              </span>
            ) : (
              <span key={k}>{part}</span>
            ),
          )}
        </p>
      ))}
    </>
  )
}

function Card({ t, mention }: { t: WallItem; mention: string }) {
  return (
    <figure className="rounded-2xl bg-wall-card p-6 shadow-[0_10px_30px_rgba(31,58,147,0.10)] ring-1 ring-blue-400/15">
      <div className="flex items-baseline gap-2">
        <span className="text-sm font-bold text-white">{t.name}</span>
        <span className="truncate text-xs text-white/40">{t.handle}</span>
      </div>
      <blockquote className="mt-3 text-[15px] leading-relaxed text-wall-quote">
        <Quote text={t.quote} mention={mention} />
      </blockquote>
    </figure>
  )
}

function Track({
  items,
  mention,
  duration,
  reverse = false,
}: {
  items: WallItem[]
  mention: string
  duration: number
  reverse?: boolean
}) {
  const loop = [...items, ...items]
  return (
    <div className="relative h-[480px] overflow-hidden md:h-[560px]">
      <div
        className="wall-track flex flex-col gap-4"
        style={{
          animationDuration: `${duration}s`,
          animationDirection: reverse ? 'reverse' : 'normal',
        }}
      >
        {loop.map((t, i) => (
          <Card key={`${t.id}-${i}`} t={t} mention={mention} />
        ))}
      </div>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 z-10 h-16 bg-gradient-to-b from-canvas to-transparent"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-16 bg-gradient-to-t from-canvas to-transparent"
      />
    </div>
  )
}

/**
 * Living testimonial wall: vertical auto-scrolling columns.
 * Desktop: 3 columns, middle runs counter-flow at its own tempo.
 * Mobile: a single marquee column — same motion, readable width.
 */
export function TestimonialWall({ items, mention }: { items: WallItem[]; mention: string }) {
  const thirds = [
    items.filter((_, i) => i % 3 === 0),
    items.filter((_, i) => i % 3 === 1),
    items.filter((_, i) => i % 3 === 2),
  ]
  return (
    <div className="mt-10">
      <div className="md:hidden">
        <Track items={items} mention={mention} duration={70} />
      </div>
      <div className="hidden gap-4 md:grid md:grid-cols-3">
        <Track items={thirds[0] ?? []} mention={mention} duration={46} />
        <Track items={thirds[1] ?? []} mention={mention} duration={60} reverse />
        <Track items={thirds[2] ?? []} mention={mention} duration={52} />
      </div>
    </div>
  )
}
