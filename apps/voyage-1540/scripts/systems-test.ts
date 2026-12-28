// Tries to break the port-life and sea-encounter rules: money for nothing, wrong odds, stuck states, old saves.
import assert from 'node:assert/strict';
import { GOOD, GOODS } from '../src/data/goods.ts';
import { PORT, PORTS } from '../src/data/ports.ts';
import { SHIP } from '../src/data/ships.ts';
import { aiStep } from '../src/sim/battleAi.ts';
import { bestSales, note } from '../src/sim/book.ts';
import { closeBattle, openBattle } from '../src/sim/fight.ts';
import { blocked, buyPermit, contraband, dropJob, handIn, hasPermit, offers, rankOf, RANKS, searchRisk, takeJob } from '../src/sim/jobs.ts';
import { bustOdds, buyNight, carve, FIGURES, haggleOdds, nightShelf, rollDie, stand, startDice, tellFortune, tryHaggle } from '../src/sim/leisure.ts';
import { afterFight, answer, bluffOdds, fleeOdds, meet, options, type Meeting } from '../src/sim/meet.ts';
import { makeShip, newGame } from '../src/sim/newGame.ts';
import * as P from '../src/sim/port.ts';
import { gateOf } from '../src/sim/route.ts';
import { sailHour } from '../src/sim/sailing.ts';
import { pack, unpack } from '../src/sim/save.ts';
import { SAVE_VERSION } from '../src/sim/state.ts';
import { buy, priceParts, quoteBuy, quoteSell, sell } from '../src/sim/trade.ts';

const ok = (s: string) => console.log(`  ok  ${s}`), pct = (x: number) => `${(100 * x).toFixed(1)}%`;
const at = (port: string, hour = 10, seed = 1) => { const st = newGame('haiyue', seed, port); st.hour = hour; st.gold = 50_000; return st; };

{ // saves from the first public chapter
  const old = JSON.parse(pack(newGame('haiyue', 77))) as Record<string, unknown>; for (const k of ['seed', 'level', 'jobs', 'book', 'haggle']) delete old[k]; old.version = 1;
  const st = unpack(JSON.stringify(old)); assert.equal(st.version, SAVE_VERSION); assert(st.jobs.length === 0 && st.level === 'normal' && st.maps.length === 0); st.hour = 10; offers(st, 'yuegang'); assert(P.depart(st).ok); for (let i = 0; i < 100; i++) sailHour(st, 90, () => false); assert(unpack(pack(st)));
  ok('a version 1 save loads, trades and sails'); }
{ // the board: stable, no free money
  const kinds: Record<string, number> = {}; let n = 0, worst = Infinity, best = -Infinity; const margins: number[] = [];
  for (const p of PORTS) if (p.facilities.includes('guild')) for (let seed = 1; seed <= 12; seed++) {
    const st = at(p.id, 10, seed), rng = st.rng.s, a = offers(st, p.id), b = offers(st, p.id); assert.deepEqual(a, b); assert.equal(st.rng.s, rng, 'looking changed the dice');
    for (const j of a) { n++; kinds[j.kind] = (kinds[j.kind] ?? 0) + 1; assert(j.reward > 0 && j.due > st.hour / 24);
      if (j.kind === 'goods') { const q = Math.min(...PORTS.filter((x) => x.sells.some((s) => s.good === j.good && s.needs <= x.commerce)).map((x) => quoteBuy(st, x.id, j.good!, j.qty!))), m = (j.reward - q) / q, open = quoteSell(st, j.to, j.good!, j.qty!); margins.push(m); worst = Math.min(worst, m); best = Math.max(best, m); assert(j.reward > open * 0.98, `${j.good} job pays less than the market`); } }
    const j = a.find((x) => x.kind === 'letter'); if (j) { assert(takeJob(st, j.id).ok); assert(!takeJob(st, j.id).ok, 'taken twice'); assert(!handIn(st, j.id).ok, 'paid without going'); st.at = { kind: 'port', port: j.to }; const g = st.gold; assert(handIn(st, j.id).ok && st.gold === g + j.reward); assert(!handIn(st, j.id).ok, 'paid twice'); st.at = { kind: 'port', port: p.id }; assert(!offers(st, p.id).some((x) => x.id === j.id), 'a finished job came back'); }
  }
  margins.sort((x, y) => x - y); assert(worst > 0, 'a goods job that can only lose money'); ok(`${n} jobs on boards ${JSON.stringify(kinds)}; goods jobs earn ${pct(worst)} to ${pct(best)}, middle ${pct(margins[margins.length >> 1])}, over the cheapest source`); }
{ const st = at('yuegang'); const j = offers(st, 'yuegang').find((x) => x.kind !== 'hunt')!; takeJob(st, j.id); st.at = { kind: 'port', port: 'quanzhou' }; P.passHours(st, 24 * 200); assert.equal(st.jobs.length, 0, 'a late job stayed'); assert((st.standing.ming ?? 0) < 0); ok('late jobs lapse and cost standing'); void dropJob; void blocked; }
{ const st = at('guangzhou'); assert(!buyPermit(st).ok); st.standing.ming = 20; assert(buyPermit(st).ok && hasPermit(st, 'ming')); assert.equal(priceParts(st, 'guangzhou', 'silk').tax, 0); const u = at('guangzhou'); u.fame.trade = 1000; let last = 1; for (const r of RANKS) { u.standing.ming = Math.max(0, r.standing); const t = priceParts(u, 'guangzhou', 'silk').tax; assert(t < last); last = t; } assert.equal(rankOf(u, 'ming'), RANKS.length - 1); ok('papers and rank lower the dues step by step'); }
{ // customs: the odds shown are the odds rolled
  for (const hour of [10, 23]) { let hit = 0, risk = 0; const N = 6000; for (let seed = 1; seed <= N; seed++) { const st = at('yuegang', hour, seed); st.fleet[0].water = 9; st.fleet[0].cargo = [{ good: 'silk', qty: 30, paid: 100 }]; risk = searchRisk(st); P.depart(st); if (st.fleet[0].cargo[0].qty < 30) hit++; } assert(Math.abs(hit / N - risk) < 0.015, `${hit / N} ${risk}`); ok(`leaving at ${hour}:00 with silk: shown ${pct(risk)}, searched ${pct(hit / N)}`); }
  const st = at('yuegang'); st.fleet[0].cargo = [{ good: 'tea', qty: 30, paid: 1 }]; assert.equal(searchRisk(st), 0); st.fleet[0].cargo = [{ good: 'silk', qty: 30, paid: 1 }]; st.flags['false-pass'] = 1; assert.equal(searchRisk(st), 0); P.depart(st); assert(!st.flags['false-pass'], 'the false pass works for ever'); assert.equal(contraband(st, 'ming')[0].qty, 30); }
{ // no profit from buying and selling back on the spot, whatever the rank, papers and bargaining
  for (const p of PORTS) for (const g of GOODS) { const st = at(p.id); st.flags[`permit-${p.nation}`] = 1; st.haggle = { port: p.id, day: 0, edge: 0.04 }; st.gold = 9e6; const s = st.fleet[0], start = st.gold; if (!buy(st, s, g.id, 20).ok) continue; sell(st, s, g.id, 20); assert(st.gold <= start, `${p.name} ${g.name}: free money`); }
  let won = 0, odds = 0; for (let seed = 1; seed <= 4000; seed++) { const st = at('yuegang', 10, seed); odds = haggleOdds(st); if (tryHaggle(st).won) won++; assert(!tryHaggle(st).ok); } assert(Math.abs(won / 4000 - odds) < 0.025); ok(`bargaining: shown ${pct(odds)}, worked ${pct(won / 4000)}; never pays to sell straight back`); }
{ // thirteen: play the best simple rule and see what the house keeps
  let bestRule = 0, bestEdge = -9; for (const stop of [8, 9, 10, 11, 12]) { let net = 0; const N = 30_000; for (let seed = 1; seed <= N; seed++) { const st = at('yuegang', 13, seed * 7919), g = st.gold, d = startDice(st, 100).dice!; while (!d.over && d.mine.reduce((a, b) => a + b, 0) < stop) rollDie(st, d); stand(st, d); net += st.gold - g; } const e = net / N / 100; if (e > bestEdge) { bestEdge = e; bestRule = stop; } } assert(bestEdge < 0.03 && bestEdge > -0.12, `edge ${bestEdge}`); ok(`thirteen: best rule is to stop at ${bestRule}, player's edge ${pct(bestEdge)}`);
  let bust = 0, exp = 0; for (let seed = 1; seed <= 9000; seed++) { const st = at('yuegang', 13, seed * 31), d = startDice(st, 10).dice!; exp += bustOdds(d); rollDie(st, d); if (d.over === 'lost') bust++; } assert(Math.abs(bust - exp) / 9000 < 0.015); const st = at('yuegang', 13); let k = 0; while (startDice(st, 10).ok) k++; assert.equal(k, 10); }
{ for (const p of PORTS.filter((x) => x.facilities.includes('nightShop'))) { const st = at(p.id, 23), s = nightShelf(st); assert(s.length >= 1, `${p.name}: bare shelf`); assert(buyNight(st, s[0].id).ok); assert(!buyNight(st, s[0].id).ok); assert(buyNight(st, 'pass').ok); st.hour = 12; assert(!buyNight(st, 'pass').ok); }
  for (let seed = 1; seed <= 300; seed++) for (const p of PORTS.filter((x) => x.facilities.includes('fortune'))) { const st = at(p.id, 18, seed), r = tellFortune(st); assert(r.ok && r.text && !/undefined|NaN/.test(r.text), JSON.stringify(r)); assert(!tellFortune(st).ok); } ok('night shops have stock; fortunes read properly, one a day'); }
{ const st = at('yuegang'); for (const f of FIGURES) assert(carve(st, 1, f.id).ok); assert(!carve(st, 1, 'tiger').ok); note(st, 'naha'); assert(bestSales(st, 'silk').some((x) => x.port.id === 'naha')); ok('figureheads and the price book'); }
{ // a year at sea: how often, what kind, what each answer leads to
  const kinds: Record<string, number> = {}; let hours = 0, met = 0; const tally: Record<string, { shown: number; got: number; n: number }> = {}; const fights: Record<string, number> = {}; let loot = 0, foes = 0;
  for (let seed = 1; seed <= 260; seed++) {
    const st = at('yuegang', 10, seed); st.chapter = 1; st.hour = 24 * 40; st.gold = 4000; if (seed % 2) st.fleet.push(makeShip(2, 'fuchuan', '二号')); for (const s of st.fleet) { s.guns = Math.floor(SHIP[s.def].maxGuns / 2); s.gun = s.guns ? 'swivel' : null; } st.fleet[0].cargo = [{ good: 'silk', qty: 40, paid: 100 }];
    st.at = { kind: 'sea', pos: { ...gateOf(seed % 3 ? 'yuegang' : 'melaka') }, heading: 0, anchored: true };
    for (let h = 0; h < 24 * 60; h++) { hours++; st.hour++; const m: Meeting | null = meet(st); if (!m) continue; met++; kinds[m.k] = (kinds[m.k] ?? 0) + 1;
      const all = options(st, m).filter((o) => !o.disabled); assert(all.length >= 2); const o = all[(seed + met) % all.length], shown = m.k === 'pirate' && o.id === 'flee' ? fleeOdds(st, m) : m.k === 'pirate' && o.id === 'bluff' ? bluffOdds(st) : null;
      const gold = st.gold, r = answer(st, m, o.id); assert(r.text && !/undefined|NaN/.test(r.text)); assert(st.gold >= 0 && Number.isFinite(st.gold)); void gold;
      if (shown !== null) { const t = (tally[o.id] ??= { shown: 0, got: 0, n: 0 }); t.n++; t.shown += shown; if (!r.battle) t.got++; }
      if (r.battle) { foes++; const b = openBattle(st, r.battle, '甲'); b.sides[0].ai = 'normal'; b.duelDone = true; let g = 0; while (b.phase !== 'over') { aiStep(b); assert(++g < 4000); } const out = closeBattle(st, b, r.battle); fights[out.outcome] = (fights[out.outcome] ?? 0) + 1; if (out.outcome !== 'draw') { const t = afterFight(st, m, out.outcome === 'won'); if (out.outcome === 'won') loot += Number(/\d+/.exec(t)![0]); } assert(st.fleet.length >= 1 && st.gold >= 0); break; } } }
  for (const [k, t] of Object.entries(tally)) assert(Math.abs(t.shown - t.got) / t.n < 0.09, `${k}: ${t.shown / t.n} against ${t.got / t.n} over ${t.n}`);
  ok(`a meeting every ${(hours / met / 24).toFixed(1)} days ${JSON.stringify(kinds)}; ${Object.entries(tally).map(([k, t]) => `${k} shown ${pct(t.shown / t.n)} got ${pct(t.got / t.n)}`).join(', ')}; ${foes} fights ${JSON.stringify(fights)}, loot ${Math.round(loot / Math.max(1, fights.won ?? 0))} a win`);
  const st = at('yuegang'); st.at = { kind: 'sea', pos: gateOf('yuegang'), heading: 0, anchored: true }; for (let h = 0; h < 5000; h++) { st.hour++; assert.equal(meet(st), null, 'strangers in the prologue'); } }
void GOOD; void PORT; console.log('systems ok');
{ // timber mends at sea and shot runs out: both are real stores, bought on the quay and carried in the hold
  const { newGame } = await import('../src/sim/newGame.ts'), { dayAtSea } = await import('../src/sim/sailing.ts'), P2 = await import('../src/sim/port.ts'), { loadOf } = await import('../src/sim/trade.ts'), { openBattle, closeBattle } = await import('../src/sim/fight.ts'), B = await import('../src/sim/battle.ts'), { unpack: un, pack: pk } = await import('../src/sim/save.ts');
  const st = newGame('rashid', 5, 'johor'); st.hour = 10; const s = st.fleet[0], load = loadOf(s), g = st.gold;
  assert(P2.supply(st, s, 'lumber', 8).ok && P2.supply(st, s, 'shot', 8).ok && st.gold === g - 8 * 4 - 8 * 5 && loadOf(s) === load + 4, 'stores cost silver and room');
  s.hull = s.maxHull - 10; const had = s.lumber!; st.at = { kind: 'sea', pos: { lon: 104.2, lat: 1.2 }, heading: 0, anchored: true }; st.hour = 23; dayAtSea(st); assert(s.hull === s.maxHull - 8 && s.lumber === had - 2, 'two planks a day');
  s.lumber = 0; dayAtSea(st); assert(s.hull === s.maxHull - 8, 'no timber, no mending');
  s.guns = 4; s.gun = 'swivel'; s.shot = 1; const setup = { id: 't', name: 't', enemy: [{ ship: 'perahu', name: '靶船' }], difficulty: 0.2, canFlee: true };
  const b = openBattle(st, setup, '试'); const me = b.ships[0], foe = b.ships[1]; assert.equal(me.shot, 1); me.q = foe.q - 1; me.r = foe.r; me.facing = 1; me.shot = 0;
  assert.equal(B.shotSpec(b, me, me.q, me.r, me.facing, foe, 'broadside'), '炮弹打光了。'); assert.equal(foe.shot, undefined, 'other fleets never run dry');
  closeBattle(st, b, setup); assert.equal(s.shot, 0);
  const old = JSON.parse(pk(st)); for (const x of old.fleet) { delete x.shot; delete x.lumber; } assert.equal(un(JSON.stringify(old)).fleet[0].shot, 24, 'an old save with guns gets a full locker');
  console.log('  ok  timber mends two planks a day, shot is spent by the volley, old saves get a full locker'); }
