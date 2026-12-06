import type { Course } from './course.ts'
import { FRUIT_R, gapAt, GATE_W, GROUND_Y, ITEM_R, START_X, vineAt } from './course.ts'
import type { Gate } from './course.ts'
import { laneAt } from './quiz.ts'

/** The simulation always advances in steps of this size, whatever the screen's refresh rate. */
export const STEP = 1 / 60
export const SPEED = 186
export const GRAVITY = 1500
export const FLAP_V = -430
export const BIRD_R = 14
/** Seconds a crash costs in a race. */
export const PENALTY = 2
/** Seconds after a respawn during which nothing can knock the bird down. */
export const SHIELD = 1.5
const RESPAWN_BACK = 170
/** Seconds a wrong answer costs in a grammar race: the bird tumbles as if it had hit something. */
export const WRONG_PENALTY = 1.5

/**
 * How one kind of bird flies. Every bird moves forward at the same speed, so none is simply the
 * fastest: they differ in how they handle and in what a crash costs.
 */
export interface FlightType {
  /** One word for the picker. */
  style: string
  blurb: string
  gravity: number
  /** Upward speed a flap gives. */
  flap: number
  /** Body radius. */
  r: number
  /** Seconds a crash costs in a race. */
  penalty: number
  /** The one thing only this bird can do. */
  special: Special
  specialText: string
}

export type Special = 'feather' | 'dive' | 'reach' | 'burst' | 'skim' | 'streak' | 'shield' | 'close' | 'none'

/** Oriole: this many clean gates in a row set off a burst of speed. */
export const BURST_GATES = 5
const BURST_SECONDS = 2
const BURST_SPEED = 1.12
/** The most any bird can gain on flat-out flying, for the host's check of what is possible. */
export const TOP_SPEED = SPEED * BURST_SPEED
/** Broadbill: this many clean gates in a row earn a feather. */
export const STREAK_GATES = 8
const LONG_SHIELD = 2.4
const CLOSE_BACK = 90
const DIVE_PULL = 1.7
/**
 * How much faster a bird flies with the catch-up wind behind it. Its flap and its fall quicken to
 * match, so the path it can fly through the gates keeps the same shape and no gate becomes impossible.
 */
export const WIND_SPEED = 1.1

/** In the same order as the birds are drawn (render/birds.ts). */
export const FLIGHT_TYPES: FlightType[] = [
  { style: 'Heavy', blurb: 'Drops fast and flaps hard. A big body, but it shakes off a crash quickly.', gravity: 1850, flap: 480, r: 15.5, penalty: 1.2, special: 'feather', specialText: 'Starts every race holding a feather.' },
  { style: 'Nimble', blurb: 'Ordinary handling in a small body. A crash costs a little more.', gravity: 1500, flap: 430, r: 12, penalty: 2.3, special: 'dive', specialText: 'Hold your finger down to dive.' },
  { style: 'Glider', blurb: 'Light on the air, with gentle flaps. The easiest to keep level.', gravity: 1250, flap: 385, r: 14, penalty: 2.1, special: 'reach', specialText: 'Snatches feathers and seeds from further away.' },
  { style: 'Punchy', blurb: 'A little heavy, with a strong flap. Quick to change height.', gravity: 1650, flap: 460, r: 13, penalty: 1.7, special: 'burst', specialText: `${BURST_GATES} clean gates in a row give a burst of speed.` },
  { style: 'Hummer', blurb: 'Quick to drop, with tiny flaps: tap fast. Hard to fly well, and a crash costs the most.', gravity: 2200, flap: 400, r: 12.5, penalty: 3.1, special: 'skim', specialText: 'Bounces off the riverbank instead of crashing.' },
  { style: 'Steady', blurb: 'Middle of the road in every way. A good first bird.', gravity: GRAVITY, flap: -FLAP_V, r: BIRD_R, penalty: PENALTY, special: 'streak', specialText: `${STREAK_GATES} clean gates in a row earn a feather.` },
  { style: 'Floaty', blurb: 'Sinks slowly on wide wings. The biggest body, so mind the edges of the gates.', gravity: 1150, flap: 360, r: 17, penalty: 1.9, special: 'shield', specialText: 'Stays safe for longer after a crash.' },
  { style: 'Twitchy', blurb: 'Light, small and jumpy: each flap goes a long way.', gravity: 1350, flap: 425, r: 11, penalty: 2.2, special: 'close', specialText: 'Comes back closer to the gate after a crash.' },
]
export const STEADY = 5
/** How every bird flies when the host has set the room to Same for all. */
export const PLAIN = FLIGHT_TYPES.length
const PLAIN_TYPE: FlightType = { ...FLIGHT_TYPES[STEADY], special: 'none', specialText: '' }

export function flightType(kind: number): FlightType {
  return FLIGHT_TYPES[kind] ?? PLAIN_TYPE
}

/** How high one flap lifts a bird, in world units. */
export function lift(t: FlightType): number {
  return (t.flap * t.flap) / (2 * t.gravity)
}

export type BirdState = 'ready' | 'fly' | 'crash' | 'done' | 'dead'

export interface Bird {
  /** Which bird this is; it decides how it flies. */
  kind: number
  x: number
  y: number
  vy: number
  /** Gates passed so far. */
  gates: number
  state: BirdState
  /** Seconds left of the crash penalty, and how long it was to begin with. */
  timer: number
  penalty: number
  shield: number
  crashes: number
  crashX: number
  /** Holding a feather: the next crash does not count. */
  feather: boolean
  /** Holding a seed: the next crash costs half. */
  seed: boolean
  /** Gates cleared since the last crash. */
  clean: number
  /** Seconds left of a burst of speed. */
  boost: number
  /** The next stretch whose feather or seed this bird has not yet passed. */
  nextItem: number
  /** Seconds since take-off, set by whoever steps the bird. Sliding gates move by it. */
  clock: number
  /** The stretch whose feather or seed it took last, or -1. */
  took: number
  /** The catch-up wind is behind it. Set by whoever steps the bird, on the host's word. */
  wind: boolean
  /** Whether the wind was behind it on the step before. */
  blown: boolean
  /** Right answers so far in a grammar race. */
  score: number
}

export type FlightEvent = 'flap' | 'gate' | 'crash' | 'respawn' | 'finish' | 'feather' | 'seed' | 'saved' | 'burst' | 'right' | 'wrong'

/** Birds line up one above the other at the start, by their place in the room, so they do not hide each other. */
export function startY(place: number): number {
  return 220 + (Math.max(0, place) % 6) * 36
}

export function newBird(place = 3, kind = PLAIN): Bird {
  const feather = flightType(kind).special === 'feather'
  return { clock: 0, took: -1, wind: false, blown: false, score: 0, penalty: 0, feather, seed: false, clean: 0, boost: 0, nextItem: 0, kind, x: START_X, y: startY(place), vy: 0, gates: 0, state: 'ready', timer: 0, shield: 0, crashes: 0, crashX: 0 }
}

/** Whether the bird touches a swinging vine or the fruit on the end of it. */
function hitsVine(b: Bird, g: Gate, r: number): boolean {
  const v = vineAt(g, b.clock)
  const fx = b.x - v.x
  const fy = b.y - v.y
  if (fx * fx + fy * fy < (r + FRUIT_R) * (r + FRUIT_R)) return true
  // The vine itself: the nearest point on the line from where it hangs to the fruit.
  const lx = v.x - v.ax
  const ly = v.y - v.ay
  const k = Math.max(0, Math.min(1, ((b.x - v.ax) * lx + (b.y - v.ay) * ly) / (lx * lx + ly * ly)))
  const dx = b.x - (v.ax + lx * k)
  const dy = b.y - (v.ay + ly * k)
  return dx * dx + dy * dy < (r + 3) * (r + 3)
}

function hitsGate(b: Bird, course: Course, BIRD_R: number): boolean {
  const g = course.gate(b.gates)
  if (!g || g.kind === 6) return false
  if (g.kind === 5 && hitsVine(b, g, BIRD_R)) return true
  const nearX = Math.max(g.x, Math.min(b.x, g.x + (g.kind === 5 ? GATE_W : g.w)))
  const dx = b.x - nearX
  if (dx * dx >= BIRD_R * BIRD_R) return false
  const mid = gapAt(g, b.clock)
  // A vine's post has nothing fixed above it, and a low bough has only the riverbank below.
  const top = g.kind === 5 ? -1e6 : mid - g.gapH / 2
  const bottom = g.kind === 4 ? 1e6 : mid + g.gapH / 2
  // Inside the gate's width the walls are flat; just outside it, the corners are what the bird meets.
  if (dx === 0) return b.y - BIRD_R < top || b.y + BIRD_R > bottom
  if (b.y <= top || b.y >= bottom) return true
  const dy = Math.min(b.y - top, bottom - b.y)
  return dx * dx + dy * dy < BIRD_R * BIRD_R
}

/** Seconds of safety a bird needs to get clear of the gate in front of it, so a shield never runs out inside a tunnel. */
function clearTime(b: Bird, course: Course): number {
  const g = course.gate(b.gates)
  return g ? (g.x + g.w + flightType(b.kind).r + 24 - b.x) / SPEED : 0
}

function respawn(b: Bird, course: Course): void {
  const g = course.gate(b.gates)
  const type = flightType(b.kind)
  const back = type.special === 'close' ? CLOSE_BACK : RESPAWN_BACK
  b.x = Math.max(START_X, g ? Math.min(b.crashX, g.x - back) : b.crashX)
  b.y = g ? Math.max(120, Math.min(g.gapY, GROUND_Y - 120)) : 300
  b.vy = -type.flap * 0.7
  // After a wrong answer the next gate is still a long way off: the shield does not stretch to cover it.
  const far = course.quiz >= 0 && !!g && g.x - b.x > back + 60
  b.shield = Math.max(type.special === 'shield' ? LONG_SHIELD : SHIELD, far ? 0 : clearTime(b, course))
  b.state = 'fly'
}

/**
 * Advances one bird by one step. In a race a crash costs a short wait and the bird comes back just
 * before the gate it missed; in a solo run (`solo`) a crash ends the run. `hold` is a finger kept
 * down, which only the diving bird makes use of.
 */
export function step(b: Bird, course: Course, flap: boolean, solo: boolean, out: FlightEvent[], hold = false): void {
  if (b.state === 'ready') return
  if (b.state === 'done') {
    // Glide on past the garland.
    b.x += SPEED * STEP
    b.vy = (300 - b.y) * 2
    b.y += b.vy * STEP
    return
  }
  const type = flightType(b.kind)
  const BIRD_R = type.r
  if (b.state === 'crash' || b.state === 'dead') {
    b.vy += GRAVITY * STEP
    b.y = Math.min(b.y + b.vy * STEP, GROUND_Y - BIRD_R)
    if (b.state === 'crash') {
      b.timer -= STEP
      if (b.timer <= 0) {
        respawn(b, course)
        out.push('respawn')
      }
    }
    return
  }

  const w = b.wind ? WIND_SPEED : 1
  if (b.wind !== b.blown) {
    // The wind has just come or gone: the speed it already has changes with it, so the arc it is on keeps its shape.
    b.vy *= b.wind ? WIND_SPEED : 1 / WIND_SPEED
    b.blown = b.wind
  }
  if (flap) {
    b.vy = -type.flap * w
    out.push('flap')
  }
  b.vy += type.gravity * w * w * STEP * (hold && !flap && type.special === 'dive' ? DIVE_PULL : 1)
  b.y += b.vy * STEP
  b.x += SPEED * STEP * (b.boost > 0 ? BURST_SPEED : 1) * w
  if (b.boost > 0) b.boost = Math.max(0, b.boost - STEP)
  if (b.shield > 0) b.shield = Math.max(0, b.shield - STEP)
  if (b.y < BIRD_R) {
    b.y = BIRD_R
    b.vy = 0
  }

  const grounded = b.y + BIRD_R >= GROUND_Y
  const hit = b.shield <= 0 && ((grounded && type.special !== 'skim') || hitsGate(b, course, BIRD_R))
  if (hit && b.feather) {
    // The feather takes the knock: the bird flies on, safe for a moment.
    b.feather = false
    b.clean = 0
    b.shield = Math.max(1, clearTime(b, course))
    out.push('saved')
  }
  if (b.shield > 0 || (grounded && type.special === 'skim' && !hit)) {
    if (grounded) {
      b.y = GROUND_Y - BIRD_R
      b.vy = -type.flap * 0.6
    }
  } else if (hit) {
    b.crashes += 1
    b.crashX = b.x
    b.vy = -260
    b.clean = 0
    b.boost = 0
    b.timer = b.penalty = type.penalty * (b.seed ? 0.5 : 1)
    b.seed = false
    b.state = solo ? 'dead' : 'crash'
    out.push('crash')
    return
  }

  let g = course.gate(b.gates)
  while (g && b.x - BIRD_R > g.x + g.w) {
    if (g.kind === 6) {
      // The lane the bird is in as it passes is its answer.
      const q = course.question(b.gates)
      const right = !!q && laneAt(b.y, q.options.length) === q.answer
      b.gates += 1
      if (!right) {
        // A wrong answer knocks it out of the air for a moment. The question is behind it all the same.
        b.clean = 0
        b.boost = 0
        b.crashX = b.x
        b.vy = -260
        b.timer = b.penalty = WRONG_PENALTY
        b.state = 'crash'
        out.push('wrong')
        return
      }
      b.score += 1
      b.clean += 1
      out.push('right')
      g = course.gate(b.gates)
      continue
    }
    b.gates += 1
    b.clean += 1
    out.push('gate')
    if (type.special === 'burst' && !solo && b.clean % BURST_GATES === 0) {
      b.boost = BURST_SECONDS
      out.push('burst')
    } else if (type.special === 'streak' && b.clean % STREAK_GATES === 0 && !b.feather) {
      b.feather = true
      out.push('feather')
    }
    g = course.gate(b.gates)
  }

  // Feathers and seeds hanging between the gates. Each bird has its own to take, once.
  const reach = BIRD_R + ITEM_R * (type.special === 'reach' ? 2.6 : 1)
  for (let it = course.item(b.nextItem); it; it = course.item(b.nextItem)) {
    const dx = b.x - it.x
    const dy = b.y - it.y
    if (it.kind !== 0 && dx * dx + dy * dy < reach * reach) {
      if (it.kind === 1) b.feather = true
      else b.seed = true
      b.took = b.nextItem
      out.push(it.kind === 1 ? 'feather' : 'seed')
    } else if (dx < reach) break
    b.nextItem += 1
  }
  const finish = course.finishX
  if (finish !== null && course.total !== null && b.gates >= course.total && b.x >= finish) {
    b.state = 'done'
    out.push('finish')
  }
}

/** The fastest a course can possibly be flown, in milliseconds. */
export function minFinishMs(course: Course, top = SPEED): number {
  const finish = course.finishX
  return finish === null ? 0 : ((finish - START_X) / top) * 1000
}
