import type { Item } from '../game/quiz.ts'
import { safeStorageGet, safeStorageSet } from '../net/protocol.ts'

/** A question this device's bird answered wrong, kept to go over once the race is done. */
export interface Miss {
  /** The answer whose lane the bird flew through. */
  chose: string
  /** The question with the right answer filled in. */
  phrase: string
}

const KEY = 'wwmlab-wingit-misses'
let kept: { key: string; list: Miss[] } | null = null

function load(): { key: string; list: Miss[] } | null {
  if (kept) return kept
  try {
    const v = JSON.parse(safeStorageGet(KEY, 'session') ?? 'null') as { key?: unknown; list?: unknown } | null
    if (v && typeof v.key === 'string' && Array.isArray(v.list)) {
      const list = v.list.filter((m): m is Miss => !!m && typeof m.chose === 'string' && typeof m.phrase === 'string')
      kept = { key: v.key, list: list.slice(0, 60) }
    }
  } catch {
    /* nothing kept */
  }
  return kept
}

/** Notes a wrong answer in the race `key`. Only one race's misses are kept at a time. */
export function noteMiss(key: string, miss: Miss): void {
  const now = load()
  kept = now && now.key === key ? now : { key, list: [] }
  // After a reload the same question cannot be noted twice.
  if (kept.list.length < 60 && !kept.list.some((m) => m.phrase === miss.phrase)) kept.list.push(miss)
  safeStorageSet(KEY, JSON.stringify(kept), 'session')
}

/** The questions answered wrong in the race `key`, in the order they came. */
export function missesFor(key: string): Miss[] {
  const now = load()
  return now && now.key === key ? now.list : []
}

const MISSED_KEY = 'wwmlab-wingit-missed'
const MOST = 40

/** Questions this device has got wrong and not yet got right, oldest first, kept from one visit to the next. */
export function rememberedMisses(): Item[] {
  try {
    const v = JSON.parse(safeStorageGet(MISSED_KEY) ?? '[]') as unknown
    if (!Array.isArray(v)) return []
    return v
      .filter((m): m is Item => !!m && typeof m.text === 'string' && typeof m.answer === 'string' && Array.isArray(m.wrong) && m.wrong.length > 0 && m.wrong.length < 5 && m.wrong.every((w: unknown) => typeof w === 'string' && w !== m.answer))
      .slice(-MOST)
  } catch {
    return []
  }
}

const same = (a: Item, b: Item): boolean => a.text === b.text && a.answer === b.answer

export function rememberMiss(item: Item): void {
  const list = rememberedMisses().filter((m) => !same(m, item))
  list.push(item)
  safeStorageSet(MISSED_KEY, JSON.stringify(list.slice(-MOST)))
}

/** A question got right is one it no longer needs to go over. */
export function forgetMiss(item: Item): void {
  const list = rememberedMisses()
  const rest = list.filter((m) => !same(m, item))
  if (rest.length !== list.length) safeStorageSet(MISSED_KEY, JSON.stringify(rest))
}
