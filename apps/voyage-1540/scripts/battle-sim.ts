/**
 * Battle and duel rules check. Run from the app folder:  node scripts/battle-sim.ts
 *
 * Plays seeded battles and duels with the computer on both sides and fails (non-zero exit) if any
 * rule breaks: an exception, a fight that does not end, negative crew or hull, a replay that differs,
 * or preview odds that are more than 3 points away from what actually happened.
 * Then prints win rates so balance can be read off.
 */
import { GUNS, SHIPS } from '../src/data/ships.ts';
import type { ShipDef } from '../src/data/types.ts';
import {
  BOARD_W, ISLAND, SHALLOW, act, answerDuel, battleReport, cellOf, challengeBlock, createBattle, inBoard, preview, settleDuel, shipSpec,
  type BattleState, type Difficulty, type Doctrine, type FleetSpec, type Order, type OrderKind, type OrderPreview, type ShipSpec, type Side,
} from '../src/sim/battle.ts';
import { AI_TRAITS, aiStats, answerOffer, chooseOrder, duelCard } from '../src/sim/battleAi.ts';
import {
  CARDS, DUEL_HP, DUEL_MAX_ROUNDS, DUEL_RULES, beats, chooseCard, createDuel, damageOf, duelWinChance, playRound, previewExchange, solvedOdds, yieldDuel,
  type Card, type DuelState, type DuelistSpec, type Seat,
} from '../src/sim/duel.ts';
import { int, type RngState } from '../src/sim/rng.ts';

/** Own assert, so the script type-checks without Node's type package. A failure throws, and Node exits non-zero. */
function assert(ok: unknown, message = 'assertion failed'): asserts ok {
  if (!ok) throw new Error(message);
}
function assertEqual(a: unknown, b: unknown, message = 'values differ') {
  if (a !== b && JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${message}: ${JSON.stringify(a)?.slice(0, 80)} is not ${JSON.stringify(b)?.slice(0, 80)}`);
}

const started = Date.now();
const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
const pad = (s: string | number, n: number) => String(s).padStart(n);
const LEVELS: Difficulty[] = ['easy', 'normal', 'hard'];
const TOLERANCE = 0.03;

// ---------------------------------------------------------------------------------------------
// Calibration: every prediction the preview makes is paired with what then happened.
// ---------------------------------------------------------------------------------------------

class Calibration {
  rows = new Map<string, { n: number; pred: number; obs: number; buckets: { n: number; pred: number; obs: number }[] }>();
  add(key: string, predicted: number, happened: boolean) {
    let row = this.rows.get(key);
    if (!row) { row = { n: 0, pred: 0, obs: 0, buckets: Array.from({ length: 10 }, () => ({ n: 0, pred: 0, obs: 0 })) }; this.rows.set(key, row); }
    const bk = row.buckets[Math.min(9, Math.floor(predicted * 10))];
    row.n++; row.pred += predicted; row.obs += happened ? 1 : 0;
    bk.n++; bk.pred += predicted; bk.obs += happened ? 1 : 0;
  }
  /** Print each line and assert the gap. Thin samples are printed but not asserted (their noise alone exceeds 3 points). */
  report(title: string, minOverall: number, minBucket: number) {
    console.log(`\n${title}`);
    console.log('  what            samples  predicted  observed    gap   worst 10%-band gap (bands with enough samples)');
    for (const [key, row] of [...this.rows].sort()) {
      const p = row.pred / row.n, o = row.obs / row.n;
      let worst = 0, checked = 0;
      for (const bk of row.buckets) {
        if (bk.n < minBucket) continue;
        checked++;
        worst = Math.max(worst, Math.abs(bk.pred / bk.n - bk.obs / bk.n));
      }
      const asserted = row.n >= minOverall;
      console.log(`  ${key.padEnd(14)} ${pad(row.n, 8)}  ${pad(pct(p), 9)}  ${pad(pct(o), 8)}  ${pad((Math.abs(p - o) * 100).toFixed(2), 5)}   ${checked ? `${(worst * 100).toFixed(2)} over ${checked} bands` : 'no band large enough'}${asserted ? '' : '   (too few to assert)'}`);
      if (asserted) assert(Math.abs(p - o) <= TOLERANCE, `${key}: predicted ${pct(p)} but observed ${pct(o)}`);
      assert(worst <= TOLERANCE, `${key}: a probability band is off by ${(worst * 100).toFixed(2)} points`);
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Duels
// ---------------------------------------------------------------------------------------------

type Policy = (d: DuelState, seat: Seat, rng: RngState) => Card;
const highest = (d: DuelState, seat: Seat) => Math.max(...d.fighters[seat].hand) as Card;
const POLICIES: Record<string, Policy> = {
  random: (d, s, r) => d.fighters[s].hand[int(r, 0, d.fighters[s].hand.length - 1)],
  fastFirst: highest,
  heavyFirst: (d, s) => Math.min(...d.fighters[s].hand) as Card,
  // Bets that the other fighter leads with his fastest card, and plays the hardest-hitting answer to it.
  antiFast: (d, s) => {
    const theirs = highest(d, s === 0 ? 1 : 0), hand = [...d.fighters[s].hand].sort((a, b) => a - b);
    return hand.find((c) => beats(c, theirs)) ?? hand[hand.length - 1];
  },
  easy: (d, s, r) => chooseCard(d, s, 'easy', r),
  normal: (d, s, r) => chooseCard(d, s, 'normal', r),
  hard: (d, s, r) => chooseCard(d, s, 'hard', r),
};
const EVEN: DuelistSpec = { name: '甲', blade: 50, attack: 10, defence: 10 };
const duelCal = new Calibration();
const cardUse: Record<string, number[]> = {};
let duelsPlayed = 0, duelRounds = 0, duelDown = 0, duelPoints = 0, duelDraws = 0;

function runDuel(a: DuelistSpec, b: DuelistSpec, pa: Policy, pb: Policy, seed: number, tally?: string): DuelState {
  const d = createDuel(a, b, seed), rng: RngState = { s: seed * 31 + 7 };
  let guard = 0;
  while (!d.result) {
    assert(++guard <= DUEL_MAX_ROUNDS, 'a duel ran past its last round');
    const c0 = pa(d, 0, rng), c1 = pb(d, 1, rng);
    const pv = previewExchange(d, c0, c1), before = [d.fighters[0].hp, d.fighters[1].hp];
    const rec = playRound(d, c0, c1);
    assert(rec.damage >= 1, 'an exchange drew no blood: stalling would be possible');
    assertEqual(before[0] + before[1] - d.fighters[0].hp - d.fighters[1].hp, rec.damage, 'health changed by something other than the wound');
    assertEqual(rec.damage, pv.damage[rec.winner], 'the wound differs from the preview');
    assert(d.fighters[0].hp >= 0 && d.fighters[1].hp >= 0, 'negative health in a duel');
    assert(d.fighters[0].hand.length === d.fighters[1].hand.length && d.fighters[0].hand.length >= 2, 'hands out of step');
    if (pv.clash) duelCal.add(`clash ${pct(pv.odds)}`, pv.odds, rec.winner === 0);
    else assertEqual(rec.winner, pv.odds === 1 ? 0 : 1, 'a certain exchange went the other way');
    if (tally) { (cardUse[tally] ??= [0, 0, 0, 0, 0, 0])[c0]++; cardUse[tally][c1]++; }
  }
  const r = d.result;
  assert(r.rounds <= DUEL_MAX_ROUNDS);
  assert(r.winner === null ? r.bladeXp[0] === 0 && r.bladeXp[1] === 0 : r.bladeXp[r.winner === 0 ? 1 : 0] === 0, 'a loser or a drawn fighter earned experience');
  duelsPlayed++; duelRounds += r.rounds;
  if (r.reason === 'down') duelDown++; else if (r.reason === 'points') duelPoints++; else duelDraws++;
  return d;
}

function duelSection() {
  const length = [...DUEL_RULES].length;
  console.log(`Duel rules text: ${length} characters (limit 120)`);
  console.log(`  ${DUEL_RULES}`);
  assert(length < 120, 'the duel rules no longer fit in 120 characters');

  // The table of which card wins, straight from the rule functions.
  console.log('\nCard against card (row plays against column; number = wound dealt by the winner at equal gear, c = clash)');
  console.log(`      ${CARDS.map((c) => pad(c, 5)).join('')}`);
  for (const a of CARDS) console.log(`  ${a}   ${CARDS.map((b) => pad(a === b ? 'c' : beats(a, b) ? `+${damageOf(EVEN, EVEN, a)}` : `-${damageOf(EVEN, EVEN, b)}`, 5)).join('')}`);
  for (const a of CARDS) {
    assert(CARDS.some((b) => beats(a, b)), `card ${a} beats nothing`);
    assert(CARDS.some((b) => beats(b, a)), `card ${a} loses to nothing`);
  }

  const names = Object.keys(POLICIES), PER_CELL = 400;
  const win: Record<string, Record<string, number>> = {};
  let seed = 1000;
  for (const a of names) {
    win[a] = {};
    for (const b of names) {
      let score = 0;
      for (let i = 0; i < PER_CELL; i++) {
        const d = runDuel(EVEN, { ...EVEN, name: '乙' }, POLICIES[a], POLICIES[b], seed++, a === 'hard' && b === 'hard' ? 'hard' : undefined);
        score += d.result!.winner === 0 ? 1 : d.result!.winner === null ? 0.5 : 0;
      }
      win[a][b] = score / PER_CELL;
    }
  }
  console.log(`\nDuel strategies, equal fighters, ${PER_CELL} duels a cell (row's win rate against column; a draw counts half)`);
  console.log(`  ${''.padEnd(11)}${names.map((n) => pad(n, 11)).join('')}   worst`);
  for (const a of names) {
    const worst = Math.min(...names.filter((b) => b !== a).map((b) => win[a][b]));
    console.log(`  ${a.padEnd(11)}${names.map((b) => pad(pct(win[a][b]), 11)).join('')}  ${pad(pct(worst), 6)}`);
    // No fixed line of play may beat every other: each needs at least one opponent it cannot beat clearly.
    // hard is left out of this one on purpose. It is the solved mix of all five cards, so nothing beats it,
    // and the checks below hold it to "never loses", which is the most any strategy can be.
    if (a !== 'hard') assert(worst <= 0.55, `${a} beats every other strategy (worst match-up ${pct(worst)})`);
  }
  // The hard duellist must hold its own from either seat against every other way of playing listed here.
  for (const b of names) {
    assert(win.hard[b] >= 0.45, `${b} beats the hard duellist (${pct(1 - win.hard[b])}) when hard sits in seat 0`);
    assert(win[b].hard <= 0.55, `${b} beats the hard duellist (${pct(win[b].hard)}) when hard sits in seat 1`);
  }
  for (const level of ['easy', 'normal'] as const) {
    const best = names.filter((n) => n !== 'hard' && n !== level).sort((x, y) => win[y][level] - win[x][level])[0];
    console.log(`  ${level} can be read: ${best} beats it ${pct(win[best][level])} of the time.`);
  }
  const use = cardUse.hard, total = use.reduce((x, y) => x + y, 0);
  console.log(`  Cards played by hard against hard: ${CARDS.map((c) => `${c}: ${pct(use[c] / total)}`).join('  ')}`);
  for (const c of CARDS) assert(use[c] / total > 0.05 && use[c] / total < 0.4, `card ${c} is ${pct(use[c] / total)} of hard play`);

  console.log('\nDoes gear and skill matter? (hard against hard, 600 duels each; "solved" is the exact value of the game, "quick" the estimate the battle AI uses)');
  console.log('  seat 0 has           won   solved   quick');
  for (const [label, extra] of [['equal', {}], ['blade +10', { blade: 60 }], ['blade +20', { blade: 70 }], ['blade +40', { blade: 90 }], ['weapon +5', { attack: 15 }], ['weapon +10', { attack: 20 }],
    ['armour +10', { defence: 20 }], ['weapon +20', { attack: 30 }], ['blade -20, weapon +10', { blade: 30, attack: 20 }]] as const) {
    const a = { ...EVEN, ...extra }, b = { ...EVEN, name: '乙' };
    let score = 0;
    for (let i = 0; i < 600; i++) { const d = runDuel(a, b, POLICIES.hard, POLICIES.hard, seed++); score += d.result!.winner === 0 ? 1 : d.result!.winner === null ? 0.5 : 0; }
    const exact = solvedOdds(createDuel(a, b, 1));
    console.log(`  ${label.padEnd(22)}${pad(pct(score / 600), 6)}  ${pad(pct(exact), 6)}  ${pad(pct(duelWinChance(a, b)), 6)}`);
    assert(Math.abs(score / 600 - exact) < 0.07, `${label}: played ${pct(score / 600)} but the solved value is ${pct(exact)}`);
    if (label !== 'equal' && !label.includes('-')) assert(exact > 0.53, `${label} barely changes the odds`);
  }
  for (const [label, level] of [['easy', 'easy'], ['normal', 'normal']] as const) {
    let score = 0;
    for (let i = 0; i < 600; i++) { const d = runDuel(EVEN, { ...EVEN, name: '乙' }, POLICIES.hard, POLICIES[level], seed++); score += d.result!.winner === 0 ? 1 : d.result!.winner === null ? 0.5 : 0; }
    console.log(`  hard beats ${label.padEnd(7)} ${pct(score / 600)} of the time at equal gear`);
  }

  { // Same seed, same duel. Yielding pays nobody.
    const a = runDuel(EVEN, { ...EVEN, blade: 64 }, POLICIES.hard, POLICIES.normal, 4242), b = runDuel(EVEN, { ...EVEN, blade: 64 }, POLICIES.hard, POLICIES.normal, 4242);
    assertEqual(JSON.stringify(a), JSON.stringify(b), 'the same seed gave two different duels');
    const y = createDuel(EVEN, { ...EVEN, blade: 5 }, 9);
    playRound(y, 3, 4); yieldDuel(y, 1);
    assertEqual(y.result!.bladeXp, [0, 0], 'yielding handed out experience');
    const weak = runDuel({ ...EVEN, blade: 90, attack: 40 }, { ...EVEN, blade: 10 }, POLICIES.hard, POLICIES.random, 77);
    assert(weak.result!.bladeXp[0] === 0 || weak.result!.winner !== 0, 'beating a far weaker fighter still paid experience');
  }
  console.log(`\nDuels played: ${duelsPlayed}. Average ${(duelRounds / duelsPlayed).toFixed(1)} exchanges; ${pct(duelDown / duelsPlayed)} end with a fighter down, ${pct(duelPoints / duelsPlayed)} on remaining strength after ${DUEL_MAX_ROUNDS}, ${pct(duelDraws / duelsPlayed)} drawn. Health ${DUEL_HP}.`);
  assert(duelsPlayed >= 5000);
  duelCal.report('Clash odds shown before the exchange against clashes won by seat 0', 300, 300);
}

// ---------------------------------------------------------------------------------------------
// Battles
// ---------------------------------------------------------------------------------------------

const ARMED = SHIPS.filter((s) => s.maxGuns > 0);
const COMMANDERS: DuelistSpec[] = [
  { name: '老练的船长', blade: 55, attack: 12, defence: 10 },
  { name: '好勇的船长', blade: 75, attack: 16, defence: 6 },
  { name: '持重的船长', blade: 40, attack: 8, defence: 18 },
];

function specOf(def: ShipDef, uid: number, r: RngState, gunId?: string): ShipSpec {
  const gun = def.maxGuns > 0 ? (gunId ? GUNS.find((g) => g.id === gunId)! : GUNS[int(r, 0, GUNS.length - 1)]) : null;
  const crew = int(r, Math.ceil(def.minCrew * 1.3), def.maxCrew);
  return shipSpec({
    uid, def: def.id, name: `${def.name}${uid}`, hull: def.durability, maxHull: def.durability, crew, sick: 0, guns: def.maxGuns, gun: gun?.id ?? null,
    figurehead: null, water: 0, food: 0, fresh: 0, cargo: [{ good: 'rice', qty: 10, paid: 100 }], fouling: 0, captain: null,
  }, def, gun);
}
function randomShips(r: RngState, budget: number): ShipSpec[] {
  const picks: ShipDef[] = [];
  let left = budget;
  while (picks.length < 10) {
    const can = (picks.length === 0 ? ARMED : SHIPS).filter((s) => s.price <= left);
    if (can.length === 0) break;
    const d = can[int(r, 0, can.length - 1)];
    picks.push(d); left -= d.price;
  }
  if (picks.length === 0) picks.push(ARMED[0]);
  picks.sort((a, b) => b.price - a.price);
  return picks.map((d, i) => specOf(d, i + 1, r));
}
function fleet(name: string, ships: ShipSpec[], r: RngState, ai: Difficulty, doctrine: Doctrine = 'balanced'): FleetSpec {
  return {
    name, ships: ships.map((s) => ({ ...s, cargo: s.cargo.map((c) => ({ ...c })) })), commander: { ...COMMANDERS[int(r, 0, COMMANDERS.length - 1)] },
    sailing: int(r, 20, 80), gunnery: int(r, 20, 80), boarding: int(r, 20, 80), morale: int(r, 50, 90), doctrine, ai,
  };
}

const battleCal = new Calibration();
const orderUse: Record<string, number> = {};
const reasons: Record<string, number> = {};
let battlesPlayed = 0, roundsTotal = 0, ordersGiven = 0, duelsOffered = 0, duelsRefused = 0, duelsFought = 0, mapsWithIslands = 0, shipsSunk = 0, shipsTaken = 0, shipsFled = 0;
let hitsExpected = 0, hitsSeen = 0, gunsFired = 0, hullExpected = 0, hullSeen = 0;
const samples: { b: BattleState; shipId: number; order: Order; pv: OrderPreview }[] = [];
const sampleCount: Record<string, number> = {};

/** A light copy that act() can chew on: terrain and cargo lots are never mutated in place. */
function copy(b: BattleState): BattleState {
  return { ...b, rng: { ...b.rng }, aiRng: { ...b.aiRng }, wind: { ...b.wind }, ships: b.ships.map((s) => ({ ...s })), sides: [{ ...b.sides[0] }, { ...b.sides[1] }], log: [], offer: b.offer ? { ...b.offer } : null };
}

function checkState(b: BattleState) {
  const seen = new Set<number>();
  for (const s of b.ships) {
    assert(Number.isInteger(s.hull) && s.hull >= 0 && s.hull <= s.maxHull, `${s.name}: hull ${s.hull}`);
    assert(Number.isInteger(s.crew) && s.crew >= 0, `${s.name}: crew ${s.crew}`);
    assert(s.rigging >= 0 && s.rigging <= 100 && s.fire >= 0 && s.fire <= 3 && s.morale >= 0 && s.morale <= 100 && s.fatigue >= 0 && s.fatigue <= 100, `${s.name}: a gauge is out of range`);
    assert(s.prizeCrew >= 0);
    if (s.status !== 'afloat') continue;
    assert(s.hull > 0 && s.crew > 0, `${s.name} is afloat with hull ${s.hull} and crew ${s.crew}`);
    assert(inBoard(s.q, s.r), `${s.name} left the board`);
    const c = cellOf(s.q, s.r);
    assert(b.terrain[c] !== ISLAND && !(b.terrain[c] === SHALLOW && s.deepDraught), `${s.name} is on ground it cannot float on`);
    assert(!seen.has(c), `two ships share a hex`);
    seen.add(c);
  }
}

function record(b: BattleState, order: Order, pv: OrderPreview, before: { hull: number; crew: number } | null, resTag: string, hits: number, o: { hull: number; crew: number; ignite: boolean; selfHull: number }) {
  const odds = pv.odds!, t = 'target' in order ? b.ships[order.target] : null;
  const kind = order.kind;
  if (odds.anyHit !== undefined) battleCal.add(`${kind} any hit`, odds.anyHit, hits > 0);
  if (odds.sink !== undefined) battleCal.add(`${kind === 'ram' ? 'ram' : 'guns'} sinks`, odds.sink, t!.status === 'sunk');
  if (odds.ignite !== undefined) battleCal.add('fire ignites', odds.ignite, o.ignite);
  if (odds.ramHit !== undefined) battleCal.add('ram hits', odds.ramHit, resTag === 'ramHit');
  if (odds.grapple !== undefined) battleCal.add('board grapples', odds.grapple, resTag !== 'grappleFail');
  if (odds.capture !== undefined) battleCal.add('board captures', odds.capture, resTag === 'captured');
  if (odds.repulsed !== undefined) battleCal.add('board repulsed', odds.repulsed, resTag === 'repulsed' || resTag === 'wiped');
  if (odds.escape !== undefined) battleCal.add('withdraw', odds.escape, resTag === 'escaped');
  if (odds.perGun !== undefined) { gunsFired += pv.guns!; hitsExpected += pv.guns! * odds.perGun; hitsSeen += hits; }
  if (pv.target && before) {
    const dealt = Math.min(before.hull, o.hull);
    hullExpected += pv.target.hull.mean; hullSeen += dealt;
    assert(dealt >= pv.target.hull.min && dealt <= pv.target.hull.max, `${kind}: hull damage ${dealt} outside the previewed ${pv.target.hull.min}-${pv.target.hull.max}`);
    assert(o.crew >= pv.target.crew.min && o.crew <= pv.target.crew.max, `${kind}: crew loss outside the previewed range`);
  }
}

function runBattle(b: BattleState, strict = true): BattleState {
  let guard = 0;
  if (b.terrain.some((t) => t === ISLAND)) mapsWithIslands++;
  while (b.phase !== 'over') {
    assert(++guard <= b.maxRounds * 24 + 400, 'a battle did not end');
    if (b.phase === 'orders') {
      const snap = strict && ordersGiven % 37 === 0 ? JSON.stringify({ ...b, aiRng: 0 }) : '';
      const { shipId, order } = chooseOrder(b);
      const pv = preview(b, shipId, order);
      if (snap) assertEqual(JSON.stringify({ ...b, aiRng: 0 }), snap, 'choosing or previewing an order changed the battle');
      assert(pv.ok, `the AI chose an illegal order: ${pv.reason}`);
      const random = pv.outcomes!.length > 1;
      if (strict && random && (sampleCount[order.kind] ?? 0) < 12 && ordersGiven % 11 === 0) { sampleCount[order.kind] = (sampleCount[order.kind] ?? 0) + 1; samples.push({ b: copy(b), shipId, order, pv }); }
      const t = 'target' in order ? b.ships[order.target] : null, before = t ? { hull: t.hull, crew: t.crew } : null;
      const res = act(b, shipId, order);
      assert(res.ok, `act refused what preview allowed`);
      ordersGiven++; orderUse[order.kind] = (orderUse[order.kind] ?? 0) + 1;
      if (order.kind === 'challenge') duelsOffered++;
      if (strict) record(b, order, pv, before, res.outcome.tag, res.outcome.hits, res.outcome);
    } else if (b.phase === 'duelOffer') {
      const a = answerOffer(b);
      const e = answerDuel(b, a.accept, a.reason)[0];
      if (!a.accept) { duelsRefused++; assert(e.kind === 'duelRefused' && e.text.includes('“') && e.text.length > 12, 'a refusal came back without its reason'); }
    } else if (b.phase === 'duel') {
      const d = b.duel!;
      let n = 0;
      while (!d.result) { assert(++n <= DUEL_MAX_ROUNDS); playRound(d, duelCard(b, 0), duelCard(b, 1)); }
      duelsFought++;
      settleDuel(b);
    }
    checkState(b);
    assert(b.round <= b.maxRounds, 'the round counter passed nightfall');
  }
  const res = b.result!;
  battlesPlayed++; roundsTotal += res.rounds; reasons[res.reason] = (reasons[res.reason] ?? 0) + 1;
  for (const s of b.ships) { if (s.status === 'sunk') shipsSunk++; else if (s.status === 'captured') shipsTaken++; else if (s.status === 'escaped') shipsFled++; }
  const rep = battleReport(b);
  for (const sd of [0, 1] as Side[]) {
    for (const p of rep.sides[sd].prizes) assert(p.prizeCrew > 0 && p.cargo.length > 0, 'a prize came without a crew or lost its cargo');
    for (const s of rep.sides[sd].ships) assert(s.crewLost >= 0 || s.status === 'afloat', 'a ship gained crew from nowhere');
  }
  return b;
}

interface Tally { a: number; b: number; draw: number; n: number }
const tally = (): Tally => ({ a: 0, b: 0, draw: 0, n: 0 });
const note = (t: Tally, winner: Side | null, aSide: Side) => { t.n++; if (winner === null) t.draw++; else if (winner === aSide) t.a++; else t.b++; };
const share = (t: Tally) => (t.a + t.draw / 2) / t.n;

let battleSeed = 50_000;
/** One mirrored battle: both sides get the same ships, officers and morale; only the named difference varies. */
function mirrored(mk: (side: Side, ships: ShipSpec[], r: RngState) => FleetSpec, swap: boolean): Side | null {
  const seed = battleSeed++, r: RngState = { s: seed * 7919 };
  const ships = randomShips(r, int(r, 6000, 70000));
  const base = fleet('', ships, r, 'normal');
  const mkSide = (sd: Side) => ({ ...base, ...mk(sd, ships, { s: seed }), name: sd === 0 ? '西队' : '东队' });
  const f0 = mkSide(swap ? 1 : 0), f1 = mkSide(swap ? 0 : 1);
  f0.name = '西队'; f1.name = '东队';
  for (const f of [f0, f1]) { f.sailing = base.sailing; f.gunnery = base.gunnery; f.boarding = base.boarding; f.morale = base.morale; f.commander = { ...base.commander }; }
  const b = runBattle(createBattle({ seed, fleets: [f0, f1], hourOfDay: int(r, 6, 15), islands: seed % 5 !== 0 }));
  const w = b.result!.winner;
  return w === null ? null : swap ? (w === 0 ? 1 : 0) : w;
}

function battleSection() {
  // 1. Difficulty: mirrored fleets, sides swapped every other battle.
  console.log('\nBattle AI levels on mirrored random fleets (row against column: wins / draws / losses, and score with a draw as half)');
  const N = 100;
  for (let i = 0; i < LEVELS.length; i++) for (let j = i; j < LEVELS.length; j++) {
    const t = tally(), a = LEVELS[j], c = LEVELS[i];
    for (let k = 0; k < N; k++) note(t, mirrored((sd, ships, r) => fleet('', ships, r, sd === 0 ? a : c), k % 2 === 1), 0);
    console.log(`  ${a.padEnd(6)} vs ${c.padEnd(6)}  ${pad(t.a, 4)} / ${pad(t.draw, 3)} / ${pad(t.b, 4)}   ${pct(share(t))}${a === c ? '   (same level: the first-named seat is just a label, so this should sit near 50%)' : ''}`);
    if (a !== c) assert(share(t) > (a === 'hard' ? 0.64 : 0.53), `${a} does not beat ${c} (${pct(share(t))})`);
    else assert(Math.abs(share(t) - 0.5) < 0.1, `${a} against itself is lopsided (${pct(share(t))})`);
  }

  // From here on the captains go by feel: thinking ahead takes minutes over this many battles and blurs the habits being compared.
  const ahead = AI_TRAITS.hard.rehearse; AI_TRAITS.hard.rehearse = 0;
  // 2. West against east at the same level: is the deployment fair?
  { const t = tally();
    for (let k = 0; k < 260; k++) { const seed = battleSeed++, r: RngState = { s: seed * 104729 }, ships = randomShips(r, int(r, 6000, 70000)), f = fleet('西队', ships, r, 'hard');
      const b = runBattle(createBattle({ seed, fleets: [f, { ...f, name: '东队', ships: ships.map((s) => ({ ...s })), commander: { ...f.commander } }] })); note(t, b.result!.winner, 0); }
    console.log(`  West seat against east seat, identical hard fleets: ${t.a} / ${t.draw} / ${t.b}   ${pct(share(t))}`);
    assert(Math.abs(share(t) - 0.5) < 0.08, `deployment side matters too much (${pct(share(t))})`);
  }

  // 3. Doctrines: same ships, hard captains, different habits.
  const docs: Doctrine[] = ['balanced', 'gunnery', 'boarding', 'ramming', 'fire'];
  const dwin: Record<string, Record<string, number>> = {};
  for (const a of docs) dwin[a] = {};
  for (let i = 0; i < docs.length; i++) for (let j = i + 1; j < docs.length; j++) {
    const t = tally();
    for (let k = 0; k < 70; k++) note(t, mirrored((sd, ships, r) => fleet('', ships, r, 'hard', sd === 0 ? docs[i] : docs[j]), k % 2 === 1), 0);
    dwin[docs[i]][docs[j]] = share(t); dwin[docs[j]][docs[i]] = 1 - share(t);
  }
  console.log('\nDoctrines on mirrored random fleets, hard captains, 70 battles a pair (row score against column)');
  console.log(`  ${''.padEnd(10)}${docs.map((d) => pad(d, 10)).join('')}   average`);
  for (const a of docs) {
    const others = docs.filter((d) => d !== a), avg = others.reduce((x, d) => x + dwin[a][d], 0) / others.length;
    console.log(`  ${a.padEnd(10)}${docs.map((d) => pad(d === a ? '-' : pct(dwin[a][d]), 10)).join('')}   ${pct(avg)}`);
    assert(avg < 0.65, `the ${a} doctrine dominates (${pct(avg)} on average)`);
    assert(avg > 0.35, `the ${a} doctrine is a losing habit (${pct(avg)} on average)`);
  }

  if (process.env.HABITS) { AI_TRAITS.hard.rehearse = ahead; return; }
  // 4. Ship types: equal money, one design a side. This reads on data/ships.ts as much as on the rules.
  const types = ['fuchuan', 'guangchuan', 'sekibune', 'lancaran', 'jong', 'baghlah', 'caravel', 'nau'].map((id) => SHIPS.find((s) => s.id === id)).filter((s): s is ShipDef => !!s);
  const long = GUNS.find((g) => g.id === 'long');
  if (types.length >= 4 && long) {
    const BUDGET = 66000, PAIR = 14;
    const each = (d: ShipDef) => d.price + d.maxGuns * long.price;
    const count = (d: ShipDef) => Math.max(1, Math.min(10, Math.round(BUDGET / each(d))));
    const habit = (d: ShipDef): Doctrine => (d.hull === 'galley' ? 'ramming' : 'balanced');
    const twin: Record<string, Record<string, number>> = {};
    for (const a of types) twin[a.id] = {};
    const squad = (d: ShipDef, r: RngState) => Array.from({ length: count(d) }, (_, i) => specOf(d, i + 1, r, 'long'));
    for (let i = 0; i < types.length; i++) for (let j = i + 1; j < types.length; j++) {
      const t = tally();
      for (let k = 0; k < PAIR; k++) {
        const seed = battleSeed++, r: RngState = { s: seed * 15485863 }, swap = k % 2 === 1;
        const fa = fleet(types[i].name, squad(types[i], r), r, 'hard', habit(types[i]));
        const fb = { ...fleet(types[j].name, squad(types[j], r), r, 'hard', habit(types[j])), sailing: fa.sailing, gunnery: fa.gunnery, boarding: fa.boarding, morale: fa.morale, commander: { ...fa.commander } };
        const b = runBattle(createBattle({ seed, fleets: swap ? [fb, fa] : [fa, fb] }));
        note(t, b.result!.winner, swap ? 1 : 0);
      }
      twin[types[i].id][types[j].id] = share(t); twin[types[j].id][types[i].id] = 1 - share(t);
    }
    console.log(`\nShip designs at roughly equal money (about ${BUDGET} a side, every ship fully armed with ${long.name}; galleys fight by ramming, the rest balanced), hard captains,`);
    console.log(`${PAIR} battles a pair: row score against column. Small samples and whole-ship rounding ("spent" shows the real outlay): read as a rough guide to data/ships.ts, not as a verdict.`);
    console.log(`  ${''.padEnd(11)}${types.map((d) => pad(d.id.slice(0, 8), 9)).join('')}  ships   spent  average`);
    for (const a of types) {
      const others = types.filter((d) => d !== a), avg = others.reduce((x, d) => x + twin[a.id][d.id], 0) / others.length;
      console.log(`  ${a.id.padEnd(11)}${types.map((d) => pad(d === a ? '-' : pct(twin[a.id][d.id]), 9)).join('')}  ${pad(count(a), 5)}  ${pad(count(a) * each(a), 6)}  ${pad(pct(avg), 7)}`);
    }
  }

  // 4b. More money should win more often, or fleets do not matter.
  { const t = tally();
    for (let k = 0; k < 120; k++) { const seed = battleSeed++, r: RngState = { s: seed * 49979687 }, budget = int(r, 8000, 40000), swap = k % 2 === 1;
      const rich = fleet('富队', randomShips(r, Math.round(budget * 1.6)), r, 'hard'), poor = { ...fleet('穷队', randomShips(r, budget), r, 'hard'), sailing: rich.sailing, gunnery: rich.gunnery, boarding: rich.boarding, morale: rich.morale, commander: { ...rich.commander } };
      const b = runBattle(createBattle({ seed, fleets: swap ? [poor, rich] : [rich, poor] })); note(t, b.result!.winner, swap ? 1 : 0); }
    console.log(`\nA random fleet bought with 60% more money against a random poorer one, hard captains: ${t.a} / ${t.draw} / ${t.b}   ${pct(share(t))}`);
    assert(share(t) > 0.6, 'the richer fleet does not win more often');
  }

  // 5. Replays: the same seed must give the same battle, byte for byte.
  for (let k = 0; k < 60; k++) {
    const mk = () => { const seed = 900_000 + k, r: RngState = { s: seed }; const ships = randomShips(r, int(r, 6000, 70000));
      return runBattle(createBattle({ seed, fleets: [fleet('西队', ships, r, LEVELS[k % 3], 'balanced'), fleet('东队', randomShips(r, int(r, 6000, 70000)), r, LEVELS[(k + 1) % 3], (['gunnery', 'boarding', 'ramming', 'fire'] as const)[k % 4])] }), false); };
    assertEqual(JSON.stringify(mk()), JSON.stringify(mk()), `seed ${900_000 + k} replayed differently`);
  }
  console.log('\nReplay check: 60 seeds played twice (unequal fleets, mixed levels and doctrines), final states identical.');

  // 6. Rules that the AI rarely exercises, checked directly.
  directChecks();

  // 7. Summary and calibration.
  console.log(`\nBattles played: ${battlesPlayed} (${mapsWithIslands} on maps with islands, the rest on open water). Orders given: ${ordersGiven}. Average length ${(roundsTotal / battlesPlayed).toFixed(1)} rounds.`);
  console.log(`  How they ended: ${Object.entries(reasons).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${pct(v / battlesPlayed)}`).join(', ')}`);
  console.log(`  Orders used: ${Object.entries(orderUse).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v / ordersGiven >= 0.001 ? pct(v / ordersGiven) : `${v} times`}`).join(', ')}`);
  console.log(`  Ships sunk ${shipsSunk}, captured ${shipsTaken}, escaped ${shipsFled}. Duels offered ${duelsOffered}, refused ${duelsRefused}, fought ${duelsFought}.`);
  console.log(`  AI picks that plan() rejected: ${aiStats.fallbacks}`);
  assertEqual(aiStats.fallbacks, 0, 'the AI proposed orders the rules reject');
  assert(battlesPlayed >= 2000, `only ${battlesPlayed} battles were played`);
  for (const k of ['sail', 'broadside', 'chain', 'fire', 'ram', 'board', 'repair', 'guard', 'withdraw', 'challenge'] as OrderKind[]) assert((orderUse[k] ?? 0) > 0, `no AI ever used the ${k} order, so the run says nothing about it`);
  assert((reasons.nightfall ?? 0) / battlesPlayed < 0.25, 'too many battles drift to nightfall');

  console.log(`\nGunnery: ${gunsFired} guns fired; hits predicted ${pct(hitsExpected / gunsFired)}, seen ${pct(hitsSeen / gunsFired)}. Hull damage predicted ${hullExpected.toFixed(0)}, dealt ${hullSeen}.`);
  assert(Math.abs(hitsExpected - hitsSeen) / gunsFired <= TOLERANCE, 'hit rate is off the preview');
  assert(Math.abs(hullExpected - hullSeen) / hullExpected <= TOLERANCE, 'hull damage is off the preview');
  battleCal.report('Preview odds against what happened, all battles pooled', 400, 2500);
  resample();
}

/** Take situations from real battles and replay the same order thousands of times with fresh luck. */
function resample() {
  const RUNS = 6000;
  let checks = 0, worst = 0, worstWhat = '';
  for (const sm of samples) {
    const count: Record<string, number> = {};
    let hull = 0;
    const t = 'target' in sm.order ? sm.order.target : -1, before = t >= 0 ? sm.b.ships[t].hull : 0;
    for (let i = 0; i < RUNS; i++) {
      const c = copy(sm.b);
      c.rng.s = (i * 2654435761) | 0;
      const res = act(c, sm.shipId, sm.order);
      assert(res.ok);
      const o = res.outcome, hit = (k: string, yes: boolean) => { if (yes) count[k] = (count[k] ?? 0) + 1; };
      hit('anyHit', o.hits > 0); hit('ignite', o.ignite); hit('ramHit', o.tag === 'ramHit'); hit('grapple', o.tag !== 'grappleFail');
      hit('capture', o.tag === 'captured'); hit('repulsed', o.tag === 'repulsed' || o.tag === 'wiped'); hit('escape', o.tag === 'escaped');
      hit('sink', t >= 0 && c.ships[t].status === 'sunk' && o.tag !== 'wiped');
      hull += Math.min(before, o.hull);
    }
    for (const [k, p] of Object.entries(sm.pv.odds!)) {
      if (k === 'perGun' || p === undefined) continue;
      const gap = Math.abs(p - (count[k] ?? 0) / RUNS);
      checks++;
      if (gap > worst) { worst = gap; worstWhat = `${sm.order.kind} ${k}: preview ${pct(p)}, replayed ${pct((count[k] ?? 0) / RUNS)}`; }
      assert(gap <= TOLERANCE, `${sm.order.kind} ${k}: preview ${pct(p)} but ${pct((count[k] ?? 0) / RUNS)} over ${RUNS} replays`);
    }
    if (sm.pv.target && sm.pv.target.hull.mean > 0) {
      const mean = hull / RUNS; checks++;
      assert(Math.abs(mean - sm.pv.target.hull.mean) <= Math.max(0.5, 0.03 * sm.pv.target.hull.mean), `${sm.order.kind}: mean hull damage ${mean.toFixed(2)} against previewed ${sm.pv.target.hull.mean.toFixed(2)}`);
    }
  }
  console.log(`\nSame situation, fresh luck: ${samples.length} orders lifted from the battles above (${Object.entries(sampleCount).map(([k, v]) => `${k} ${v}`).join(', ')}), each replayed ${RUNS} times.`);
  console.log(`  ${checks} previewed figures compared; largest gap ${(worst * 100).toFixed(2)} points (${worstWhat}).`);
}

/** Hand-built positions for rules the AI seldom or never reaches. */
function directChecks() {
  const r: RngState = { s: 5 };
  const nau = SHIPS.find((s) => s.id === 'nau') ?? SHIPS[SHIPS.length - 1], small = SHIPS.find((s) => s.id === 'perahu') ?? SHIPS[0];
  const two = (a: ShipSpec[], c: ShipSpec[], opts: Partial<Parameters<typeof createBattle>[0]> = {}) => createBattle({ seed: 3, fleets: [fleet('西队', a, r, 'hard'), fleet('东队', c, r, 'hard')], islands: false, ...opts });
  const place = (b: BattleState, id: number, col: number, row: number, facing: number) => { const s = b.ships[id]; s.q = col - (row >> 1); s.r = row; s.facing = facing; };

  { // A captain cannot challenge from afar, and the reason comes back as text.
    const b = two([specOf(nau, 1, r)], [specOf(nau, 2, r)]);
    assertEqual(typeof challengeBlock(b, 0), 'string');
    const res = act(b, b.sides[b.turn].flagship, { kind: 'challenge' });
    assert(!res.ok && res.reason.length > 4, 'a challenge across open water was allowed');
    // Touching flagships: offer, refusal with a reason, morale cost, cool-down.
    place(b, 0, 10, 8, 0); place(b, 1, 11, 8, 3);
    const me = b.turn, before = b.ships[b.sides[me === 0 ? 1 : 0].flagship].morale;
    assert(act(b, b.sides[me].flagship, { kind: 'challenge' }).ok);
    assertEqual(b.phase, 'duelOffer');
    const e = answerDuel(b, false, 'fleetAhead')[0];
    assert(e.kind === 'duelRefused' && e.text.includes('上风'), 'the refusal reason was not returned');
    assert(b.ships[b.sides[me === 0 ? 1 : 0].flagship].morale < before, 'refusing a duel cost nothing');
    assertEqual(b.phase, 'orders');
    assertEqual(typeof challengeBlock(b, me), 'string', 'a refused captain may ask again at once');
  }
  { // Accepting: the duel's loser loses the battle.
    const b = two([specOf(nau, 1, r)], [specOf(nau, 2, r)]);
    place(b, 0, 10, 8, 0); place(b, 1, 11, 8, 3);
    assert(act(b, b.sides[b.turn].flagship, { kind: 'challenge' }).ok);
    answerDuel(b, true);
    const d = b.duel;
    assert(b.phase === 'duel' && d);
    while (!d.result) playRound(d, duelCard(b, 0), duelCard(b, 1));
    settleDuel(b);
    const after: string = (b as BattleState).phase; // settleDuel moved the phase on; widen what the compiler remembers
    if (d.result.winner !== null) assert(after === 'over' && b.result!.reason === 'duel' && b.result!.winner === d.result.winner);
  }
  { // A flagship on the edge with nobody near slips away for certain, and that ends the fight as a loss.
    const b = two([specOf(nau, 1, r)], [specOf(nau, 2, r)]);
    const me = b.turn, flag = b.sides[me].flagship;
    assert(!act(b, flag, { kind: 'withdraw' }).ok, 'a ship withdrew from the middle of the board');
    place(b, flag, me === 0 ? 0 : BOARD_W - 1, 8, 0);
    const pv = preview(b, flag, { kind: 'withdraw' });
    assert(pv.ok && pv.odds!.escape === 1);
    assert(act(b, flag, { kind: 'withdraw' }).ok);
    assert(b.phase === 'over' && b.result!.reason === 'flagshipEscaped' && b.result!.winner !== me);
  }
  { // Nightfall ends a fight nobody presses.
    const b = two([specOf(nau, 1, r)], [specOf(nau, 2, r)], { maxRounds: 8 });
    let n = 0;
    while (b.phase !== 'over') { assert(++n < 100); const s = b.ships.find((x) => x.side === b.turn && !x.acted && x.status === 'afloat')!; assert(act(b, s.id, { kind: 'sail', path: [] }).ok); }
    assert(b.result!.reason === 'nightfall' && b.result!.winner === null && b.result!.rounds === 8);
  }
  { // Guns do not bear ahead or astern, bear on the beam, and an island blocks the shot.
    const b = two([specOf(nau, 1, r, 'long')], [specOf(nau, 2, r, 'long')]);
    b.turn = 0;
    place(b, 0, 10, 8, 0); place(b, 1, 13, 8, 3);
    assert(!preview(b, 0, { kind: 'broadside', target: 1 }).ok, 'guns bore dead ahead');
    place(b, 0, 10, 8, 1);
    const side = preview(b, 0, { kind: 'broadside', target: 1 });
    assert(side.ok && side.odds!.perGun! > 0.05, 'guns did not bear after turning');
    b.terrain[cellOf(11 - (8 >> 1), 8)] = ISLAND;
    assert(!preview(b, 0, { kind: 'broadside', target: 1 }).ok, 'an island did not block the shot');
    // Deep hulls stay out of shallows; light ones pay extra.
    b.terrain[cellOf(11 - (8 >> 1), 8)] = SHALLOW;
    place(b, 0, 10, 8, 0); b.wind = { dir: 0, force: 2 };
    assert(!preview(b, 0, { kind: 'sail', path: ['F'] }).ok, 'a deep hull crossed a shoal');
  }
  { // Head to wind: sail cannot, oars can, and rowing tires.
    const galley = SHIPS.find((s) => s.hull === 'galley') ?? small, sailer = SHIPS.find((s) => !s.oars && s.maxGuns > 0)!;
    const b = two([specOf(sailer, 1, r), specOf(galley, 2, r)], [specOf(nau, 3, r)]);
    b.turn = 0; b.wind = { dir: 3, force: 2 };
    assert(!preview(b, 0, { kind: 'sail', path: ['F'] }).ok, 'a sailing ship went straight upwind');
    if (galley.oars) {
      assert(preview(b, 1, { kind: 'sail', path: ['F'] }).ok, 'a galley could not row upwind');
      assert(act(b, 1, { kind: 'sail', path: ['F', 'F'] }).ok && b.ships[1].fatigue > 0, 'rowing did not tire the crew');
    }
  }
  { // Boarding a far weaker crew takes the ship and its cargo; the preview said so.
    const b = two([specOf(nau, 1, r)], [specOf(nau, 2, r), specOf(small, 3, r)]);
    b.turn = 0; b.ships[0].crew = 200; b.ships[2].crew = 6;
    place(b, 0, 10, 8, 0); place(b, 2, 11, 8, 3);
    const pv = preview(b, 0, { kind: 'board', target: 2 });
    assert(pv.ok && pv.odds!.capture! > 0 && Math.abs(pv.odds!.capture! - pv.odds!.grapple!) < 1e-9, 'overwhelming boarders should capture whenever the grapple holds');
    let took = false;
    for (let i = 0; i < 40 && !took; i++) { const c = copy(b); c.rng.s = i; act(c, 0, { kind: 'board', target: 2 }); took = c.ships[2].status === 'captured' && battleReport(c).sides[0].prizes[0].cargo.length > 0 && c.ships[0].crew < 200; }
    assert(took, 'a captured ship did not come with its cargo and a prize crew');
  }
  { // Boarding a far stronger crew: the preview warns, and the attackers are thrown back, never below zero.
    const b = two([specOf(nau, 1, r), specOf(small, 2, r)], [specOf(nau, 3, r)]);
    b.turn = 0; b.ships[1].crew = 12; b.ships[2].crew = 220;
    place(b, 1, 10, 8, 0); place(b, 2, 11, 8, 3);
    const pv = preview(b, 1, { kind: 'board', target: 2 });
    assert(pv.ok && pv.odds!.capture === 0 && pv.odds!.repulsed! > 0.1, 'a hopeless boarding was not flagged');
    let back = false;
    for (let i = 0; i < 40; i++) { const c = copy(b); c.rng.s = i * 77; const res = act(c, 1, { kind: 'board', target: 2 }); assert(res.ok && c.ships[1].crew >= 0 && c.ships[2].crew > 0); back ||= res.outcome.tag === 'repulsed' || res.outcome.tag === 'wiped'; }
    assert(back, 'a hopeless boarding was never repulsed');
  }
  console.log('Direct checks passed: challenge refused at a distance with a reason, refusal returns its reason and costs morale, duel loss ends the battle, flagship escape, nightfall, firing arcs, island cover, shoals, head-to-wind, oars and fatigue, capture with cargo, a hopeless boarding thrown back.');
}

// 'duels' or 'battles' runs one half, so the two can run side by side; no argument runs both.
const half = process.argv[2];
if (half !== 'battles') duelSection();
if (half !== 'duels') battleSection();
console.log(`\nAll assertions passed in ${((Date.now() - started) / 1000).toFixed(1)} s.`);
