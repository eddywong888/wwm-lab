export type Suit = 'sun' | 'moon' | 'star' | 'wave'

export type NumberRank = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8
export type Rank = NumberRank | 'skip' | 'turn' | 'plus2' | 'wild' | 'storm'

export interface Card {
  id: string
  suit: Suit | null
  rank: Rank
}

export interface PlayerState {
  id: string
  name: string
  isBot: boolean
  connected: boolean
  hand: Card[]
  wins: number
}

/** Rules the host can change in the lobby. */
export interface HouseRules {
  /** A +2 can be answered with another +2, passing the growing total on. */
  stacking: boolean
  /** When nothing fits, keep drawing until a card does (instead of drawing one). */
  drawToMatch: boolean
  handSize: HandSize
  /** Cards you can play lift out of your hand. Off: every card looks the same and you work it out yourself. */
  hints: boolean
}
export type HandSize = 5 | 7 | 10

export type Phase = 'lobby' | 'playing' | 'roundOver'

export interface GameState {
  phase: Phase
  rules: HouseRules
  players: PlayerState[]
  /** Draw pile; the top of the pile is the END of the array. */
  deck: Card[]
  /** Discard pile; the top card is the END of the array. */
  discard: Card[]
  activeSuit: Suit | null
  /** Index into `players` of whose turn it is. */
  turn: number
  /** 1 = seat order ascending, -1 = descending. */
  direction: 1 | -1
  pendingDraw: number
  /** True once the turn player has drawn a card this turn (they may then only play it or pass). */
  hasDrawn: boolean
  /** Id of the card drawn this turn, or null (nothing drawn / deck was empty). */
  drawnCardId: string | null
  /** Player who said "Last card" before playing this turn. Cleared when the turn ends. */
  declared: string | null
  /** Player who went down to one card without saying "Last card"; others may catch them. */
  uncalled: string | null
  winnerId: string | null
  round: number
  log: string[]
  version: number
}

export type Action =
  | { type: 'play'; cardId: string; suit?: Suit }
  | { type: 'draw' }
  | { type: 'pass' }
  | { type: 'call' }
  | { type: 'catch' }

export interface ViewCard extends Card {
  playable: boolean
}

export interface PublicPlayer {
  id: string
  name: string
  isBot: boolean
  connected: boolean
  cardCount: number
  wins: number
}

export interface PlayerView {
  roomCode: string
  youId: string
  youAreHost: boolean
  phase: Phase
  rules: HouseRules
  /** All seats in seat order (includes you); hands are reduced to counts. */
  players: PublicPlayer[]
  hand: ViewCard[]
  topDiscard: Card | null
  activeSuit: Suit | null
  deckCount: number
  turnPlayerId: string | null
  direction: 1 | -1
  pendingDraw: number
  canDraw: boolean
  canPass: boolean
  /** You may say "Last card" now (before playing your second-to-last card, or just after). */
  canCall: boolean
  /** Another player who forgot to say "Last card" and can be caught, or null. */
  catchId: string | null
  /** Only set for the player whose turn it is. */
  drawnCardId: string | null
  winnerId: string | null
  round: number
  log: string[]
}

export const SUITS: readonly Suit[] = ['sun', 'moon', 'star', 'wave']
export const MAX_PLAYERS = 6
export const MIN_PLAYERS = 2
export const HAND_SIZES: readonly HandSize[] = [5, 7, 10]
export const DEFAULT_RULES: HouseRules = { stacking: true, drawToMatch: false, handSize: 7, hints: true }
