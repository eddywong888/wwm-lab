import type { BotLevel } from './bot.ts'

export const MAX_PLAYERS = 6
export const MIN_PLAYERS = 2
export const GATE_CHOICES = [20, 30, 50] as const
/** A single race, or the best of three or five. */
export const SERIES_CHOICES = [1, 3, 5] as const
export const BIRD_COUNT = 8
/** Milliseconds from the host pressing start to the birds taking off. */
export const COUNTDOWN_MS = 3600
/** Once the first bird is home, the rest have this long to finish. */
export const GRACE_MS = 15000

export type Phase = 'lobby' | 'race' | 'results'

export interface PlayerInfo {
  id: string
  name: string
  isBot: boolean
  connected: boolean
  /** Which of the eight birds this player flies. */
  bird: number
  /** The hat the bird wears (an index into HATS; 0 or missing for none). */
  hat?: number
  wins: number
  skill: BotLevel
}

export interface RaceSetup {
  id: number
  seed: number
  gates: number
  /** Every bird flies the same way in this race, whatever its kind. */
  same: boolean
  /** Which course theme this race uses (an index into THEMES). */
  theme: number
  /** Whether feathers and seeds hang between the gates. */
  items: boolean
  /** Whether the bird in last place gets a tailwind. */
  wind: boolean
  /** The quiz of this race, or -1 for an ordinary race of gates. A topic and level in one number: read it with topicOf and levelOf in quiz.ts, never as an index. */
  quiz: number
  /** Player ids flying in this race, in a fixed order. Positions on the wire refer to this order. */
  roster: string[]
}

/** A best-of series: the first to win more than half the races takes it. */
export interface Match {
  of: number
  /** Races won so far, by player id. */
  wins: Record<string, number>
  /** The names of those who have won a race, kept in case they leave. */
  names: Record<string, string>
  over: boolean
}

export interface Standing {
  id: string
  place: number
  gates: number
  crashes: number
  /** Milliseconds to the finish, or null if the bird did not get there. */
  timeMs: number | null
  /** Who this was and what they flew, as it was in that race. */
  name?: string
  bird?: number
  /** The worst place it held during the race. */
  worst?: number
  /** Right answers, in a grammar race. */
  score?: number
}

export interface RoomView {
  roomCode: string
  youId: string
  hostId: string
  phase: Phase
  players: PlayerInfo[]
  /** Race length chosen in the lobby. */
  gates: number
  /** The host's choice for the next race: all birds fly alike instead of each its own way. */
  same: boolean
  /** 1 for single races, or 3 or 5 for a best-of series. */
  series: number
  /** The host's course choice: an index into THEMES, or SURPRISE. */
  theme: number
  items: boolean
  /** Catch-up wind for the bird in last place. */
  wind: boolean
  /** The host's choice of race: a quiz (topic and level in one number, see quiz.ts), or -1 for gates. */
  quiz: number
  /** The series being played, or null between single races. */
  match: Match | null
  race: RaceSetup | null
  results: Standing[] | null
}

/** What each device reports about its own bird, a dozen times a second. */
export interface PosReport {
  x: number
  y: number
  vy: number
  gates: number
  /** 0 waiting, 1 flying, 2 crashed, 3 finished, 4 away. */
  state: number
  crashes: number
  /** Milliseconds this bird took to finish, or 0. */
  finishMs: number
  /** Milliseconds since take-off when this was sent, so the host can allow for the journey. */
  at: number
  /** Right answers so far, in a grammar race. */
  score: number
}

/** One bird in the host's relay: [roster index, x, y, vy, gates, state, flags, right answers]. Flags: 1 shielded, 2 has the catch-up wind, and from the third bit up its place in the race (0 for none). */
export type BirdRow = number[]

export type BirdListener = (raceId: number, rows: BirdRow[]) => void

/** What the flying screen needs from a room, whether this device hosts it or joined it. */
export interface RoomLink {
  sendPos: (raceId: number, p: PosReport) => void
  setBirdListener: (fn: BirdListener | null) => void
}
