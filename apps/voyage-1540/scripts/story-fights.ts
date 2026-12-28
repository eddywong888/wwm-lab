// How hard is every battle and duel of a story, with the fleet a player really has when it comes? Both sides are played by the AI.
// node scripts/story-fights.ts <from seed> <to seed> <hero>
import assert from 'node:assert/strict';
import { PORT } from '../src/data/ports.ts';
import { SHIP } from '../src/data/ships.ts';
import { leads, searchAshore } from '../src/sim/explore.ts';
import { newGame } from '../src/sim/newGame.ts';
import * as P from '../src/sim/port.ts';
import { chance, pick } from '../src/sim/rng.ts';
import { findRoute, followHour, gateOf } from '../src/sim/route.ts';
import { dateOf } from '../src/sim/state.ts';
import { advance, choose, enter, goals, openGame, sceneFor, type Moment, type Step } from '../src/sim/story.ts';
import { buy, roomIn, sell, sellsHere } from '../src/sim/trade.ts';
import { aiStep, duelCard } from '../src/sim/battleAi.ts';
import { answerDuel, settleDuel, type BattleState } from '../src/sim/battle.ts';
import { closeBattle, openBattle } from '../src/sim/fight.ts';
import { playRound } from '../src/sim/duel.ts';
import { specOf } from '../src/sim/rig.ts';
import type { GameState } from '../src/sim/state.ts';
import type { BattleSetup } from '../src/story/types.ts';
import { STORIES } from '../src/story/index.ts';

const [from, to] = [Number(process.argv[2] ?? 1), Number(process.argv[3] ?? 12)], story = STORIES.find((x) => x.hero === (process.argv[4] ?? 'haiyue'))!, end = story.writtenThrough + 1;
const table = new Map<string, { name: string; ch: number; n: number; bare: number[]; armed: number[]; ships: number }>();
/** Armed: a careful captain has half the gun ports filled and three quarters of the berths. */
function trial(st: GameState, setup: BattleSetup) {
  const row = table.get(setup.id) ?? { name: setup.name, ch: st.chapter, n: 0, bare: [0, 0, 0], armed: [0, 0, 0], ships: 0 }; table.set(setup.id, row); row.n++; row.ships += st.fleet.length;
  for (const armed of [false, true]) for (let k = 0; k < 4; k++) {
    const t = structuredClone(st); t.rng.s = (t.rng.s ^ Math.imul(k + 1, 0x9e3779b9)) | 0;
    for (const s of t.fleet) { const d = specOf(s); s.sick = 0; if (armed) { s.guns = Math.max(s.guns, Math.floor(d.maxGuns / 2)); if (s.guns) { s.gun ??= 'swivel'; s.shot = 24; } s.crew = Math.max(s.crew, Math.round(d.maxCrew * 0.75)); } }
    const b: BattleState = openBattle(t, setup, '船长'); b.sides[0].ai = 'normal';
    for (let i = 0; b.phase !== 'over' && i < 6000; i++) { if (b.phase === 'duel') { while (!b.duel!.result) playRound(b.duel!, duelCard(b, 0), duelCard(b, 1)); settleDuel(b); } else if (!aiStep(b)) answerDuel(b, false); }
    const o = closeBattle(t, b, setup).outcome; (armed ? row.armed : row.bare)[o === 'won' ? 0 : o === 'draw' ? 1 : 2]++;
  }
}
const ports = story.needs.ports.map((p) => p.id), seenAll = new Set<string>(); let finished = 0, rescues = 0; const days: number[] = [], stuck: string[] = [], purse: number[] = [];
for (let seed = from; seed <= to; seed++) {
  const st = newGame(story.hero, seed), r = { s: seed * 991 }; openGame(st, story);
  const run = (m: Moment): boolean => {
    const p = sceneFor(st, story, m); if (!p) return false;
    let s: Step = enter(st, story, p), n = 0;
    while (s.k !== 'end') { assert(++n < 500, `loop in ${p.scene}`); s = s.k === 'show' ? advance(st, story, s.at) : s.k === 'choose' ? choose(st, story, s.at, pick(r, s.choices)) : (s.fight?.k === 'battle' && trial(st, s.fight.setup), enter(st, story, chance(r, 0.6) ? s.win : chance(r, 0.3) ? s.draw : s.lose)); }
    seenAll.add(s.scene);
    if (!run({ k: 'after', scene: s.scene })) run({ k: 'quiet' });
    return true;
  };
  run({ k: 'start' });
  let legs = 0;
  while (st.chapter < end && legs++ < 45 * end) {
    if (st.at.kind !== 'port') throw new Error('expected port');
    const here = st.at.port, ship = st.fleet[0];
    for (let again = true, k = 0; again && k < 12 && st.chapter < end; k++) {
      again = run({ k: 'port', port: here, place: 'dock' });
      for (const f of PORT[here].facilities) { if (!P.isOpen(st, f)) { if (!sceneFor(st, story, { k: 'port', port: here, place: f }) || !P.sleep(st, P.HOURS[f][0]).ok) continue; } again = run({ k: 'port', port: here, place: f }) || again; }
      for (const g of ['sugar', 'iron']) if (sellsHere(st, here, g) && !ship.cargo.some((c) => c.good === g) && roomIn(ship) > 25) { if (!P.isOpen(st, 'market')) P.sleep(st, 6); again = buy(st, ship, g, 15).ok || again; }
    }
    if (st.chapter >= end) break;
    for (const c of [...ship.cargo]) if (!sellsHere(st, here, c.good)) sell(st, ship, c.good, c.qty);
    P.dockWork(st);
    // A port where a scene is waiting draws the bot more often than chance, as an open goal draws a player.
    const fresh = ports.filter((p) => p !== here && !st.ports[p].visited), due = ports.filter((p) => p !== here && ['dock' as const, ...PORT[p].facilities].some((f) => sceneFor(st, story, { k: 'port', port: p, place: f })));
    // Wandering stays inside the waters of the present chapter: nobody crosses an ocean to look at a port no one has mentioned.
    const now = [...new Set(story.scenes.filter((s) => s.chapter === st.chapter).flatMap((s) => (s.trigger.where.k === 'port' ? [s.trigger.where.port] : s.trigger.where.k === 'sea' ? [s.trigger.where.near] : [])))].filter((p) => p !== here), near = fresh.filter((p) => now.includes(p));
    const goal = due.length && chance(r, 0.75) ? pick(r, due) : near.length && chance(r, 0.7) ? pick(r, near) : pick(r, now.length ? now : ports.filter((p) => p !== here));
    for (const s of st.fleet) if (P.repairCost(s) > 0 && P.repairCost(s) * 2 < st.gold && PORT[here].facilities.includes('shipyard')) { if (!P.isOpen(st, 'shipyard')) P.sleep(st, P.HOURS.shipyard[0]); P.repair(st, s); }
    for (const a of P.supplyAdvice(st, goal)!.perShip) { const s = st.fleet.find((x) => x.uid === a.uid)!; for (const k of ['water', 'food', 'fresh'] as const) if (a[k] > s[k]) P.supply(st, s, k, Math.ceil(a[k] - s[k])); }
    for (const s of st.fleet) if (s.crew < SHIP[s.def].minCrew + 2) { if (!P.isOpen(st, 'tavern')) P.sleep(st, 11); P.hireCrew(st, s, 4); }
    if (!P.depart(st).ok) { if (!P.canWork(st)) for (const c of [...ship.cargo]) sell(st, ship, c.good, c.qty); P.dockWork(st); continue; }
    const left = findRoute(st.at.kind === 'sea' ? st.at.pos : gateOf(here), gateOf(goal))!;
    for (let h = 0; st.at.kind === 'sea' && h < 24 * 150; h++) {
      if (left.length) followHour(st, left);
      run({ k: 'quiet' });
      const wreck = h % 6 === 0 && Object.keys(st.flags).some((k) => k.startsWith('r.') && !st.found.includes(k.slice(2))) ? leads(st).find((l) => st.flags[`r.${l.site.id}`]) : null;
      if (wreck) { const got = searchAshore(st, wreck.site.id); if (got.ok && got.found) run({ k: 'site', site: wreck.site.id }); }
      if (P.portNear(st)?.id === goal) P.dock(st);
      else if (P.inDistress(st) && P.rescue(st).ok) rescues++;
    }
    if (st.at.kind === 'sea') { const f = st.fleet[0]; stuck.push(`seed ${seed}: lost at sea to ${goal}; crew ${f.crew} sick ${f.sick} water ${f.water.toFixed(0)} food ${f.food.toFixed(0)} fresh ${f.fresh.toFixed(0)} hull ${f.hull}/${f.maxHull} fouling ${f.fouling.toFixed(0)}`); break; }
  }
  if (st.chapter >= end) { finished++; days.push(Math.round((st.hour - story.opening.hour) / 24)); purse.push(st.gold); }
  else { const d = dateOf(st.hour); stuck.push(`seed ${seed}: ch${st.chapter} ${d.year}-${d.month} gold ${st.gold}, goals ${goals(st, story).map((g) => g.id).join(',') || 'none'}`); }
}
days.sort((a, b) => a - b); purse.sort((a, b) => a - b);
if (stuck.length) console.log(stuck.slice(0, 6).join('\n'));
console.log('never seen:', story.scenes.filter((s) => !seenAll.has(s.id)).map((s) => s.id).join(' ') || 'none');
process.exitCode = stuck.length ? 1 : 0;
const pct = (x: number[]) => { const n = x[0] + x[1] + x[2]; return `won ${Math.round((100 * x[0]) / n)}% dark ${Math.round((100 * x[1]) / n)}% lost ${Math.round((100 * x[2]) / n)}%`; };
for (const [id, t] of [...table].sort((a, b) => a[1].ch - b[1].ch)) console.log(`ch${t.ch} ${id} ${t.name} (${t.n}×, ${(t.ships / t.n).toFixed(1)} ships) | as found: ${pct(t.bare)} | armed: ${pct(t.armed)}`);
