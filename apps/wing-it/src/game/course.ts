import { seeded } from './rng.ts'

/** The world is 720 units tall on every screen; the width shown depends on the screen's shape. */
export const WORLD_H = 720
/** Top of the riverbank. Touching it is a crash. */
export const GROUND_Y = 648
export const GATE_W = 74
export const START_X = 0
const FIRST_GATE_X = 640
/** How far past the last gate the finish garland hangs. */
const FINISH_AFTER = 170

/**
 * The shape of a course. Each suits some birds better than others: small birds like a tight
 * squeeze, strong flappers like big climbs, and light birds like a long glide.
 */
export interface Theme {
  name: string
  blurb: string
  /** Gap height at the first gate and how much it shrinks by the last. */
  gap: [number, number]
  /** Distance between gates at the first gate and how much it shrinks by the last. */
  spacing: [number, number]
  /** The biggest step up or down between one gap and the next, so every course can be flown. */
  maxStep: number
}

export const THEMES: Theme[] = [
  { name: 'Classic', blurb: 'A bit of everything.', gap: [198, 46], spacing: [312, 52], maxStep: 170 },
  { name: 'Tight squeeze', blurb: 'Narrow gaps, gentle climbs. Good for small birds.', gap: [172, 34], spacing: [300, 40], maxStep: 105 },
  { name: 'Roller coaster', blurb: 'Wide gaps, big climbs and drops. Good for strong flappers.', gap: [218, 40], spacing: [340, 40], maxStep: 250 },
  { name: 'Long glide', blurb: 'Gates far apart. Good for light birds.', gap: [186, 40], spacing: [440, 60], maxStep: 130 },
]
/** The host's choice that picks a different theme for every race. */
export const SURPRISE = THEMES.length

/** 1 a feather: the next crash does not count. 2 a seed: the next crash costs half. */
export type ItemKind = 0 | 1 | 2
export interface Item {
  x: number
  y: number
  /** 0 when this stretch has nothing in it. */
  kind: ItemKind
}
export const ITEM_R = 16

export interface Gate {
  x: number
  /** Centre of the gap. */
  gapY: number
  gapH: number
}

/**
 * The gates of one course. Built from a seed, in order, so every device in a room gets the same
 * course. `total` is the number of gates in a race, or null for an endless solo run.
 */
export class Course {
  readonly seed: number
  readonly total: number | null
  readonly theme: Theme
  /** Whether feathers and seeds hang between the gates. */
  readonly items: boolean
  private readonly seeds: boolean
  private readonly rand: () => number
  private readonly gates: Gate[] = []

  /** `seeds` off leaves only feathers: in a solo run a crash ends the flight, so a seed would do nothing. */
  constructor(seed: number, total: number | null, theme = 0, items = false, seeds = true) {
    this.seed = seed
    this.total = total
    this.theme = THEMES[theme] ?? THEMES[0]
    this.items = items
    this.seeds = seeds
    this.rand = seeded(seed)
  }

  /**
   * What hangs in the stretch after gate `i`, or null past the end. Worked out from the seed and
   * the gate number alone, so it is the same on every device whatever order it is asked for in.
   */
  item(i: number): Item | null {
    const a = this.gate(i)
    const b = this.gate(i + 1)
    if (!a || !b) return null
    const x = (a.x + GATE_W + b.x) / 2
    if (!this.items) return { x, y: 0, kind: 0 }
    const r = seeded((this.seed ^ Math.imul(i + 1, 0x9e3779b1)) >>> 0)
    const roll = r()
    const kind: ItemKind = roll < 0.13 ? 1 : roll < 0.32 && this.seeds ? 2 : 0
    const y = (a.gapY + b.gapY) / 2 + (r() - 0.5) * 90
    return { x, y: Math.max(90, Math.min(y, GROUND_Y - 90)), kind }
  }

  /** Gate number `i`, or null past the end of a race. */
  gate(i: number): Gate | null {
    if (i < 0 || (this.total !== null && i >= this.total)) return null
    while (this.gates.length <= i) this.gates.push(this.build(this.gates.length))
    return this.gates[i]
  }

  get finishX(): number | null {
    if (this.total === null) return null
    return (this.gate(this.total - 1) as Gate).x + GATE_W + FINISH_AFTER
  }

  private build(i: number): Gate {
    // Gaps narrow and gates draw closer as the course goes on.
    const p = this.total !== null ? (this.total > 1 ? i / (this.total - 1) : 0) : Math.min(1, i / 60)
    const t = this.theme
    const gapH = t.gap[0] - t.gap[1] * p
    const spacing = t.spacing[0] - t.spacing[1] * p
    const lo = 64 + gapH / 2
    const hi = GROUND_Y - 58 - gapH / 2
    const r = this.rand()
    if (i === 0) {
      return { x: FIRST_GATE_X, gapY: 300 + (r - 0.5) * 120, gapH }
    }
    const prev = this.gates[i - 1]
    const from = Math.max(lo, prev.gapY - t.maxStep)
    const to = Math.min(hi, prev.gapY + t.maxStep)
    return { x: prev.x + GATE_W + spacing, gapY: from + r * (to - from), gapH }
  }
}
