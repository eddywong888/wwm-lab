import { nameOf } from './game/quiz.ts'
import { isBird, safeStorageGet, safeStorageSet } from './net/protocol.ts'

const NAME_KEY = 'wwmlab-wingit-name'
const BIRD_KEY = 'wwmlab-wingit-bird'
const BEST_KEY = 'wwmlab-wingit-best'

export function loadName(): string {
  return safeStorageGet(NAME_KEY) ?? ''
}

export function saveName(name: string): void {
  safeStorageSet(NAME_KEY, name)
}

export function loadBird(): number {
  const n = Number(safeStorageGet(BIRD_KEY) ?? '1')
  return isBird(n) ? n : 1
}

export function saveBird(bird: number): void {
  safeStorageSet(BIRD_KEY, String(bird))
}

// Kept by the quiz's name, so adding or moving topics never hands a best score to another topic.
// The older list was kept by number and is left behind.
const QUIZ_KEY = 'wwmlab-wingit-quiz-best-2'
const bestKey = (quiz: number, length: number) => `${nameOf(quiz)}:${length}`

function quizBests(): Record<string, number> {
  try {
    const v = JSON.parse(safeStorageGet(QUIZ_KEY) ?? '{}') as unknown
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, number>) : {}
  } catch {
    return {}
  }
}

/** Most right answers in one grammar practice of this topic and length on this device. */
export function loadQuizBest(topic: number, length: number): number {
  const n = quizBests()[bestKey(topic, length)]
  return Number.isInteger(n) && n > 0 ? Math.min(n, length) : 0
}

export function saveQuizBest(topic: number, length: number, score: number): void {
  safeStorageSet(QUIZ_KEY, JSON.stringify({ ...quizBests(), [bestKey(topic, length)]: score }))
}

/** Most gates cleared in one solo run on this device. */
export function loadBest(): number {
  const n = Number(safeStorageGet(BEST_KEY) ?? '0')
  return Number.isInteger(n) && n > 0 ? n : 0
}

export function saveBest(gates: number): void {
  safeStorageSet(BEST_KEY, String(gates))
}
