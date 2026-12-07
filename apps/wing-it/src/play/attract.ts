/**
 * What the canvas shows behind the home screen, lobby and results: the forest drifting by, with
 * your chosen bird and two companions flying through it. Nothing here can be won or lost.
 */
import { FLAP_V, GRAVITY, SPEED } from '../game/physics.ts'
import { BIRD_COUNT } from '../game/types.ts'
import type { Driver, Frame, View } from '../render/stage.ts'

interface Drifter {
  kind: number
  /** Position behind the leader, in world units. */
  back: number
  aim: number
  y: number
  vy: number
}

export class Attract implements Driver {
  private x = 0
  private time = 0
  /** Where on screen the birds fly, as a share of the screen's height. */
  height = 0.31
  private readonly flock: Drifter[] = [
    { kind: 0, back: 0, aim: 0, y: 190, vy: 0 },
    { kind: 3, back: 92, aim: 34, y: 230, vy: 0 },
    { kind: 5, back: 170, aim: -22, y: 170, vy: 0 },
  ]

  private hat = 0

  /** The hat the bird at the front wears. */
  setHat(hat: number): void {
    this.hat = hat
  }

  /** Puts the player's chosen bird at the front. */
  setKind(kind: number): void {
    this.flock[0].kind = kind
    this.flock[1].kind = (kind + 3) % BIRD_COUNT
    this.flock[2].kind = (kind + 5) % BIRD_COUNT
  }

  frame(dt: number, view: View): Frame {
    this.time += dt
    this.x += SPEED * 0.55 * dt
    const base = 720 * this.height
    for (const d of this.flock) {
      const aim = base + d.aim + Math.sin(this.time * 0.5 + d.back) * 26
      if (d.y > aim && d.vy > -60) d.vy = FLAP_V * 0.62
      d.vy += GRAVITY * 0.42 * dt
      d.y += d.vy * dt
    }
    const lead = this.x + view.w * (view.w > 700 ? 0.72 : 0.66)
    return {
      camX: this.x,
      day: 0.14,
      course: null,
      items: [],
      weather: 0,
      clock: 0,
      birds: this.flock.map((d, i) => ({ kind: d.kind, hat: i === 0 ? this.hat : 0, x: lead - d.back, y: d.y, vy: d.vy * 0.8, state: 1, shield: false, me: i === 0 })),
      hud: null,
    }
  }
}
