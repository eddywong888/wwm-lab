import type { Course } from './course.ts'
import type { Bird } from './physics.ts'

/** 0 easy, 1 normal, 2 sharp. -1 is a flawless flyer, used only to check that a course can be flown. */
export type BotLevel = 0 | 1 | 2
export type BotSkill = -1 | BotLevel
export const BOT_SKILL_NAMES = ['Easy', 'Normal', 'Sharp'] as const

/** How far a bot's aim wanders from the middle of the gap, in world units. */
const WANDER = [50, 41, 31]
/** Chance, each time a bot re-aims, that it stops paying attention for a moment. */
const LAPSE = [0.05, 0.02, 0.006]

export interface BotBrain {
  skill: BotSkill
  rand: () => number
  offset: number
  /** Steps until the bot re-aims. */
  reaim: number
  /** Steps left of not flapping at all. */
  asleep: number
}

export function newBrain(skill: BotSkill, rand: () => number): BotBrain {
  return { skill, rand, offset: 0, reaim: 0, asleep: 0 }
}

/** Whether the bot flaps on this step. Call once per simulation step while the bird is flying. */
export function botFlaps(b: Bird, course: Course, brain: BotBrain): boolean {
  if (brain.skill >= 0) {
    if (brain.reaim <= 0) {
      brain.reaim = 14 + Math.floor(brain.rand() * 22)
      brain.offset = (brain.rand() * 2 - 1) * WANDER[brain.skill]
      if (brain.rand() < LAPSE[brain.skill]) brain.asleep = 10 + Math.floor(brain.rand() * 14)
    }
    brain.reaim -= 1
    if (brain.asleep > 0) {
      brain.asleep -= 1
      return false
    }
  }
  const g = course.gate(b.gates)
  // A flap lifts the bird about 60 units, so aim a little under the middle of the gap.
  const aim = (g ? g.gapY + 26 : 320) + brain.offset
  return b.y + b.vy * 0.04 > aim && b.vy > -120
}
