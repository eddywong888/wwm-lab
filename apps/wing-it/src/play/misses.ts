import { safeStorageGet, safeStorageSet } from '../net/protocol.ts'

/** A question this device's bird answered wrong, kept to go over once the race is done. */
export interface Miss {
  /** The question, with ___ for the blank. */
  text: string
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
      const list = v.list.filter((m): m is Miss => !!m && typeof m.text === 'string' && typeof m.chose === 'string' && typeof m.phrase === 'string')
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
  if (kept.list.length < 60 && !kept.list.some((m) => m.text === miss.text)) kept.list.push(miss)
  safeStorageSet(KEY, JSON.stringify(kept), 'session')
}

/** The questions answered wrong in the race `key`, in the order they came. */
export function missesFor(key: string): Miss[] {
  const now = load()
  return now && now.key === key ? now.list : []
}
