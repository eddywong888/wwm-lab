// Rules simulation + assertions. Run: npm run test:rules (from apps/last-card).
// Optional argument: number of games (default 3600). The build runs a shorter gate: npm run test:rules -- 400
import type { Action, Card, GameState, HouseRules } from '../src/game/types.ts'
import { DEFAULT_RULES, HAND_SIZES } from '../src/game/types.ts'
import { buildDeck } from '../src/game/deck.ts'
import { addPlayer, applyAction, cardPoints, createLobby, normalizeRules, normalizeState, reseat, setRules, startRound, timeoutTurn } from '../src/game/rules.ts'
import { chooseBotAction } from '../src/game/bot.ts'
import { toView } from '../src/game/view.ts'

function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

let failures = 0
function check(cond: boolean, msg: string): void {
  if (!cond) {
    failures += 1
    console.error('FAIL: ' + msg)
    if (failures > 20) process.exit(1)
  }
}

function newGame(n: number, rng: () => number, rules: HouseRules = DEFAULT_RULES): GameState {
  let s = createLobby()
  for (let i = 0; i < n; i++) s = addPlayer(s, `p${i}`, `P${i}`, true)
  return startRound(setRules(s, rules), rng)
}

function totalIds(s: GameState): string[] {
  const ids: string[] = []
  for (const c of s.deck) ids.push(c.id)
  for (const c of s.discard) ids.push(c.id)
  for (const p of s.players) for (const c of p.hand) ids.push(c.id)
  return ids
}

function invariants(s: GameState, ctx: string): void {
  const ids = totalIds(s)
  check(ids.length === 94, `${ctx}: card count ${ids.length}`)
  check(new Set(ids).size === ids.length, `${ctx}: duplicate card ids`)
  check(s.turn >= 0 && s.turn < s.players.length && Number.isInteger(s.turn), `${ctx}: bad turn`)
  check(s.pendingDraw >= 0 && s.pendingDraw % 2 === 0, `${ctx}: bad pendingDraw ${s.pendingDraw}`)
}

function must(s: GameState, id: string, a: Action, rng: () => number): GameState {
  const r = applyAction(s, id, a, rng)
  check(!r.error, `expected success for ${JSON.stringify(a)} got ${r.error}`)
  return r.state
}

// Build a controlled state: every player gets the given hand, explicit top discard.
let uid = 0
function c(suit: Card['suit'], rank: Card['rank']): Card {
  return { id: `t${uid++}`, suit, rank }
}
function fixture(hands: Card[][], top: Card, deck: Card[] = []): GameState {
  let s = createLobby()
  hands.forEach((_, i) => (s = addPlayer(s, `p${i}`, `P${i}`, false)))
  s = startRound(s, mulberry32(1))
  s = structuredClone(s)
  s.players.forEach((p, i) => (p.hand = hands[i]))
  s.discard = [top]
  s.activeSuit = top.suit
  s.deck = deck
  s.turn = 0
  s.direction = 1
  s.pendingDraw = 0
  s.hasDrawn = false
  s.drawnCardId = null
  return s
}
const filler = (n: number): Card[] => Array.from({ length: n }, () => c('wave', 1))

// ---------- bulk simulation ----------
let games = 0
let totalActions = 0
let maxActions = 0
let catches = 0
const GAMES = Math.max(60, Math.floor(Number(process.argv[2])) || 3600)
for (let g = 0; g < GAMES; g++) {
  const n = 2 + (g % 5)
  const rng = mulberry32(1000 + g)
  // Every combination of house rules gets played.
  const rules: HouseRules = { stacking: g % 2 === 0, drawToMatch: g % 3 === 0, handSize: HAND_SIZES[g % 7 % 3], hints: g % 2 === 1, target: 0, turnSeconds: 0 }
  let s = newGame(n, rng, rules)
  invariants(s, `g${g} start`)
  check(s.players.every((p) => p.hand.length === rules.handSize), `g${g}: dealt ${rules.handSize}`)
  let actions = 0
  while (s.phase === 'playing' && actions < 5000) {
    // Sometimes another player catches someone who forgot to say "Last card".
    if (s.uncalled && rng() < 0.5) {
      const catcher = s.players.find((p) => p.id !== s.uncalled) as GameState['players'][number]
      const slowId = s.uncalled
      const had = (s.players.find((p) => p.id === slowId) as GameState['players'][number]).hand.length
      const r = applyAction(s, catcher.id, { type: 'catch' }, rng)
      check(!r.error, `g${g} catch rejected: ${r.error}`)
      s = r.state
      catches += 1
      const now = (s.players.find((p) => p.id === slowId) as GameState['players'][number]).hand.length
      check(s.uncalled === null && now >= had && now <= had + 2, `g${g}: catch drew ${now - had}`)
      invariants(s, `g${g} catch`)
    }
    const pid = s.players[s.turn].id
    const act = chooseBotAction(s, pid, 0.3, rng)
    const before = s.turn
    const beforeId = pid
    const r = applyAction(s, pid, act, rng)
    check(!r.error, `g${g} bot action rejected: ${r.error} ${JSON.stringify(act)}`)
    if (r.error) break
    if (!rules.stacking && act.type === 'play') check(s.pendingDraw === 0, `g${g}: played onto a +2 with stacking off`)
    if (rules.drawToMatch && act.type === 'draw' && s.pendingDraw === 0) {
      const d = r.state
      const last = d.players[d.turn].hand.find((x) => x.id === d.drawnCardId)
      check(!last || d.deck.length + d.discard.length === 1 || toView(d, pid, { roomCode: 'ABCD', hostPlayerId: 'p0' }).hand.some((h) => h.playable), `g${g}: draw-to-match stopped on an unplayable card with cards left`)
    }
    s = r.state
    if (act.type === 'call') check(s.turn === before && s.players[s.turn].id === beforeId, `g${g}: call moved the turn`)
    actions += 1
    invariants(s, `g${g} a${actions}`)
  }
  check(s.phase === 'roundOver' && s.winnerId !== null, `g${g} (n=${n}) no winner in ${actions} actions`)
  games += 1
  totalActions += actions
  maxActions = Math.max(maxActions, actions)
}
console.log(`simulated ${games} games, ${totalActions} actions, longest ${maxActions}, ${catches} catches`)
check(catches > GAMES / 40, 'simulation exercised catches')

// ---------- unit assertions ----------
const rng = mulberry32(42)
{
  check(buildDeck().length === 94, 'deck is 94 cards')
  // illegal moves
  const hand0 = [c('sun', 5), c('moon', 3), c(null, 'wild')]
  let s = fixture([hand0, filler(3), filler(3)], c('sun', 2), filler(10))
  const sunFive = hand0[0], moonThree = hand0[1], wild = hand0[2]
  check(!!applyAction(s, 'p1', { type: 'draw' }, rng).error, 'wrong turn rejected')
  check(!!applyAction(s, 'p0', { type: 'play', cardId: 'nope' }, rng).error, 'card not in hand rejected')
  check(!!applyAction(s, 'p0', { type: 'play', cardId: moonThree.id }, rng).error, 'unplayable rejected')
  check(!!applyAction(s, 'p0', { type: 'play', cardId: wild.id }, rng).error, 'wild without suit rejected')
  check(!!applyAction(s, 'p0', { type: 'play', cardId: wild.id, suit: 'bogus' as never }, rng).error, 'wild with bad suit rejected')
  check(!!applyAction(s, 'p0', { type: 'pass' }, rng).error, 'pass before draw rejected')
  const before = JSON.stringify(s)
  applyAction(s, 'p0', { type: 'play', cardId: sunFive.id }, rng)
  check(JSON.stringify(s) === before, 'input state not mutated')
  s = must(s, 'p0', { type: 'draw' }, rng)
  check(!!applyAction(s, 'p0', { type: 'draw' }, rng).error, 'second draw rejected')
  const drawn = s.players[0].hand.find((x) => x.id === s.drawnCardId) as Card
  const other = s.players[0].hand.find((x) => x.id !== drawn.id && x.suit === 'sun') as Card
  check(!!applyAction(s, 'p0', { type: 'play', cardId: other.id }, rng).error, 'after draw only drawn card playable')
  s = must(s, 'p0', { type: 'pass' }, rng)
  check(s.turn === 1 && !s.hasDrawn, 'pass advances turn')
}
{
  // +2 stacking: p0 plays +2, p1 stacks +2, p2 must draw 4 and is skipped (turn goes to p0).
  const s0 = fixture(
    [[c('sun', 'plus2'), c('sun', 7)], [c('moon', 'plus2'), c('moon', 1)], filler(3)],
    c('sun', 3),
    filler(20),
  )
  let s = must(s0, 'p0', { type: 'play', cardId: s0.players[0].hand[0].id }, rng)
  check(s.pendingDraw === 2 && s.turn === 1, '+2 pending 2')
  check(!!applyAction(s, 'p1', { type: 'play', cardId: s.players[1].hand[1].id }, rng).error, 'non-plus2 rejected while pending')
  s = must(s, 'p1', { type: 'play', cardId: s.players[1].hand[0].id }, rng)
  check(s.pendingDraw === 4 && s.turn === 2, '+2 stacked to 4')
  const v = toView(s, 'p2', { roomCode: 'ABCD', hostPlayerId: 'p0' })
  check(v.hand.every((h) => !h.playable) && v.canDraw, 'view: nothing playable, can draw under pending')
  s = must(s, 'p2', { type: 'draw' }, rng)
  check(s.players[2].hand.length === 7 && s.pendingDraw === 0 && s.turn === 0, 'third player draws 4 and is skipped')
}
{
  // turn with 2 players acts like skip; with 3 reverses
  const s0 = fixture([[c('sun', 'turn'), c('sun', 7)], filler(3)], c('sun', 3), filler(5))
  const s = must(s0, 'p0', { type: 'play', cardId: s0.players[0].hand[0].id }, rng)
  check(s.turn === 0, 'turn w/ 2 players: same player again')
  const t0 = fixture([[c('sun', 'turn'), c('sun', 7)], filler(3), filler(3)], c('sun', 3), filler(5))
  const t = must(t0, 'p0', { type: 'play', cardId: t0.players[0].hand[0].id }, rng)
  check(t.direction === -1 && t.turn === 2, 'turn w/ 3 players reverses')
  const k0 = fixture([[c('sun', 'skip'), c('sun', 7)], filler(3), filler(3)], c('sun', 3), filler(5))
  const k = must(k0, 'p0', { type: 'play', cardId: k0.players[0].hand[0].id }, rng)
  check(k.turn === 2, 'skip jumps a player')
}
{
  // storm
  const s0 = fixture([[c(null, 'storm'), c('sun', 7)], filler(3), filler(3), filler(2)], c('sun', 3), filler(10))
  const s = must(s0, 'p0', { type: 'play', cardId: s0.players[0].hand[0].id, suit: 'star' }, rng)
  check(s.players[1].hand.length === 4 && s.players[2].hand.length === 4 && s.players[3].hand.length === 3, 'storm: others +1')
  check(s.players[0].hand.length === 1 && s.activeSuit === 'star' && s.turn === 1, 'storm: suit set, turn advances')
  check(s.uncalled === 'p0', 'storm down to one card without calling: can be caught')
}
{
  // Last card: call first, then play. Nobody can catch.
  const mk = () => fixture([[c('sun', 4), c('sun', 7)], filler(3), filler(3)], c('sun', 3), filler(10))
  let s = mk()
  check(!!applyAction(s, 'p1', { type: 'call' }, rng).error, 'call rejected when not your turn')
  check(!!applyAction(s, 'p1', { type: 'catch' }, rng).error, 'catch rejected when nobody forgot')
  let v = toView(s, 'p0', { roomCode: 'ABCD', hostPlayerId: 'p0' })
  check(v.canCall && v.catchId === null, 'view: can call with two cards on your turn')
  s = must(s, 'p0', { type: 'call' }, rng)
  check(s.declared === 'p0' && !!applyAction(s, 'p0', { type: 'call' }, rng).error, 'call is once only')
  s = must(s, 'p0', { type: 'play', cardId: s.players[0].hand[0].id }, rng)
  check(s.uncalled === null && s.declared === null && s.turn === 1, 'called player is safe')
  check(s.log.some((l) => l.includes('is on their last card!')), 'last card announced')
  check(!!applyAction(s, 'p1', { type: 'catch' }, rng).error, 'cannot catch a player who called')

  // Forget to call: caught, draws 2.
  s = mk()
  s = must(s, 'p0', { type: 'play', cardId: s.players[0].hand[0].id }, rng)
  check(s.uncalled === 'p0', 'forgot to call')
  v = toView(s, 'p2', { roomCode: 'ABCD', hostPlayerId: 'p0' })
  check(v.catchId === 'p0' && !v.canCall, 'view: others can catch')
  v = toView(s, 'p0', { roomCode: 'ABCD', hostPlayerId: 'p0' })
  check(v.canCall && v.catchId === null, 'view: slow player can still call')
  check(!!applyAction(s, 'p0', { type: 'catch' }, rng).error, 'cannot catch yourself')
  const caught = must(s, 'p2', { type: 'catch' }, rng)
  check(caught.players[0].hand.length === 3 && caught.uncalled === null && caught.turn === 1, 'caught player draws 2, turn unchanged')
  check(!!applyAction(caught, 'p1', { type: 'catch' }, rng).error, 'only one catch')

  // Forget, then call late before anyone catches.
  const late = must(s, 'p0', { type: 'call' }, rng)
  check(late.uncalled === null && late.players[0].hand.length === 1, 'late call saves you')
  check(!!applyAction(late, 'p2', { type: 'catch' }, rng).error, 'no catch after late call')

  // The window closes when the next player acts.
  const moved = must(s, 'p1', { type: 'draw' }, rng)
  check(moved.uncalled === null && !!applyAction(moved, 'p2', { type: 'catch' }, rng).error, 'window closes on next action')

  // Two players: after a Skip the turn comes straight back. You must call before playing on.
  let two = fixture([[c('sun', 'skip'), c('sun', 7)], filler(3)], c('sun', 3), filler(10))
  check(!applyAction(fixture([[c('sun', 1), c('sun', 2)], filler(3)], c('sun', 3), filler(5)), 'p0', { type: 'call' }, rng).error, 'early call ok with a playable card')
  check(!!applyAction(fixture([[c('moon', 4), c('star', 7)], filler(3)], c('sun', 3), filler(5)), 'p0', { type: 'call' }, rng).error, 'early call rejected with nothing playable')
  two = must(two, 'p0', { type: 'play', cardId: two.players[0].hand[0].id }, rng)
  check(two.turn === 0 && two.uncalled === 'p0', 'skip with two players: same player, still uncalled')
  check(!!applyAction(two, 'p0', { type: 'play', cardId: two.players[0].hand[0].id }, rng).error, 'cannot win without calling')
  check(!!applyAction(two, 'p0', { type: 'draw' }, rng).error, 'cannot draw without calling')
  const tv = toView(two, 'p0', { roomCode: 'ABCD', hostPlayerId: 'p0' })
  check(tv.canCall && !tv.canDraw && tv.hand.every((h) => !h.playable), 'view: must call first')
  check(chooseBotAction(two, 'p0').type === 'call', 'bot owns up when the turn comes back')
  const twoCaught = must(two, 'p1', { type: 'catch' }, rng)
  check(twoCaught.players[0].hand.length === 3 && twoCaught.turn === 0, 'caught on own turn draws 2')
  two = must(two, 'p0', { type: 'call' }, rng)
  two = must(two, 'p0', { type: 'play', cardId: two.players[0].hand[0].id }, rng)
  check(two.phase === 'roundOver' && two.uncalled === null, 'wins after calling')

  // Calling does not survive into the next turn.
  let d = fixture([[c('moon', 4), c('sun', 7)], filler(3)], c('sun', 3), filler(10))
  d = must(d, 'p0', { type: 'call' }, rng)
  d = must(d, 'p0', { type: 'draw' }, rng)
  d = must(d, 'p0', { type: 'pass' }, rng)
  check(d.declared === null, 'call cleared at end of turn')
}
{
  // win ends round, wins counted
  const s0 = fixture([[c('sun', 4)], filler(3)], c('sun', 3), filler(5))
  const s = must(s0, 'p0', { type: 'play', cardId: s0.players[0].hand[0].id }, rng)
  check(s.phase === 'roundOver' && s.winnerId === 'p0' && s.players[0].wins === 1, 'win handling')
  const s2 = startRound(s, rng)
  check(s2.phase === 'playing' && s2.round === 2 && s2.turn === 1 && s2.players[0].wins === 1, 'next round rotates start, keeps wins')
}
{
  // reshuffle path: empty deck, 5 cards in discard
  const d = [c('sun', 1), c('sun', 2), c('sun', 3), c('sun', 4)]
  const top = c('moon', 6)
  let s = fixture([[c('star', 2)], filler(2)], top, [])
  s = structuredClone(s)
  s.discard = [...d, top]
  s = must(s, 'p0', { type: 'draw' }, rng)
  check(s.players[0].hand.length === 2 && s.discard.length === 1 && s.discard[0].id === top.id && s.deck.length === 3, 'reshuffle keeps top, refills deck')
  // truly empty: draws nothing, still carries on
  let e = fixture([[c('star', 2)], filler(2)], top, [])
  e = must(e, 'p0', { type: 'draw' }, rng)
  check(e.players[0].hand.length === 1 && e.hasDrawn && e.drawnCardId === null, 'empty deck draw gives nothing')
  e = must(e, 'p0', { type: 'pass' }, rng)
  check(e.turn === 1, 'can pass after empty draw')
}
{
  // view never leaks
  const s = newGame(4, mulberry32(7))
  const v = toView(s, 'p1', { roomCode: 'ABCD', hostPlayerId: 'p0' })
  const json = JSON.stringify(v)
  const mine = new Set(s.players[1].hand.map((x) => x.id))
  const forbidden = [...s.deck, ...s.players.filter((p) => p.id !== 'p1').flatMap((p) => p.hand)]
  check(forbidden.every((x) => !json.includes(`"${x.id}"`) || mine.has(x.id)), 'view leaks no foreign card ids')
  check(!('deck' in v) && v.deckCount === s.deck.length, 'view exposes only deck count')
  check(v.hand.length === 7 && !v.youAreHost, 'view hand ok')
}

{
  // house rules
  check(normalizeRules(undefined).handSize === 7 && normalizeRules({ handSize: 9, stacking: 'x' }).stacking === true, 'bad rules fall back to defaults')
  const lobby = addPlayer(addPlayer(createLobby(), 'p0', 'P0', false), 'p1', 'P1', false)
  const ten = startRound(setRules(lobby, { ...DEFAULT_RULES, stacking: false, drawToMatch: true, handSize: 10 }), mulberry32(3))
  check(ten.players.every((p) => p.hand.length === 10), 'hand size 10 dealt')
  check(setRules(ten, DEFAULT_RULES) === ten, 'rules locked during a round')
  check(normalizeRules({}).hints === true && normalizeRules({ hints: false }).hints === false, 'hints default on, and can be turned off')
  check(setRules(lobby, { ...DEFAULT_RULES, hints: false }).rules.hints === false, 'turning hints off is a real change')

  // stacking off: a +2 cannot be answered
  let s = fixture([[c('sun', 'plus2'), c('sun', 7), c('sun', 6)], [c('moon', 'plus2'), c('moon', 1)], filler(3)], c('sun', 3), filler(20))
  s.rules = { ...DEFAULT_RULES, stacking: false }
  s = must(s, 'p0', { type: 'play', cardId: s.players[0].hand[0].id }, rng)
  check(!!applyAction(s, 'p1', { type: 'play', cardId: s.players[1].hand[0].id }, rng).error, 'stacking off: +2 on +2 rejected')
  s = must(s, 'p1', { type: 'draw' }, rng)
  check(s.players[1].hand.length === 4 && s.turn === 2 && s.pendingDraw === 0, 'stacking off: draw 2 and lose the turn')

  // draw until a card fits: skips two misfits, stops on the first card that fits
  const fit = c('sun', 8)
  let d = fixture([[c('moon', 4)], filler(3)], c('sun', 3), [c('star', 1), fit, c('wave', 5), c('star', 6)])
  d.rules = { ...DEFAULT_RULES, drawToMatch: true }
  d = must(d, 'p0', { type: 'draw' }, rng)
  check(d.players[0].hand.length === 4 && d.drawnCardId === fit.id && d.deck.length === 1, 'draw-to-match stops on the first card that fits')
  check(!!applyAction(d, 'p0', { type: 'draw' }, rng).error, 'draw-to-match: one draw action per turn')
  d = must(d, 'p0', { type: 'play', cardId: fit.id }, rng)
  check(d.turn === 1, 'draw-to-match: drawn card played')
  // nothing in the deck fits: takes everything, then may pass
  let e = fixture([[c('moon', 4)], filler(3)], c('sun', 3), [c('star', 1), c('wave', 5)])
  e.rules = { ...DEFAULT_RULES, drawToMatch: true }
  e = must(e, 'p0', { type: 'draw' }, rng)
  check(e.players[0].hand.length === 3 && e.deck.length === 0, 'draw-to-match empties the deck when nothing fits')
  e = must(e, 'p0', { type: 'pass' }, rng)
  check(e.turn === 1, 'draw-to-match: pass after an empty deck')
}

{
  // points: the winner takes what is left in the other hands
  const last = c('sun', 4)
  let s = fixture([[last], [c('moon', 7), c('star', 'skip'), c(null, 'wild')], [c('wave', 1)]], c('sun', 3), filler(10))
  s = must(s, 'p0', { type: 'play', cardId: last.id }, rng)
  check(s.phase === 'roundOver' && s.roundPoints === 38 && s.players[0].score === 38, `round points 7+10+20+1, got ${s.roundPoints}`)
  check(s.handPoints.p1 === 37 && s.handPoints.p2 === 1 && s.handPoints.p0 === 0, 'points left in each hand recorded')
  check(cardPoints(c('sun', 8)) === 8 && cardPoints(c('sun', 'plus2')) === 10 && cardPoints(c(null, 'storm')) === 20, 'card values')
  const v = toView(s, 'p1', { roomCode: 'ABCD', hostPlayerId: 'p0' })
  check(v.players[1].left === 37 && v.players[0].score === 38 && v.roundPoints === 38 && v.matchWinnerId === null, 'view carries the scores')
  check(s.matchWinnerId === null, 'no target: the game never ends')

  // a target ends the game, and the next start is a fresh game
  const l2 = c('sun', 4)
  let t = fixture([[l2], [c(null, 'wild'), c(null, 'storm'), c(null, 'wild')], filler(2)], c('sun', 3), filler(10))
  t.rules = { ...DEFAULT_RULES, target: 100 }
  t.players[0].score = 50
  t = must(t, 'p0', { type: 'play', cardId: l2.id }, rng)
  check(t.players[0].score === 112 && t.matchWinnerId === 'p0', 'reaching the target wins the game')
  const fresh = startRound(t, mulberry32(5))
  check(fresh.round === 1 && fresh.matchWinnerId === null && fresh.players.every((p) => p.score === 0 && p.wins === 0), 'a new game resets scores and rounds')
  const under = fixture([[c('sun', 4)], [c('wave', 2)]], c('sun', 3), filler(10))
  under.rules = { ...DEFAULT_RULES, target: 100 }
  const u2 = must(under, 'p0', { type: 'play', cardId: under.players[0].hand[0].id }, rng)
  check(u2.matchWinnerId === null && startRound(u2, mulberry32(5)).players[0].score === 2, 'below the target the scores carry into the next round')

  // turn timer
  let a = fixture([[c('sun', 4), c('moon', 2)], filler(3), filler(3)], c('sun', 3), filler(10))
  const before = a.turnCount
  a = timeoutTurn(a, rng)
  check(a.turn === 1 && a.players[0].hand.length === 3 && a.turnCount === before + 1, 'timeout: draw one and lose the turn')
  let b = fixture([[c('sun', 'plus2'), c('sun', 1), c('sun', 2)], [c('moon', 'plus2'), c('moon', 1)], filler(3)], c('sun', 3), filler(10))
  b = must(b, 'p0', { type: 'play', cardId: b.players[0].hand[0].id }, rng)
  b = timeoutTurn(b, rng)
  check(b.turn === 2 && b.players[1].hand.length === 4 && b.pendingDraw === 0, 'timeout on a +2: takes the pile')
  let d = fixture([[c('moon', 4), c('moon', 5)], filler(3)], c('sun', 3), filler(10))
  d = must(d, 'p0', { type: 'draw' }, rng)
  d = timeoutTurn(d, rng)
  check(d.turn === 1 && d.players[0].hand.length === 3, 'timeout after drawing: passes')
  let e = fixture([[c('sun', 4), c('sun', 5)], filler(3)], c('sun', 3), filler(10))
  e = must(e, 'p0', { type: 'play', cardId: e.players[0].hand[0].id }, rng) // forgot to call
  e = must(e, 'p1', { type: 'draw' }, rng)
  e = must(e, 'p1', { type: 'pass' }, rng)
  check(e.turn === 0, 'back to the player on one card')
  const over = timeoutTurn(e, rng)
  check(over.phase === 'playing' && over.turn === 1 && over.players[0].hand.length === 2, 'timeout on a last card: draws and passes')
  check(timeoutTurn(u2, rng) === u2, 'no timeout outside a round')
  for (let g = 0; g < 200; g++) {
    // timeouts never break the deck
    const r = mulberry32(9000 + g)
    let x = newGame(2 + (g % 5), r, { ...DEFAULT_RULES, drawToMatch: g % 2 === 0, stacking: g % 3 === 0 })
    for (let i = 0; i < 400 && x.phase === 'playing'; i++) {
      x = r() < 0.3 ? timeoutTurn(x, r) : applyAction(x, x.players[x.turn].id, chooseBotAction(x, x.players[x.turn].id, 0.2, r), r).state
      invariants(x, `timeout sim g${g} step${i}`)
    }
  }

  // a seat can be handed to a new id
  let h = fixture([[c('sun', 4), c('sun', 5)], filler(3)], c('sun', 3), filler(10))
  h = must(h, 'p0', { type: 'play', cardId: h.players[0].hand[0].id }, rng)
  check(h.uncalled === 'p0', 'p0 can be caught')
  const moved = reseat(h, 'p0', 'newid00000')
  check(moved.players[0].id === 'newid00000' && moved.uncalled === 'newid00000' && moved.players[0].hand.length === 1, 'reseat keeps the hand and the open call')
  check(reseat(h, 'p0', 'p1') === h && reseat(h, 'nobody', 'x') === h, 'reseat refuses a taken id or an unknown seat')

  // old saves
  const old = structuredClone(h) as unknown as Record<string, unknown>
  delete old.turnCount
  delete old.handPoints
  delete old.matchWinnerId
  for (const p of old.players as Array<Record<string, unknown>>) delete p.score
  const fixed = normalizeState(old as unknown as GameState)
  check(fixed.turnCount === 0 && fixed.matchWinnerId === null && fixed.players.every((p) => p.score === 0) && fixed.rules.target === 0 && fixed.rules.turnSeconds === 0, 'old saves are filled in')
}

if (failures > 0) {
  console.error(`${failures} failure(s)`)
  process.exit(1)
}
console.log('all rule checks passed')
