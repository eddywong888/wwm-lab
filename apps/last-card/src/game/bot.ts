import type { Action, Card, GameState, Suit } from './types.ts'
import { SUITS } from './types.ts'
import { isNumberRank } from './deck.ts'
import { isPlayable } from './rules.ts'

function bestSuit(hand: Card[], exclude: Card | null): Suit {
  const counts: Record<Suit, number> = { sun: 0, moon: 0, star: 0, wave: 0 }
  for (const c of hand) if (c !== exclude && c.suit) counts[c.suit] += 1
  let best: Suit = SUITS[0]
  for (const s of SUITS) if (counts[s] > counts[best]) best = s
  return best
}

function priority(c: Card): number {
  if (c.rank === 'plus2') return 4
  if (c.rank === 'skip' || c.rank === 'turn') return 3
  if (isNumberRank(c.rank)) return 2
  return 0 // wild / storm: last resort
}

/**
 * Picks a move for the turn player. `forget` is the chance that the bot plays its second-to-last
 * card without saying "Last card" first, which lets the other players catch it.
 */
export function chooseBotAction(
  state: GameState,
  playerId: string,
  forget = 0,
  rng: () => number = Math.random,
): Action {
  const me = state.players.find((p) => p.id === playerId)
  if (!me) return { type: 'draw' }
  if (state.uncalled === playerId) return { type: 'call' }
  const playable = me.hand.filter((c) => isPlayable(state, c))
  if (me.hand.length === 2 && playable.length > 0 && state.declared !== playerId && rng() >= forget) {
    return { type: 'call' }
  }

  if (state.pendingDraw > 0) {
    const p2 = playable[0]
    return p2 ? { type: 'play', cardId: p2.id, suit: p2.suit ?? undefined } : { type: 'draw' }
  }
  if (state.hasDrawn) {
    const c = playable[0]
    if (!c) return { type: 'pass' }
    return c.suit === null
      ? { type: 'play', cardId: c.id, suit: bestSuit(me.hand, c) }
      : { type: 'play', cardId: c.id }
  }
  if (playable.length === 0) return { type: 'draw' }

  // Highest priority first; among equals prefer the suit we hold most of (sheds the long suit).
  const counts: Record<string, number> = {}
  for (const c of me.hand) if (c.suit) counts[c.suit] = (counts[c.suit] ?? 0) + 1
  const pick = playable
    .slice()
    .sort(
      (a, b) =>
        priority(b) - priority(a) ||
        (counts[b.suit ?? ''] ?? 0) - (counts[a.suit ?? ''] ?? 0),
    )[0]
  return pick.suit === null
    ? { type: 'play', cardId: pick.id, suit: bestSuit(me.hand, pick) }
    : { type: 'play', cardId: pick.id }
}
