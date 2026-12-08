import type { GameState, OptionView, PhaseTimer, PlayerView } from './types.ts'
import { currentQuestion, isDone } from './rules.ts'

export interface ViewMeta {
  roomCode: string
  hostPlayerId: string
  timer: PhaseTimer | null
}

/**
 * What one player may see. Until the reveal nobody is told which answer is real or who wrote
 * which fib, so a curious player cannot find out by looking at what the page was sent.
 */
export function toView(s: GameState, youId: string, meta: ViewMeta): PlayerView {
  const q = s.phase === 'write' || s.phase === 'vote' || s.phase === 'reveal' ? currentQuestion(s) : null
  const open = s.phase === 'reveal'
  const options: OptionView[] =
    s.phase === 'vote' || open
      ? s.options.map((o) => ({
          id: o.id,
          text: o.text,
          yours: o.authors.includes(youId),
          truth: open ? o.truth : null,
          authors: open ? o.authors : [],
          house: open && !o.truth && o.authors.length === 0,
          voters: open ? Object.keys(s.votes).filter((id) => s.votes[id] === o.id) : [],
        }))
      : []
  const inRound = s.phase === 'write' || s.phase === 'vote' || open
  return {
    roomCode: meta.roomCode,
    hostId: meta.hostPlayerId,
    youId,
    phase: s.phase,
    players: s.players.map((p) => ({
      id: p.id,
      name: p.name,
      isBot: p.isBot,
      connected: p.connected,
      fish: p.fish,
      score: p.score,
      truths: p.truths,
      fooled: p.fooled,
      done: isDone(s, p.id),
    })),
    settings: s.settings,
    round: s.round,
    question: q ? { topic: q.topic, text: q.q } : null,
    yourFib: inRound ? (s.fibs[youId] ?? null) : null,
    youKnew: (s.phase === 'vote' || open) && s.knew.includes(youId),
    yourVote: s.phase === 'vote' || open ? (s.votes[youId] ?? null) : null,
    options,
    gains: open ? s.gains : {},
    fact: open && q ? q.fact : null,
    knew: open ? s.knew : [],
    timer: meta.timer,
  }
}
