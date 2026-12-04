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
/** The biggest step up or down between one gap and the next, so every course can be flown. */
const MAX_STEP = 170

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
  private readonly rand: () => number
  private readonly gates: Gate[] = []

  constructor(seed: number, total: number | null) {
    this.seed = seed
    this.total = total
    this.rand = seeded(seed)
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
    const gapH = 198 - 46 * p
    const spacing = 312 - 52 * p
    const lo = 64 + gapH / 2
    const hi = GROUND_Y - 58 - gapH / 2
    const r = this.rand()
    if (i === 0) {
      return { x: FIRST_GATE_X, gapY: 300 + (r - 0.5) * 120, gapH }
    }
    const prev = this.gates[i - 1]
    const from = Math.max(lo, prev.gapY - MAX_STEP)
    const to = Math.min(hi, prev.gapY + MAX_STEP)
    return { x: prev.x + GATE_W + spacing, gapY: from + r * (to - from), gapH }
  }
}
