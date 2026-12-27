// One check for each fault the first code review found, so none of them can come back quietly.
import assert from 'node:assert/strict';
import { PORTS } from '../src/data/ports.ts';
import { SHIP } from '../src/data/ships.ts';
import { act, preview, type BattleState } from '../src/sim/battle.ts';
import { aiStep } from '../src/sim/battleAi.ts';
import { leads, searchAshore } from '../src/sim/explore.ts';
import { closeBattle, myFleet, openBattle } from '../src/sim/fight.ts';
import { makeShip, newGame } from '../src/sim/newGame.ts';
import { assign } from '../src/sim/people.ts';
import * as P from '../src/sim/port.ts';
import { followHour, gateOf } from '../src/sim/route.ts';
import { sailHour } from '../src/sim/sailing.ts';
import { dateOf } from '../src/sim/state.ts';
import { invest } from '../src/sim/trade.ts';
import { advance, enter, type Step } from '../src/sim/story.ts';
import { STORIES } from '../src/story/index.ts';

const ok = (name: string) => console.log(`  ok  ${name}`);
for (const p of PORTS) { // broke, almost no crew, at night, a little money stuck in the bank
  const st = newGame('haiyue', 9, p.id); st.hour = 20; st.gold = 0; st.bank = 10; st.fleet[0].crew = 1;
  for (let i = 0; i < 40 && st.at.kind === 'port'; i++) {
    const s = st.fleet[0]; P.dockWork(st);
    if (s.crew < SHIP[s.def].minCrew) { if (!P.isOpen(st, 'tavern')) assert(P.sleep(st, 11).ok, `${p.name}: cannot wait`); P.hireCrew(st, s, 1); }
    if (s.water < 20) P.supply(st, s, 'water', 20);
    if (s.food < 20) P.supply(st, s, 'food', 20);
    P.depart(st);
  }
  assert(st.at.kind === 'sea', `${p.name}: a broke captain is stuck`);
}
ok('a broke captain can always work, hire and sail, from every port');
{ const st = newGame('haiyue', 1); st.debt = 1000; st.bank = 1000; st.at = { kind: 'sea', pos: gateOf('naha'), heading: 0, anchored: true };
  for (let h = 0; h < 24 * 70; h++) { st.fleet[0].water = st.fleet[0].food = 99; sailHour(st, 0, () => false); }
  assert(st.debt > 1080 && st.bank > 1015, `${st.debt} ${st.bank}`); ok('interest runs at sea'); }
{ const st = newGame('haiyue', 1); st.morale = 20; for (let i = 0; i < 25; i++) { assert(P.depart(st).ok); assert(P.dock(st).ok); } assert.equal(st.morale, 20); ok('hopping in and out of port gives no morale'); }
{ const st = newGame('haiyue', 1); st.hour = 10; st.gold = 5000; const s = st.fleet[0]; P.fitGuns(st, s, 'swivel', 4); const g = st.gold; P.fitGuns(st, s, 'swivel', 3); assert(st.gold > g, 'removing a gun cost money'); assert(P.fitGuns(st, s, 'swivel', 0).ok && s.gun === null); ok('guns fit and come off fairly'); }
{ const st = newGame('haiyue', 1); st.hour = 10; st.gold = 9000; st.fleet[0].food = st.fleet[0].fresh = 0; assert(!P.depart(st).ok, 'left without food'); const s = st.fleet[0]; s.cargo = [{ good: 'tea', qty: SHIP[s.def].hold - 20, paid: 1 }]; s.water = 0;
  const g = st.gold, r = P.stockUp(st, [{ uid: s.uid, water: 60, food: 60, fresh: 20 }]); assert(!r.ok && s.water === 0 && st.gold === g, 'half a load went in'); s.cargo = []; assert(P.stockUp(st, [{ uid: s.uid, water: 60, food: 60, fresh: 20 }]).ok && s.water === 60 && s.food === 60 && s.fresh === 20); assert(P.unload(st, s).ok && s.water + s.food + s.fresh === 0); ok('stores go in whole or not at all, and come out again'); }
for (const p of PORTS.filter((x) => x.facilities.includes('shipyard'))) { const st = newGame('haiyue', 1, p.id); st.hour = 10; st.gold = 100; const s = st.fleet[0]; s.gun = 'heavy'; s.guns = 1; const r = P.fitGuns(st, s, 'heavy', 0); assert(r.ok && st.gold === 220, `${p.name}: guns will not come off`); }
{ const st = newGame('haiyue', 1, 'guangzhou'); st.hour = 10; st.gold = 9000; st.ports.guangzhou.commerce = 1000; assert(!invest(st, 'commerce', 5000).ok && st.gold === 9000); st.fleet.push(makeShip(2, 'sampan', '二号')); const bare = P.resale(st.fleet[1]); st.fleet[1].gun = 'swivel'; st.fleet[1].guns = 2; assert.equal(P.resale(st.fleet[1]), bare + 60); ok('guns come off in any yard and count in a sale; a full port takes no silver'); }
{ const st = newGame('haiyue', 4); st.at = { kind: 'sea', pos: { lon: 110.4, lat: -8.4 }, heading: 0, anchored: false }; st.fleet[0].water = 1; const r = searchAshore(st, leads(st)[0].site.id); assert(r.ok && r.events?.some((e) => e.kind === 'thirst')); ok('a shore search reports thirst'); }
{ const st = newGame('haiyue', 1); st.fleet.push(makeShip(2, 'sampan', '二号')); st.officers.push({ id: 'daengmatutu', post: null, loyalty: 60 });
  assert(!assign(st, 'daengmatutu', 'captain', 1).ok, 'took over the flagship'); assert(assign(st, 'daengmatutu', 'captain', 2).ok); assert.equal(myFleet(st, '', '').ships[1].sailing, 76); st.hour = 10; assert(P.sellShip(st, 2).ok); assert.equal(st.officers[0].post, null); ok('a captain commands a real ship and stands down when it is sold'); }
{ const st = newGame('haiyue', 1); st.at = { kind: 'sea', pos: gateOf('yuegang'), heading: 0, anchored: true }; st.flags.hy_path = 2; let p: Step = enter(st, STORIES[0], { scene: 'hy_324_wake', node: 'n1', line: 0 }), n = 0; while (p.k === 'show' && ++n < 60) p = advance(st, STORIES[0], p.at);
  const s = st.fleet[1]; assert(s?.name === '未名' && s.crew >= SHIP[s.def].minCrew && !P.inDistress(st), 'the three-master did not join fit to sail'); ok('the ship she builds joins the fleet, crewed and stored'); }
{ const setup = STORIES[0].scenes.flatMap((s) => s.nodes.flatMap((n) => (n.effects ?? []).flatMap((e) => (e.k === 'battle' ? [e] : []))))[0]; assert(setup.draw, 'no draw scene');
  let caught = 0, night = 0;
  for (let seed = 1; seed <= 60; seed++) for (const hour of [9, 20]) {
    const st = newGame('haiyue', seed, 'yuegang', 'kaifuchuan'); st.hour = hour; const crew0 = st.fleet[0].crew, b: BattleState = openBattle(st, setup.setup, '甲'); b.sides[0].ai = 'normal'; b.duelDone = true;
    assert(b.maxRounds >= 30); while (b.phase !== 'over') aiStep(b);
    const away = b.ships.filter((s) => s.status === 'captured' && s.side === 1).reduce((n, s) => n + s.prizeCrew, 0), alive = b.ships[0].crew, r = closeBattle(st, b, setup.setup);
    assert.equal(st.fleet.length, 1, 'a story prize joined the fleet'); if (away && b.ships[0].status === 'afloat') { caught++; assert.equal(st.fleet[0].crew, Math.min(crew0, Math.max(7, alive) + away), 'prize crew vanished'); }
    if (b.result!.winner === null) { night++; assert.equal(r.outcome, 'draw'); }
  }
  ok(`story prizes stay with the story, prize crews come home (${caught} captures), night is a draw (${night})`); }
void [act, preview, followHour, dateOf];
