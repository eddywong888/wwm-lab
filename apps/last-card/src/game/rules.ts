import type { Action, Card, GameState, HouseRules, PlayerState, Suit } from './types.ts'
import { DEFAULT_RULES, HAND_SIZES, MAX_PLAYERS, MIN_PLAYERS, TARGETS, TURN_SECONDS } from './types.ts'
import { buildDeck, isNumberRank, isSuit, shuffle } from './deck.ts'
import { isAvatar } from './avatars.ts'

const LOG_CAP = 60

export function createLobby(): GameState {
  return {
    phase: 'lobby',
    rules: { ...DEFAULT_RULES },
    players: [],
    deck: [],
    discard: [],
    activeSuit: null,
    turn: 0,
    direction: 1,
    pendingDraw: 0,
    hasDrawn: false,
    drawnCardId: null,
    declared: null,
    uncalled: null,
    winnerId: null,
    matchWinnerId: null,
    roundPoints: 0,
    handPoints: {},
    round: 0,
    turnCount: 0,
    log: [],
    version: 0,
  }
}

function bump(s: GameState): GameState {
  s.version += 1
  if (s.log.length > LOG_CAP) s.log = s.log.slice(-LOG_CAP)
  return s
}

export function addPlayer(
  state: GameState,
  id: string,
  name: string,
  isBot: boolean,
  avatar = '',
): GameState {
  if (state.phase !== 'lobby') return state
  if (state.players.length >= MAX_PLAYERS) return state
  if (state.players.some((p) => p.id === id)) return state
  const next = structuredClone(state)
  next.players.push({ id, name, isBot, avatar, connected: true, hand: [], wins: 0, score: 0 })
  next.log.push(`${name} joined`)
  return bump(next)
}

/** Changes the faces players show: a map of player id to face id. Allowed at any time; it changes nothing in the game. */
export function setAvatars(state: GameState, faces: Record<string, string>): GameState {
  // Own keys only: a player id such as "constructor" must not pick up something inherited from Object.
  const face = (id: string): string | null => (Object.hasOwn(faces, id) && typeof faces[id] === 'string' ? faces[id] : null)
  if (!state.players.some((p) => face(p.id) !== null && face(p.id) !== p.avatar)) return state
  const next = structuredClone(state)
  for (const p of next.players) p.avatar = face(p.id) ?? p.avatar
  return bump(next)
}

/** Removes a seat. Only allowed outside of a running round. */
export function removePlayer(state: GameState, id: string): GameState {
  if (state.phase === 'playing') return state
  const idx = state.players.findIndex((p) => p.id === id)
  if (idx < 0) return state
  const next = structuredClone(state)
  const [gone] = next.players.splice(idx, 1)
  next.log.push(`${gone.name} left`)
  return bump(next)
}

export function setConnected(state: GameState, id: string, connected: boolean): GameState {
  const p = state.players.find((x) => x.id === id)
  if (!p || p.connected === connected) return state
  const next = structuredClone(state)
  const q = next.players.find((x) => x.id === id) as PlayerState
  q.connected = connected
  return bump(next)
}

/** Turns anything (an old save, a bad message) into a valid set of house rules. */
export function normalizeRules(x: unknown): HouseRules {
  const r = (typeof x === 'object' && x !== null ? x : {}) as Partial<Record<keyof HouseRules, unknown>>
  return {
    stacking: typeof r.stacking === 'boolean' ? r.stacking : DEFAULT_RULES.stacking,
    drawToMatch: typeof r.drawToMatch === 'boolean' ? r.drawToMatch : DEFAULT_RULES.drawToMatch,
    handSize: HAND_SIZES.find((n) => n === r.handSize) ?? DEFAULT_RULES.handSize,
    hints: typeof r.hints === 'boolean' ? r.hints : DEFAULT_RULES.hints,
    target: TARGETS.find((n) => n === r.target) ?? DEFAULT_RULES.target,
    turnSeconds: TURN_SECONDS.find((n) => n === r.turnSeconds) ?? DEFAULT_RULES.turnSeconds,
  }
}

/** Fills in anything a saved game from an older version of the page is missing. */
export function normalizeState(state: GameState): GameState {
  const s = structuredClone(state)
  s.rules = normalizeRules(s.rules)
  for (const p of s.players) {
    if (typeof p.score !== 'number') p.score = 0
    if (!isAvatar(p.avatar)) p.avatar = ''
  }
  if (typeof s.turnCount !== 'number') s.turnCount = 0
  if (typeof s.roundPoints !== 'number') s.roundPoints = 0
  if (typeof s.handPoints !== 'object' || s.handPoints === null) s.handPoints = {}
  if (typeof s.matchWinnerId !== 'string') s.matchWinnerId = null
  return s
}

/** What a card left in a hand is worth to the round's winner. */
export function cardPoints(c: Card): number {
  if (c.suit === null) return 20
  return isNumberRank(c.rank) ? c.rank : 10
}

/** House rules can change in the lobby or between rounds, never mid-round. */
export function setRules(state: GameState, rules: HouseRules): GameState {
  if (state.phase === 'playing') return state
  const clean = normalizeRules(rules)
  const cur = state.rules
  if ((Object.keys(clean) as Array<keyof HouseRules>).every((k) => cur[k] === clean[k])) return state
  const next = structuredClone(state)
  next.rules = clean
  return bump(next)
}

export function startRound(state: GameState, rng: () => number): GameState {
  if (state.phase === 'playing') return state
  const n = state.players.length
  if (n < MIN_PLAYERS || n > MAX_PLAYERS) return state
  const next = structuredClone(state)
  if (next.matchWinnerId) {
    // The last game was won: this starts a fresh one.
    for (const p of next.players) {
      p.score = 0
      p.wins = 0
    }
    next.round = 0
    next.matchWinnerId = null
    next.log.push('New game')
  }
  next.roundPoints = 0
  next.handPoints = {}
  next.turnCount += 1
  next.round += 1
  let deck = shuffle(buildDeck(), rng)
  for (const p of next.players) p.hand = []
  for (let i = 0; i < next.rules.handSize; i++) {
    for (const p of next.players) p.hand.push(deck.pop() as Card)
  }
  let flipped = deck.pop() as Card
  while (!isNumberRank(flipped.rank)) {
    const at = Math.floor(rng() * (deck.length + 1))
    deck = [...deck.slice(0, at), flipped, ...deck.slice(at)]
    flipped = deck.pop() as Card
  }
  next.deck = deck
  next.discard = [flipped]
  next.activeSuit = flipped.suit
  next.turn = (next.round - 1) % n
  next.direction = 1
  next.pendingDraw = 0
  next.hasDrawn = false
  next.drawnCardId = null
  next.declared = null
  next.uncalled = null
  next.winnerId = null
  next.phase = 'playing'
  next.log.push(`Round ${next.round} begins. ${next.players[next.turn].name} goes first`)
  return bump(next)
}

export function topDiscard(state: GameState): Card | null {
  return state.discard.length ? state.discard[state.discard.length - 1] : null
}

/** Whether `card` may be played right now by the turn player (turn ownership is checked elsewhere). */
export function isPlayable(state: GameState, card: Card): boolean {
  if (state.phase !== 'playing') return false
  if (state.hasDrawn && card.id !== state.drawnCardId) return false
  if (state.pendingDraw > 0) return state.rules.stacking && card.rank === 'plus2'
  if (card.suit === null) return true
  if (card.suit === state.activeSuit) return true
  const top = topDiscard(state)
  return top !== null && top.rank === card.rank
}

function step(s: GameState, steps: number): void {
  const n = s.players.length
  s.turn = (((s.turn + s.direction * steps) % n) + n) % n
}

function endTurn(s: GameState, steps: number): void {
  step(s, steps)
  s.hasDrawn = false
  s.drawnCardId = null
  s.declared = null
  s.turnCount += 1
}

/** Draws up to `count` cards into a player's hand, reshuffling the discard if needed. Returns the cards drawn. */
function drawInto(s: GameState, player: PlayerState, count: number, rng: () => number): Card[] {
  const got: Card[] = []
  for (let i = 0; i < count; i++) {
    if (s.deck.length === 0 && s.discard.length > 1) {
      const top = s.discard[s.discard.length - 1]
      s.deck = shuffle(s.discard.slice(0, -1), rng)
      s.discard = [top]
    }
    const c = s.deck.pop()
    if (!c) break
    player.hand.push(c)
    got.push(c)
  }
  return got
}

export function applyAction(
  state: GameState,
  playerId: string,
  action: Action,
  rng: () => number,
): { state: GameState; error?: string } {
  const fail = (error: string) => ({ state, error })
  if (state.phase !== 'playing') return fail('Round is not in progress')
  const seat = state.players.findIndex((p) => p.id === playerId)
  if (seat < 0) return fail('Unknown player')

  // "Last card" calls and catches are not tied to whose turn it is.
  if (action.type === 'call') {
    const me = state.players[seat]
    const late = state.uncalled === playerId
    const early =
      seat === state.turn &&
      me.hand.length === 2 &&
      state.declared !== playerId &&
      me.hand.some((c) => isPlayable(state, c))
    if (!late && !early) return fail('Nothing to call')
    const s = structuredClone(state)
    if (late) s.uncalled = null
    else s.declared = playerId
    s.log.push(`${me.name} says Last card!`)
    return { state: bump(s) }
  }
  if (action.type === 'catch') {
    if (!state.uncalled || state.uncalled === playerId) return fail('Nobody to catch')
    const s = structuredClone(state)
    const slow = s.players.find((p) => p.id === s.uncalled) as PlayerState
    s.uncalled = null
    const got = drawInto(s, slow, 2, rng)
    s.log.push(`${s.players[seat].name} caught ${slow.name}! ${slow.name} draws ${got.length}`)
    return { state: bump(s) }
  }

  if (seat !== state.turn) return fail('Not your turn')
  // After a Skip or Turn the same player can be up again; they must own up before moving on.
  if (state.uncalled === playerId) return fail('Say Last card first')

  if (action.type === 'play') {
    const card = state.players[seat].hand.find((c) => c.id === action.cardId)
    if (!card) return fail('Card not in hand')
    if (!isPlayable(state, card)) return fail('Card cannot be played now')
    if (card.suit === null && !isSuit(action.suit)) return fail('Choose a suit')

    const s = structuredClone(state)
    s.uncalled = null // the catch window closes once the next card is played
    const me = s.players[seat]
    const idx = me.hand.findIndex((c) => c.id === card.id)
    const [played] = me.hand.splice(idx, 1)
    s.discard.push(played)
    if (played.suit !== null) s.activeSuit = played.suit
    else s.activeSuit = action.suit as Suit
    s.log.push(`${me.name} played ${describeCard(played)}`)

    if (me.hand.length === 0) {
      s.phase = 'roundOver'
      s.winnerId = me.id
      me.wins += 1
      s.hasDrawn = false
      s.drawnCardId = null
      s.declared = null
      s.uncalled = null
      // The winner collects what everyone else is still holding.
      let total = 0
      for (const p of s.players) {
        const left = p.hand.reduce((sum, c) => sum + cardPoints(c), 0)
        s.handPoints[p.id] = left
        total += left
      }
      s.roundPoints = total
      me.score += total
      s.log.push(`${me.name} wins round ${s.round} and takes ${total} points`)
      if (s.rules.target > 0 && me.score >= s.rules.target) {
        s.matchWinnerId = me.id
        s.log.push(`${me.name} wins the game with ${me.score} points!`)
      }
      return { state: bump(s) }
    }
    if (me.hand.length === 1) {
      if (s.declared === me.id) s.log.push(`${me.name} is on their last card!`)
      else s.uncalled = me.id
    }

    const n = s.players.length
    switch (played.rank) {
      case 'skip':
        endTurn(s, 2)
        s.log.push(`${s.players[(((s.turn - s.direction) % n) + n) % n].name} is skipped`)
        break
      case 'turn':
        s.direction = s.direction === 1 ? -1 : 1
        if (n === 2) endTurn(s, 2)
        else endTurn(s, 1)
        s.log.push('Direction reversed')
        break
      case 'plus2':
        s.pendingDraw += 2
        endTurn(s, 1)
        break
      case 'storm':
        for (const p of s.players) if (p.id !== me.id) drawInto(s, p, 1, rng)
        s.log.push(`Storm! Everyone else draws 1. Suit is now ${s.activeSuit}`)
        endTurn(s, 1)
        break
      case 'wild':
        s.log.push(`Suit is now ${s.activeSuit}`)
        endTurn(s, 1)
        break
      default:
        endTurn(s, 1)
    }
    return { state: bump(s) }
  }

  if (action.type === 'draw') {
    if (state.hasDrawn) return fail('Already drew this turn')
    const s = structuredClone(state)
    s.uncalled = null
    const me = s.players[seat]
    if (s.pendingDraw > 0) {
      const got = drawInto(s, me, s.pendingDraw, rng)
      s.log.push(`${me.name} draws ${got.length}`)
      s.pendingDraw = 0
      endTurn(s, 1)
    } else {
      // Draw one card, or with the "draw until a card fits" rule keep going until one can be played.
      const got: Card[] = []
      for (;;) {
        const [card] = drawInto(s, me, 1, rng)
        if (!card) break
        got.push(card)
        if (!s.rules.drawToMatch || isPlayable(s, card)) break
      }
      s.hasDrawn = true
      s.drawnCardId = got.length ? got[got.length - 1].id : null
      s.log.push(got.length > 1 ? `${me.name} draws ${got.length} cards` : `${me.name} draws a card`)
    }
    return { state: bump(s) }
  }

  if (action.type === 'pass') {
    if (!state.hasDrawn) return fail('Draw before passing')
    const s = structuredClone(state)
    s.log.push(`${s.players[seat].name} passes`)
    endTurn(s, 1)
    return { state: bump(s) }
  }

  return fail('Unknown action')
}

/**
 * The turn timer ran out. The player draws (taking a pending +2 pile if there is one) and the turn
 * moves on; a card they had already drawn is kept but not played.
 */
export function timeoutTurn(state: GameState, rng: () => number): GameState {
  if (state.phase !== 'playing') return state
  const id = state.players[state.turn].id
  let s = structuredClone(state)
  s.log.push(`${s.players[s.turn].name} ran out of time`)
  s = bump(s)
  const step = (a: Action): void => {
    if (s.phase !== 'playing' || s.players[s.turn].id !== id) return
    const r = applyAction(s, id, a, rng)
    if (!r.error) s = r.state
  }
  if (s.uncalled === id) step({ type: 'call' })
  if (!s.hasDrawn) step({ type: 'draw' })
  if (s.hasDrawn) step({ type: 'pass' })
  return s
}

/** Hands a seat to a new player id: the same person coming back on another device or after losing their saved id. */
export function reseat(state: GameState, oldId: string, newId: string): GameState {
  if (oldId === newId || state.players.some((p) => p.id === newId)) return state
  const p = state.players.find((x) => x.id === oldId)
  if (!p || p.isBot) return state
  const next = structuredClone(state)
  const q = next.players.find((x) => x.id === oldId) as PlayerState
  q.id = newId
  q.connected = true
  if (next.declared === oldId) next.declared = newId
  if (next.uncalled === oldId) next.uncalled = newId
  if (next.winnerId === oldId) next.winnerId = newId
  if (next.matchWinnerId === oldId) next.matchWinnerId = newId
  if (oldId in next.handPoints) {
    next.handPoints[newId] = next.handPoints[oldId]
    delete next.handPoints[oldId]
  }
  next.log.push(`${q.name} is back`)
  return bump(next)
}

export function describeCard(c: Card): string {
  if (c.suit === null) return c.rank === 'wild' ? 'Wild' : 'Storm'
  const suit = c.suit[0].toUpperCase() + c.suit.slice(1)
  const rank = c.rank === 'plus2' ? '+2' : c.rank === 'skip' ? 'Skip' : c.rank === 'turn' ? 'Turn' : c.rank
  return `${suit} ${rank}`
}
