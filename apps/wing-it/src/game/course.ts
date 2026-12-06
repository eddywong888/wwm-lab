import { ask, itemOf, makeQuestions } from './quiz.ts'
import type { Item as Asked, Question } from './quiz.ts'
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

/**
 * 0 a plain gate, 1 a gap that slides up and down, 2 a long tunnel, 3 one of a pair set close together,
 * 4 a low bough with only the riverbank under it, 5 a post with a fruit swinging on a vine above it,
 * 6 a row of answers in a grammar race, which nothing can crash into.
 */
export type GateKind = 0 | 1 | 2 | 3 | 4 | 5 | 6

export interface Gate {
  x: number
  /** Centre of the gap (the middle of its travel, for a sliding gate). */
  gapY: number
  gapH: number
  /** How long the gate is, front to back. For a swinging vine this takes in its swing; its post is GATE_W. */
  w: number
  kind: GateKind
  /** How far a sliding gap travels either side of its centre. */
  amp: number
  phase: number
  /** The second post of a pair. */
  second: boolean
  /** One of the tight ones: its gap is a good deal smaller than its neighbours'. */
  narrow: boolean
}

export const TUNNEL_W = 176
const PAIR_SPACING = 178
/** No gap is ever smaller than this, whatever the theme. */
const MIN_GAP = 134
/** About this share of gates are narrow ones, and this is how much of the usual gap they keep. */
const NARROW_ODDS = 0.34
const NARROW_KEEP = 0.74
const NARROW_MIN = 134
const NARROW_STEP = 0.55
/** A sliding gap goes up and down once in about four seconds. */
const SLIDE_RATE = 1.5
const BOUGH_W = 190
/**
 * A grammar race goes answers, gate, answers, gate. The answers hang this far after a gate, which
 * leaves time to read the question and reach any lane, and the gate this far after the answers,
 * which is room to get to its gap from the highest lane or the lowest.
 */
const QUIZ_LEAD = 470
const QUIZ_AFTER = 400
const QUIZ_W = 26
/** A question answered wrong comes back this many questions later. */
const REPEAT_AFTER = 3
/** The fruit on a swinging vine, and how its swing is shaped. */
export const FRUIT_R = 26
const VINE_TOP = -30
const VINE_RATE = 2.1
/** The furthest the fruit swings to either side, in world units. */
const VINE_REACH = 105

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
  /** The grammar topic of this course, or -1 for an ordinary race of gates. */
  readonly quiz: number
  /** How many questions a grammar race asks. Each is followed by a gate, so `total` is twice this. */
  readonly asked: number
  private readonly questions: Question[]

  /** `seeds` off leaves only feathers: in a solo run a crash ends the flight, so a seed would do nothing. */
  constructor(seed: number, total: number | null, theme = 0, items = false, seeds = true, quiz = -1, own?: Asked[]) {
    this.seed = seed
    this.theme = THEMES[theme] ?? THEMES[0]
    this.items = items
    this.seeds = seeds
    this.rand = seeded(seed)
    this.quiz = total !== null ? quiz : -1
    this.asked = this.quiz >= 0 ? (total as number) : 0
    this.total = this.quiz >= 0 ? (total as number) * 2 : total
    this.questions = this.quiz >= 0 ? makeQuestions(this.quiz, seed, this.asked, own) : []
  }

  /** The question asked at gate `i` of a grammar race (every other one, starting with the first), or null. */
  question(i: number): Question | null {
    return i % 2 === 0 ? (this.questions[i / 2] ?? null) : null
  }

  /**
   * Puts the question at gate `i` back into this device's race a few questions on, its answers in
   * a new order, in place of the one that was to be asked there. Each device does this for its own
   * bird, so from then on its questions differ from the others'. Returns false when the race is too
   * nearly over: the row to change must still be well off the screen.
   */
  askAgain(i: number, rand: () => number = Math.random): boolean {
    const k = i / 2
    const q = this.questions[k]
    const at = Math.min(k + REPEAT_AFTER, this.questions.length - 1)
    if (!q || at < k + 2) return false
    this.questions[at] = ask(itemOf(q), rand)
    return true
  }

  /**
   * What hangs in the stretch after gate `i`, or null past the end. Worked out from the seed and
   * the gate number alone, so it is the same on every device whatever order it is asked for in.
   */
  item(i: number): Item | null {
    const a = this.gate(i)
    const b = this.gate(i + 1)
    if (!a || !b) return null
    const x = (a.x + a.w + b.x) / 2
    // Nothing hangs in the short stretch inside a pair.
    if (!this.items || this.quiz >= 0 || b.x - a.x - a.w < 200) return { x, y: 0, kind: 0 }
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
    const last = this.gate(this.total - 1) as Gate
    return last.x + last.w + FINISH_AFTER
  }

  /** A grammar race: a row of answers, then a gate to get through before the next row. */
  private buildQuiz(i: number): Gate {
    const before = i > 0 ? this.gates[i - 1] : null
    if (i % 2 === 0) {
      const x = before ? before.x + before.w + QUIZ_LEAD : FIRST_GATE_X + 160
      return { x, gapY: 320, gapH: 600, w: QUIZ_W, kind: 6, amp: 0, phase: 0, second: false, narrow: false }
    }
    const total = this.total as number
    const p = total > 1 ? i / (total - 1) : 0
    const t = this.theme
    let gapH = Math.max(MIN_GAP, t.gap[0] + 16 - t.gap[1] * p)
    let kind: GateKind = 0
    let w = GATE_W
    let amp = 0
    const roll = this.rand()
    if (i >= 3) {
      const odds = 0.2 + 0.3 * p
      if (roll < odds * 0.35) {
        kind = 1
        amp = 28 + 12 * p
        gapH += 24
      } else if (roll < odds * 0.65) {
        kind = 2
        w = TUNNEL_W
        gapH += 10
      } else if (roll < odds) {
        kind = 5
        w = GATE_W + VINE_REACH + FRUIT_R
        gapH += 14
      }
    }
    const narrow = this.rand() < NARROW_ODDS && i >= 3 && kind === 0
    if (narrow) gapH = Math.max(NARROW_MIN, gapH * NARROW_KEEP)
    // The bird may come from any lane, so the gap keeps towards the middle heights.
    const lo = Math.max(210, (kind === 5 ? 200 : 64) + gapH / 2 + amp)
    const hi = Math.max(lo, Math.min(450, GROUND_Y - 58 - gapH / 2 - amp))
    const gapY = lo + this.rand() * (hi - lo)
    const phase = this.rand() * Math.PI * 2
    return { x: (before as Gate).x + (before as Gate).w + QUIZ_AFTER, gapY, gapH, w, kind, amp, phase, second: false, narrow }
  }

  private build(i: number): Gate {
    if (this.quiz >= 0) return this.buildQuiz(i)
    // Gaps narrow and gates draw closer as the course goes on, and the last two fifths bite harder.
    const p = this.total !== null ? (this.total > 1 ? i / (this.total - 1) : 0) : Math.min(0.85, i / 45)
    const late = Math.max(0, (p - 0.6) / 0.4)
    const t = this.theme
    let gapH = Math.max(MIN_GAP, t.gap[0] - t.gap[1] * p - 20 * late)
    let spacing = t.spacing[0] - t.spacing[1] * p - 8 * late
    // With less room between gates late on, the climbs and drops ease a little so every bird can still make them.
    let maxStep = t.maxStep * (1 - 0.18 * late)
    const r = this.rand()
    const prev = i > 0 ? this.gates[i - 1] : null

    // After a gentle start, some gates are not plain ones, and more of them towards the end.
    let kind: GateKind = 0
    let w = GATE_W
    let amp = 0
    if (prev && prev.kind === 3 && !prev.second) {
      // The second post of a pair: close behind the first, its gap only a little off.
      kind = 3
      spacing = PAIR_SPACING
      maxStep = 34
      gapH += 8
    } else if (i >= 3) {
      const roll = this.rand()
      const odds = 0.14 + 0.3 * p
      if (roll < odds * 0.4) {
        kind = 1
        amp = 28 + 12 * p
        gapH += 24
      } else if (roll < odds * 0.7) {
        kind = 2
        w = TUNNEL_W
        gapH += 10
      } else if (roll < odds) {
        // A pair needs a gate after it; where there is none this one stays plain.
        if (this.total === null || i < this.total - 1) kind = 3
      } else if (roll < odds * 1.28) {
        if (i >= 5 && prev && prev.kind !== 4) {
          // A low bough: nothing under it but the riverbank, and room before it to get down there.
          kind = 4
          w = BOUGH_W
          gapH += 14
          spacing *= 1.3
        }
      } else if (roll < odds * 1.56) {
        // The gate reaches as far back as its fruit swings, so the next one starts clear of it.
        kind = 5
        w = GATE_W + VINE_REACH + FRUIT_R
        gapH += 14
      }
    }
    // Some gates are simply tighter. Gaps that move, long tunnels and low boughs are hard enough as they are.
    const tight = this.rand() < NARROW_ODDS
    const narrow = tight && i >= 2 && kind !== 1 && kind !== 2 && kind !== 4
    if (narrow) {
      // Less room to be wrong in, so the climb or drop into it is gentler.
      gapH = Math.max(NARROW_MIN, gapH * NARROW_KEEP)
      maxStep *= NARROW_STEP
    }
    // After a low bough there is a long way back up.
    if (prev && prev.kind === 4) spacing *= 1.25
    const second = kind === 3 && prev !== null && prev.kind === 3 && !prev.second
    const lo = (kind === 5 ? 200 : 64) + gapH / 2 + amp
    const hi = GROUND_Y - 58 - gapH / 2 - amp
    const phase = this.rand() * Math.PI * 2
    const more = { gapH, w, kind, amp, phase, second, narrow }
    if (!prev) return { x: FIRST_GATE_X, gapY: 300 + (r - 0.5) * 120, ...more }
    if (kind === 4) return { x: prev.x + prev.w + spacing, gapY: GROUND_Y - gapH / 2, ...more }
    const from = Math.max(lo, Math.min(hi, prev.gapY - maxStep))
    const to = Math.min(hi, Math.max(lo, prev.gapY + maxStep))
    return { x: prev.x + prev.w + spacing, gapY: from + r * (to - from), ...more }
  }
}

/** Where the middle of a gate's gap is at `clock` seconds into the flight. Only a sliding gate moves. */
export function gapAt(g: Gate, clock: number): number {
  return g.amp > 0 ? g.gapY + g.amp * Math.sin(clock * SLIDE_RATE + g.phase) : g.gapY
}

/**
 * A swinging vine (gate kind 5) at `clock` seconds: where it hangs from and where its fruit is.
 * Hanging straight down, the fruit's underside is the top of the gate's gap, so the gap is never
 * smaller than it looks; swung to the side the fruit is higher, and out in front of or behind the post.
 */
export function vineAt(g: Gate, clock: number): { ax: number; ay: number; x: number; y: number } {
  const ax = g.x + GATE_W / 2
  const len = g.gapY - g.gapH / 2 - FRUIT_R - VINE_TOP
  const swing = Math.min(0.6, VINE_REACH / len) * Math.sin(clock * VINE_RATE + g.phase)
  return { ax, ay: VINE_TOP, x: ax + len * Math.sin(swing), y: VINE_TOP + len * Math.cos(swing) }
}
