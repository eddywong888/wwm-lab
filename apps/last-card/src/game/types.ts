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
  /** Id of the face this player shows (see avatars.ts), or '' for none. */
  avatar: string
  connected: boolean
  hand: Card[]
  wins: number
  /** Points won across the rounds of this game. */
  score: number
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
  /** Points that win the whole game. 0: no target, play as many rounds as you like. */
  target: Target
  /** Seconds a person has for a turn. 0: no timer. */
  turnSeconds: TurnSeconds
}
export type HandSize = 5 | 7 | 10
export type Target = 0 | 100 | 200 | 300
export type TurnSeconds = 0 | 15 | 30 | 60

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
  /** Set when a round win takes someone to the target: the game is over until the host starts a new one. */
  matchWinnerId: string | null
  /** Points the last round's winner collected. */
  roundPoints: number
  /** Points each player was left holding when the last round ended, by player id. */
  handPoints: Record<string, number>
  round: number
  /** Goes up every time the turn passes, so a new turn for the same player still counts as new. */
  turnCount: number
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
  avatar: string
  connected: boolean
  cardCount: number
  wins: number
  score: number
  /** Points left in this player's hand when the round ended (0 while a round is being played). */
  left: number
}

export interface PlayerView {
  roomCode: string
  youId: string
  youAreHost: boolean
  /** Who is hosting the room right now. */
  hostId: string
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
  matchWinnerId: string | null
  roundPoints: number
  /** The turn timer for whoever's turn it is: its length and what was left when this view was made, in ms. */
  turnTimer: { total: number; left: number } | null
  round: number
  log: string[]
}

export const SUITS: readonly Suit[] = ['sun', 'moon', 'star', 'wave']
export const MAX_PLAYERS = 6
export const MIN_PLAYERS = 2
export const HAND_SIZES: readonly HandSize[] = [5, 7, 10]
export const TARGETS: readonly Target[] = [0, 100, 200, 300]
export const TURN_SECONDS: readonly TurnSeconds[] = [0, 15, 30, 60]
export const DEFAULT_RULES: HouseRules = { stacking: true, drawToMatch: false, handSize: 7, hints: true, target: 0, turnSeconds: 0 }
