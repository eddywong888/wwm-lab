/**
 * Practice days in a row, kept on this device. A day counts once a practice is finished on it.
 * The longest run ever reached decides which hats are open, so a hat once earned stays.
 */
import { HATS, isHat } from '../game/hats.ts'
import { safeStorageGet, safeStorageSet } from '../net/protocol.ts'

const KEY = 'wwmlab-wingit-streak'
const HAT_KEY = 'wwmlab-wingit-hat'

interface Kept {
  /** The last day a practice was finished, as 2026-12-07 on this device's calendar. */
  last: string
  run: number
  best: number
}

const dayOf = (d: Date): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const dayBefore = (d: Date): string => dayOf(new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1))

function read(): Kept {
  try {
    const v = JSON.parse(safeStorageGet(KEY) ?? 'null') as Partial<Kept> | null
    if (v && typeof v.last === 'string' && Number.isInteger(v.run) && Number.isInteger(v.best)) {
      const run = Math.max(0, Math.min(v.run as number, 100000))
      return { last: v.last, run, best: Math.max(run, Math.min(v.best as number, 100000)) }
    }
  } catch {
    /* nothing kept */
  }
  return { last: '', run: 0, best: 0 }
}

export interface Streak {
  /** Days in a row up to today or yesterday; 0 once a day has been missed. */
  run: number
  /** The longest run this device has had. */
  best: number
  /** Whether today already counts. */
  today: boolean
}

export function streak(now = new Date()): Streak {
  const k = read()
  const today = k.last === dayOf(now)
  return { run: today || k.last === dayBefore(now) ? k.run : 0, best: k.best, today }
}

/** Counts a finished practice. Returns the streak, and the hats it has just opened. */
export function notePractice(now = new Date()): Streak & { earned: number[] } {
  const k = read()
  const before = k.best
  if (k.last !== dayOf(now)) {
    k.run = k.last === dayBefore(now) ? k.run + 1 : 1
    k.last = dayOf(now)
    k.best = Math.max(k.best, k.run)
    safeStorageSet(KEY, JSON.stringify(k))
  }
  const earned = HATS.map((h, i) => (h.need > before && h.need <= k.best ? i : 0)).filter((i) => i > 0)
  return { run: k.run, best: k.best, today: true, earned }
}

/** Whether this device has earned a hat. */
export function hatOpen(hat: number, best = streak().best): boolean {
  return isHat(hat) && HATS[hat].need <= best
}

/** The next hat still to earn, or 0 when every hat is open. */
export function nextHat(best = streak().best): number {
  const i = HATS.findIndex((h) => h.need > best)
  return i < 0 ? 0 : i
}

/** The hat this device's bird wears, if it is one it has earned. */
export function loadHat(): number {
  const n = Number(safeStorageGet(HAT_KEY) ?? '0')
  return hatOpen(n) ? n : 0
}

export function saveHat(hat: number): void {
  safeStorageSet(HAT_KEY, String(hat))
}

/** The line about the practice streak and the next hat it earns. */
export function streakLine(): string {
  const s = streak()
  const next = nextHat(s.best)
  const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`
  const run = s.run === 0 ? 'No practice streak yet.' : `Practice streak: ${days(s.run)} in a row.${s.today ? '' : ' Practise today to keep it.'}`
  if (!next) return `${run} You have every hat.`
  const need = HATS[next].need
  const goal = need <= 1 ? 'Finish one practice' : s.run > 0 && need > s.run ? `${days(need - s.run)} more` : `Practise ${days(need)} in a row`
  return `${run} ${goal} for the ${HATS[next].name.toLowerCase()}.`
}
