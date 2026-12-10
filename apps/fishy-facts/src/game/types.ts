export const MIN_PLAYERS = 2
export const MAX_PLAYERS = 8
export const MAX_BOTS = 3
/** The longest answer a player may write. */
export const FIB_MAX = 40
/** Every vote shows at least this many answers; the game adds its own fibs to make up the number. */
export const MIN_OPTIONS = 4

/** Points for picking the real answer. */
export const POINTS_TRUTH = 2
/** Points for each player who picks your fib. */
export const POINTS_FOOLED = 1
/** Points for writing the real answer when you were asked for a fib: you knew it. */
export const POINTS_KNEW = 3

export const TOPICS = ['animals', 'plants', 'body', 'space', 'science', 'world', 'malaysia', 'words', 'history', 'food'] as const
export type Topic = (typeof TOPICS)[number]

export const TOPIC_NAMES: Record<Topic, string> = {
  animals: 'Animals',
  plants: 'Plants',
  body: 'Human body',
  space: 'Space',
  science: 'Science',
  world: 'Around the world',
  malaysia: 'Malaysia',
  words: 'Odd words',
  history: 'History and inventions',
  food: 'Food',
}

export interface Question {
  id: string
  topic: Topic
  /** The question. It is written so that the answer is a few words. */
  q: string
  /** The real answer, as it is shown. */
  a: string
  /** Other ways of writing the real answer that also count as knowing it. */
  alt?: string[]
  /** Fibs the game can use itself: bots write them, and they fill a thin list of answers. */
  decoys: [string, string, string]
  /** One sentence of explanation, shown with the real answer. */
  fact: string
}

export const ROUND_CHOICES = [5, 8, 12] as const
/** Seconds to write a fib. Voting gets half of this. */
export const PACE_CHOICES = [45, 70, 100] as const
export const PACE_NAMES: Record<number, string> = { 45: 'Quick', 70: 'Normal', 100: 'Relaxed' }

export interface Settings {
  rounds: number
  writeSeconds: number
  topics: Topic[]
}

export const DEFAULT_SETTINGS: Settings = { rounds: 8, writeSeconds: 70, topics: [...TOPICS] }

export type Phase = 'lobby' | 'write' | 'vote' | 'reveal' | 'final'

export interface Player {
  id: string
  name: string
  isBot: boolean
  connected: boolean
  /** Which of the eight fish this player is: 0 to 7, unique in a room. */
  fish: number
  score: number
  /** How many times this player picked the real answer, this game. */
  truths: number
  /** How many times other players picked this player's fib, this game. */
  fooled: number
}

export interface Option {
  id: string
  text: string
  truth: boolean
  /** Players who wrote this fib. Empty for the real answer and for the game's own fibs. */
  authors: string[]
}

/** What one player gained in the round that was just revealed. */
export interface Gain {
  truth: number
  fooled: number
  knew: number
}

export interface GameState {
  /** Goes up with every change. */
  version: number
  phase: Phase
  players: Player[]
  settings: Settings
  /** How many games this room has started. */
  game: number
  /** The round being played, from 1. 0 in the lobby. */
  round: number
  /** Question ids for this game, one for each round. */
  order: string[]
  /** Questions this room has already seen, so a second game brings new ones. */
  seen: string[]
  /** What each player wrote this round. */
  fibs: Record<string, string>
  /** Players who wrote the real answer this round. They do not vote. */
  knew: string[]
  /** The answers on show, in the order they are shown. Empty until voting starts. */
  options: Option[]
  /** The option each player picked. */
  votes: Record<string, string>
  /** Points from the round on show. Empty until the reveal. */
  gains: Record<string, Gain>
}

export type Action =
  | { type: 'fib'; text: string }
  | { type: 'vote'; optionId: string }

// ---------- what one player is allowed to see ----------

export interface PlayerInfo {
  id: string
  name: string
  isBot: boolean
  connected: boolean
  fish: number
  score: number
  truths: number
  fooled: number
  /** Has done what this phase asks: written a fib, or voted. */
  done: boolean
}

export interface OptionView {
  id: string
  text: string
  /** You wrote this one, so you cannot pick it. */
  yours: boolean
  /** Only in the reveal. */
  truth: boolean | null
  /** Only in the reveal: who wrote it. Empty with `house` true means the game wrote it. */
  authors: string[]
  house: boolean
  /** Only in the reveal: who picked it. */
  voters: string[]
}

export interface PhaseTimer {
  total: number
  left: number
}

export interface PlayerView {
  roomCode: string
  hostId: string
  youId: string
  phase: Phase
  players: PlayerInfo[]
  settings: Settings
  round: number
  question: { topic: Topic; text: string } | null
  yourFib: string | null
  youKnew: boolean
  yourVote: string | null
  options: OptionView[]
  /** Only in the reveal. */
  gains: Record<string, Gain>
  /** Only in the reveal. */
  fact: string | null
  /** Players who wrote the real answer. Only in the reveal. */
  knew: string[]
  timer: PhaseTimer | null
}
