import { safeStorageGet, safeStorageRemove, safeStorageSet } from './net/protocol.ts'

const KEY = 'wwmlab-lastcard-stats'

/** This player's record, kept on this device only. */
export interface Stats {
  rounds: number
  wins: number
  /** Games played to a points target, and how many of them were won. */
  games: number
  gameWins: number
  /** Points taken from other hands across all rounds won. */
  points: number
  /** The most points taken in one round. */
  best: number
  streak: number
  bestStreak: number
  /** The last round counted, so a reload on the round-over screen is not counted twice. */
  last: string
}

const EMPTY: Stats = { rounds: 0, wins: 0, games: 0, gameWins: 0, points: 0, best: 0, streak: 0, bestStreak: 0, last: '' }

const count = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0)

export function getStats(): Stats {
  try {
    const raw: unknown = JSON.parse(safeStorageGet(KEY) ?? 'null')
    if (typeof raw !== 'object' || raw === null) return { ...EMPTY }
    const r = raw as Record<string, unknown>
    return {
      rounds: count(r.rounds),
      wins: count(r.wins),
      games: count(r.games),
      gameWins: count(r.gameWins),
      points: count(r.points),
      best: count(r.best),
      streak: count(r.streak),
      bestStreak: count(r.bestStreak),
      last: typeof r.last === 'string' ? r.last : '',
    }
  } catch {
    return { ...EMPTY }
  }
}

export interface RoundResult {
  /** Names one round of one game; the same key is only counted once. */
  key: string
  won: boolean
  points: number
  /** The round also ended a game played to a points target. */
  gameOver: boolean
  gameWon: boolean
}

export function recordRound(r: RoundResult): void {
  const s = getStats()
  if (s.last === r.key) return
  s.last = r.key
  s.rounds += 1
  if (r.won) {
    s.wins += 1
    s.points += r.points
    s.best = Math.max(s.best, r.points)
    s.streak += 1
    s.bestStreak = Math.max(s.bestStreak, s.streak)
  } else {
    s.streak = 0
  }
  if (r.gameOver) {
    s.games += 1
    if (r.gameWon) s.gameWins += 1
  }
  safeStorageSet(KEY, JSON.stringify(s))
}

export function clearStats(): void {
  safeStorageRemove(KEY)
}
