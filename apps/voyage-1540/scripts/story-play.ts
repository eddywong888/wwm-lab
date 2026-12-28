// Plays a hero's written chapters through the real rules: real prices, routes, clocks, supplies and searches.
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
import { STORIES } from '../src/story/index.ts';

const [from, to] = [Number(process.argv[2] ?? 1), Number(process.argv[3] ?? 12)], story = STORIES.find((x) => x.hero === (process.argv[4] ?? 'haiyue'))!, end = story.writtenThrough + 1;
const ports = story.needs.ports.map((p) => p.id), seenAll = new Set<string>(); let finished = 0, rescues = 0; const days: number[] = [], stuck: string[] = [], purse: number[] = [];
for (let seed = from; seed <= to; seed++) {
  const st = newGame(story.hero, seed), r = { s: seed * 991 }; openGame(st, story);
  const run = (m: Moment): boolean => {
    const p = sceneFor(st, story, m); if (!p) return false;
    let s: Step = enter(st, story, p), n = 0;
    while (s.k !== 'end') { assert(++n < 500, `loop in ${p.scene}`); s = s.k === 'show' ? advance(st, story, s.at) : s.k === 'choose' ? choose(st, story, s.at, pick(r, s.choices)) : enter(st, story, chance(r, 0.6) ? s.win : chance(r, 0.3) ? s.draw : s.lose); }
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
console.log(`${finished}/${to - from + 1} finished; days ${days[0]}-${days.at(-1)} median ${days[days.length >> 1]}; gold at end ${purse[0]}-${purse.at(-1)}; rescues ${rescues}; scenes seen ${seenAll.size}/${story.scenes.length}`);
if (stuck.length) console.log(stuck.slice(0, 6).join('\n'));
console.log('never seen:', story.scenes.filter((s) => !seenAll.has(s.id)).map((s) => s.id).join(' ') || 'none');
process.exitCode = stuck.length ? 1 : 0;
