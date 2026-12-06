import { gapAt, GROUND_Y } from './course.ts'
import { laneY } from './quiz.ts'
import type { Course } from './course.ts'
import { flightType, lift, SPEED, WIND_SPEED } from './physics.ts'
import type { Bird } from './physics.ts'

/** 0 easy, 1 normal, 2 sharp. -1 is a flawless flyer, used only to check that a course can be flown. */
export type BotLevel = 0 | 1 | 2
export type BotSkill = -1 | BotLevel
export const BOT_SKILL_NAMES = ['Easy', 'Normal', 'Sharp'] as const

/** How far a bot's aim wanders from the middle of the gap, in world units. */
const WANDER = [48, 47, 41]
/** Chance, each time a bot re-aims, that it stops paying attention for a moment. */
const LAPSE = [0.05, 0.02, 0.006]

/** How often a bot knows the answer in a grammar race. */
const KNOWS = [0.45, 0.68, 0.88]

/** A bot taps a little late, like a person: up to this many steps after it means to. */
const LATE = [6, 4, 2]

export interface BotBrain {
  /** Steps left before a tap it has decided on, or -1 when none is on its way. */
  late: number
  skill: BotSkill
  rand: () => number
  offset: number
  /** Steps until the bot re-aims. */
  reaim: number
  /** Steps left of not flapping at all. */
  asleep: number
  /** In a grammar race: the question it has made its mind up about, and the lane it chose. */
  asked: number
  lane: number
}

export function newBrain(skill: BotSkill, rand: () => number): BotBrain {
  return { late: -1, skill, rand, offset: 0, reaim: 0, asleep: 0, asked: -1, lane: 0 }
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
  // With the wind behind it everything happens that much sooner.
  const w = b.wind ? WIND_SPEED : 1
  // The bird bobs between its aim and one flap's lift above it, so aim a little under the middle of the gap.
  // For a sliding gap, where it will be by the time the bird gets there.
  const mid = g ? gapAt(g, b.clock + Math.max(0, g.x + g.w / 2 - b.x) / (SPEED * w)) : 0
  // Never so low that the bird would be on the riverbank before it flaps (a low bough's gap ends there).
  let aim = Math.min((g ? mid + lift(flightType(b.kind)) * 0.42 : 320) + brain.offset, GROUND_Y - flightType(b.kind).r - 16)
  const q = course.question(b.gates)
  if (q) {
    // A grammar race: it knows the answer more often the sharper it is, and otherwise guesses.
    if (brain.asked !== b.gates) {
      brain.asked = b.gates
      const knows = brain.skill < 0 || brain.rand() < KNOWS[brain.skill]
      brain.lane = knows ? q.answer : Math.floor(brain.rand() * q.options.length)
    }
    aim = laneY(brain.lane, q.options.length) + lift(flightType(b.kind)) * 0.3 + brain.offset * 0.4
  }
  const wants = b.y + (b.vy * 0.04) / w > aim && b.vy > -120 * w
  if (brain.skill < 0) return wants
  if (!wants) {
    brain.late = -1
    return false
  }
  if (brain.late < 0) brain.late = Math.floor(brain.rand() * (LATE[brain.skill] + 1))
  if (brain.late > 0) {
    brain.late -= 1
    return false
  }
  brain.late = -1
  return true
}
