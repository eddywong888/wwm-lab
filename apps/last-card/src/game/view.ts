import type { GameState, PlayerView } from './types.ts'
import { isPlayable, topDiscard } from './rules.ts'

export interface ViewMeta {
  roomCode: string
  hostPlayerId: string
  /** Only the host knows the clock; it passes the turn timer in. */
  turnTimer?: { total: number; left: number } | null
}

export function toView(state: GameState, playerId: string, meta: ViewMeta): PlayerView {
  const me = state.players.find((p) => p.id === playerId)
  const turnPlayer = state.phase === 'playing' ? state.players[state.turn] : undefined
  const myTurn = !!me && !!turnPlayer && turnPlayer.id === playerId
  /** You forgot to say "Last card" and the turn came back to you: call before doing anything else. */
  const mustCall = state.phase === 'playing' && state.uncalled === playerId
  return {
    roomCode: meta.roomCode,
    youId: playerId,
    youAreHost: playerId === meta.hostPlayerId,
    hostId: meta.hostPlayerId,
    phase: state.phase,
    rules: state.rules,
    players: state.players.map((p) => ({
      id: p.id,
      name: p.name,
      isBot: p.isBot,
      avatar: p.avatar,
      connected: p.connected,
      cardCount: p.hand.length,
      wins: p.wins,
      score: p.score,
      left: state.phase === 'roundOver' ? (state.handPoints[p.id] ?? 0) : 0,
    })),
    hand: me
      ? me.hand.map((c) => ({
          id: c.id,
          suit: c.suit,
          rank: c.rank,
          playable: myTurn && !mustCall && isPlayable(state, c),
        }))
      : [],
    topDiscard: topDiscard(state),
    activeSuit: state.activeSuit,
    deckCount: state.deck.length,
    turnPlayerId: turnPlayer ? turnPlayer.id : null,
    direction: state.direction,
    pendingDraw: state.pendingDraw,
    canDraw: myTurn && !mustCall && !state.hasDrawn,
    canPass: myTurn && !mustCall && state.hasDrawn,
    canCall:
      !!me &&
      (mustCall ||
        (myTurn && me.hand.length === 2 && state.declared !== playerId && me.hand.some((c) => isPlayable(state, c)))),
    catchId: state.phase === 'playing' && state.uncalled && state.uncalled !== playerId ? state.uncalled : null,
    drawnCardId: myTurn ? state.drawnCardId : null,
    winnerId: state.winnerId,
    matchWinnerId: state.matchWinnerId,
    roundPoints: state.roundPoints,
    turnTimer: state.phase === 'playing' ? (meta.turnTimer ?? null) : null,
    round: state.round,
    log: state.log.slice(-12),
  }
}
