import type { Course } from './course.ts'
import { GATE_W, GROUND_Y, START_X } from './course.ts'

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

export type BirdState = 'ready' | 'fly' | 'crash' | 'done' | 'dead'

export interface Bird {
  x: number
  y: number
  vy: number
  /** Gates passed so far. */
  gates: number
  state: BirdState
  /** Seconds left of the crash penalty. */
  timer: number
  shield: number
  crashes: number
  crashX: number
}

export type FlightEvent = 'flap' | 'gate' | 'crash' | 'respawn' | 'finish'

/** Birds line up one above the other at the start, by their place in the room, so they do not hide each other. */
export function startY(place: number): number {
  return 220 + (Math.max(0, place) % 6) * 36
}

export function newBird(place = 3): Bird {
  return { x: START_X, y: startY(place), vy: 0, gates: 0, state: 'ready', timer: 0, shield: 0, crashes: 0, crashX: 0 }
}

function hitsGate(b: Bird, course: Course): boolean {
  const g = course.gate(b.gates)
  if (!g) return false
  const nearX = Math.max(g.x, Math.min(b.x, g.x + GATE_W))
  const dx = b.x - nearX
  if (dx * dx >= BIRD_R * BIRD_R) return false
  const top = g.gapY - g.gapH / 2
  const bottom = g.gapY + g.gapH / 2
  // Inside the gate's width the walls are flat; just outside it, the corners are what the bird meets.
  if (dx === 0) return b.y - BIRD_R < top || b.y + BIRD_R > bottom
  if (b.y <= top || b.y >= bottom) return true
  const dy = Math.min(b.y - top, bottom - b.y)
  return dx * dx + dy * dy < BIRD_R * BIRD_R
}

function respawn(b: Bird, course: Course): void {
  const g = course.gate(b.gates)
  b.x = Math.max(START_X, g ? Math.min(b.crashX, g.x - RESPAWN_BACK) : b.crashX)
  b.y = g ? Math.max(120, Math.min(g.gapY, GROUND_Y - 120)) : 300
  b.vy = FLAP_V * 0.7
  b.shield = SHIELD
  b.state = 'fly'
}

/**
 * Advances one bird by one step. In a race a crash costs a short wait and the bird comes back just
 * before the gate it missed; in a solo run (`solo`) a crash ends the run.
 */
export function step(b: Bird, course: Course, flap: boolean, solo: boolean, out: FlightEvent[]): void {
  if (b.state === 'ready') return
  if (b.state === 'done') {
    // Glide on past the garland.
    b.x += SPEED * STEP
    b.vy = (300 - b.y) * 2
    b.y += b.vy * STEP
    return
  }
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

  if (flap) {
    b.vy = FLAP_V
    out.push('flap')
  }
  b.vy += GRAVITY * STEP
  b.y += b.vy * STEP
  b.x += SPEED * STEP
  if (b.shield > 0) b.shield = Math.max(0, b.shield - STEP)
  if (b.y < BIRD_R) {
    b.y = BIRD_R
    b.vy = 0
  }

  const grounded = b.y + BIRD_R >= GROUND_Y
  if (b.shield > 0) {
    if (grounded) {
      b.y = GROUND_Y - BIRD_R
      b.vy = FLAP_V * 0.6
    }
  } else if (grounded || hitsGate(b, course)) {
    b.crashes += 1
    b.crashX = b.x
    b.vy = -260
    b.timer = PENALTY
    b.state = solo ? 'dead' : 'crash'
    out.push('crash')
    return
  }

  let g = course.gate(b.gates)
  while (g && b.x - BIRD_R > g.x + GATE_W) {
    b.gates += 1
    out.push('gate')
    g = course.gate(b.gates)
  }
  const finish = course.finishX
  if (finish !== null && course.total !== null && b.gates >= course.total && b.x >= finish) {
    b.state = 'done'
    out.push('finish')
  }
}

/** The fastest a course can possibly be flown, in milliseconds. */
export function minFinishMs(course: Course): number {
  const finish = course.finishX
  return finish === null ? 0 : ((finish - START_X) / SPEED) * 1000
}
