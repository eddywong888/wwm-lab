import type { Action, GameState } from './types.ts'
import { currentQuestion } from './rules.ts'
import type { Rand } from './rules.ts'
import { answerKey } from './text.ts'

/** How often a bot picks the real answer. People should be able to beat it. */
const BOT_KNOWS = 0.35

/** What a bot does next, or null when it has nothing to do. Bots write the fibs that come with the question. */
export function chooseBotAction(s: GameState, botId: string, rand: Rand): Action | null {
  if (s.phase === 'write') {
    if (botId in s.fibs) return null
    const q = currentQuestion(s)
    if (!q) return null
    const used = new Set(Object.values(s.fibs).map(answerKey))
    const free = q.decoys.filter((d) => !used.has(answerKey(d)))
    // Every fib is taken: write one anyway, so the round is not kept waiting.
    const pool = free.length > 0 ? free : q.decoys
    return { type: 'fib', text: pool[Math.floor(rand() * pool.length)] }
  }
  if (s.phase === 'vote') {
    if (botId in s.votes || s.knew.includes(botId)) return null
    const open = s.options.filter((o) => !o.authors.includes(botId))
    if (open.length === 0) return null
    const truth = open.find((o) => o.truth)
    const fibs = open.filter((o) => !o.truth)
    const pick = truth && (fibs.length === 0 || rand() < BOT_KNOWS) ? truth : fibs[Math.floor(rand() * fibs.length)]
    return { type: 'vote', optionId: pick.id }
  }
  return null
}
