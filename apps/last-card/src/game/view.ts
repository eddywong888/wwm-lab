import type { GameState, PlayerView } from './types.ts'
import { isPlayable, topDiscard } from './rules.ts'

export interface ViewMeta {
  roomCode: string
  hostPlayerId: string
}

export function toView(state: GameState, playerId: string, meta: ViewMeta): PlayerView {
  const me = state.players.find((p) => p.id === playerId)
  const turnPlayer = state.phase === 'playing' ? state.players[state.turn] : undefined
  const myTurn = !!me && !!turnPlayer && turnPlayer.id === playerId
  return {
    roomCode: meta.roomCode,
    youId: playerId,
    youAreHost: playerId === meta.hostPlayerId,
    phase: state.phase,
    players: state.players.map((p) => ({
      id: p.id,
      name: p.name,
      isBot: p.isBot,
      connected: p.connected,
      cardCount: p.hand.length,
      wins: p.wins,
    })),
    hand: me
      ? me.hand.map((c) => ({
          id: c.id,
          suit: c.suit,
          rank: c.rank,
          playable: myTurn && isPlayable(state, c),
        }))
      : [],
    topDiscard: topDiscard(state),
    activeSuit: state.activeSuit,
    deckCount: state.deck.length,
    turnPlayerId: turnPlayer ? turnPlayer.id : null,
    direction: state.direction,
    pendingDraw: state.pendingDraw,
    canDraw: myTurn && !state.hasDrawn,
    canPass: myTurn && state.hasDrawn,
    drawnCardId: myTurn ? state.drawnCardId : null,
    winnerId: state.winnerId,
    round: state.round,
    log: state.log.slice(-12),
  }
}
