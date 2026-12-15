/*
 * Shared slot colour language for all three dashboards:
 * player booking screen, admin week-board and super-admin slots grid.
 *
 * One tone table, one meaning per state. Every tile also carries a word
 * label and a left edge bar, so colour is never the only signal.
 *
 *  free     — no colour (neutral surface)
 *  peak     — purple
 *  special  — pink
 *  booked   — green
 *  held     — blue
 *  closed   — slate
 *  passed   — muted neutral
 *  picked   — brand red (manual counter selection)
 *
 * Class names use Tailwind palette tokens whose light-theme values are
 * tuned in app/globals.css, so both themes stay readable.
 */

export type SlotToneKey =
  | 'free'
  | 'peak'
  | 'special'
  | 'booked'
  | 'held'
  | 'closed'
  | 'passed'
  | 'picked'

export interface SlotTone {
  /** Tile background + border ring. */
  tile: string
  /** Left edge bar / swatch bar. */
  bar: string
  /** Label ink under the price. */
  ink: string
}

export const SLOT_TONES: Record<SlotToneKey, SlotTone> = {
  free: {
    tile: 'slot-tile-free bg-white/[0.03] ring-white/10',
    bar: 'slot-bar-free bg-white/20',
    ink: 'slot-ink-free text-white/55',
  },
  peak: {
    tile: 'slot-tile-peak bg-violet-500/[0.14] ring-violet-400/45',
    bar: 'slot-bar-peak bg-violet-400',
    ink: 'slot-ink-peak text-violet-200',
  },
  special: {
    tile: 'slot-tile-special bg-fuchsia-500/[0.12] ring-fuchsia-400/40',
    bar: 'slot-bar-special bg-fuchsia-400',
    ink: 'slot-ink-special text-fuchsia-200',
  },
  booked: {
    tile: 'slot-tile-booked bg-emerald-500/[0.12] ring-emerald-400/40',
    bar: 'slot-bar-booked bg-emerald-400',
    ink: 'slot-ink-booked text-emerald-200',
  },
  held: {
    tile: 'slot-tile-held bg-sky-500/[0.10] ring-sky-400/35',
    bar: 'slot-bar-held bg-sky-400',
    ink: 'slot-ink-held text-sky-200',
  },
  closed: {
    tile: 'slot-tile-closed bg-slate-500/[0.14] ring-slate-400/25',
    bar: 'slot-bar-closed bg-slate-400',
    ink: 'slot-ink-closed text-slate-300',
  },
  passed: {
    tile: 'slot-tile-passed bg-white/[0.02] ring-white/[0.07]',
    bar: 'slot-bar-passed bg-white/10',
    ink: 'slot-ink-passed text-white/35',
  },
  picked: {
    tile: 'slot-tile-picked bg-red/[0.14] ring-red/55',
    bar: 'slot-bar-picked bg-red',
    ink: 'slot-ink-picked text-red-200',
  },
}
