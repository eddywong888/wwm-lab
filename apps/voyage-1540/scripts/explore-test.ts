import assert from 'node:assert/strict';
import { ITEM, ITEMS, SHELVES } from '../src/data/items.ts';
import { OFFICERS } from '../src/data/officers.ts';
import { PORT, PORTS } from '../src/data/ports.ts';
import { SITES } from '../src/data/sites.ts';
import { leads, MARCH_MILES, report, searchAshore } from '../src/sim/explore.ts';
import { newGame } from '../src/sim/newGame.ts';
import { assign, hireOfficer, skill } from '../src/sim/people.ts';
import { findRoute, gateOf } from '../src/sim/route.ts';
import { miles } from '../src/sim/sailing.ts';
import { callOn, FRIEND, MOST, REST_DAYS, swapFor, villageOf, villagesHere } from '../src/sim/village.ts';
import { GOOD } from '../src/data/goods.ts';
import { STORIES } from '../src/story/index.ts';
import { coastDistance, isLand } from '../src/world3d/coast.ts';

for (const list of [ITEMS, OFFICERS, SITES]) { assert.equal(new Set(list.map((x) => x.id)).size, list.length, 'duplicate id'); assert.equal(new Set(list.map((x) => x.name)).size, list.length, 'duplicate name'); }
for (const o of OFFICERS) { assert(PORT[o.homePort], o.id); for (const v of Object.values(o.skills)) assert(v >= 0 && v <= 100); }
for (const [p, l] of Object.entries(SHELVES)) { assert(PORT[p].facilities.includes('itemShop'), `${p} has no item shop`); for (const x of l) assert(ITEM[x] && ITEM[x].price > 0, x); }
for (const p of PORTS) if (p.facilities.includes('itemShop')) assert(SHELVES[p.id], `${p.id} shop is empty`);
const given = new Set(STORIES.flatMap((s) => [...s.opening.items, ...s.scenes.flatMap((c) => c.nodes.flatMap((n) => [...(n.effects ?? []), ...(n.choices ?? []).flatMap((x) => x.effects ?? [])])).flatMap((e) => (e.k === 'item' && !e.take ? [e.id] : []))]));
const rewards = SITES.flatMap((s) => (s.reward ? [s.reward] : []));
for (const x of ITEMS) assert(Object.values(SHELVES).flat().includes(x.id) || rewards.includes(x.id) || given.has(x.id), `cannot obtain ${x.name}`);

let spot = { lon: 0, lat: 0 };
// A site counts as reachable only if a fleet can sail from the nearest port to a spot where the search list offers it.
const far: string[] = [];
for (const s of SITES) {
  const spots: { p: { lon: number; lat: number }; d: number }[] = [];
  for (let a = -2.4; a <= 2.4; a += 0.2) for (let b = -2.4; b <= 2.4; b += 0.2) {
    const p = { lon: s.lon + a, lat: s.lat + b }, d = miles(p, s);
    if (d <= MARCH_MILES && findable(p) && !isLand(p.lon, p.lat) && coastDistance(p.lon, p.lat, 0.4) < 0.4) spots.push({ p, d });
  }
  spots.sort((a, b) => a.d - b.d);
  const offered = spots.filter(({ p }) => {
    const st = newGame('haiyue', 3); st.at = { kind: 'sea', pos: p, heading: 0, anchored: true };
    if (s.hidden) { assert(!leads(st).some((l) => l.site.id === s.id), 'hidden site shown early'); st.flags[`r.${s.id}`] = 1; }
    return leads(st).some((l) => l.site.id === s.id);
  });
  const step = Math.max(1, Math.floor(offered.length / 12));
  const reach = offered.filter((_, n) => n % step === 0).find(({ p }) => findRoute(gateOf(PORTS.reduce((a, b) => (miles(a, p) < miles(b, p) ? a : b)).id), p));
  if (!reach) far.push(`${s.name} (${spots.length} coastal spots, ${offered.length} offer it, none can be sailed to)`);
}
function findable(p: { lon: number; lat: number }) { return p.lat < 74 && p.lat > -74; }
console.log(`sites ${SITES.length}, unreachable: ${far.join(', ') || 'none'}`);
assert.equal(far.length, 0, 'some sites can never be found');

let shown = 0, won = 0, tries = 0;
for (let seed = 1; seed <= 3000; seed++) {
  const st = newGame('haiyue', seed); st.at = { kind: 'sea', pos: { lon: 110.4, lat: -8.4 }, heading: 0, anchored: false };
  st.fleet[0].water = st.fleet[0].food = 999;
  const l = leads(st)[seed % 2]; if (!l) continue;
  shown += l.odds; tries++; const r = searchAshore(st, l.site.id); if (r.ok && r.found) won++;
}
console.log(`odds shown ${(100 * shown / tries).toFixed(1)}%, observed ${(100 * won / tries).toFixed(1)}% over ${tries} searches`);
assert(Math.abs(shown - won) / tries < 0.03);

{ const st = newGame('haiyue', 5), before = skill(st, 'sailing'); st.gold = 1000; assert(hireOfficer(st, 'wushuisheng').ok); assign(st, 'wushuisheng', 'navigator'); assert(skill(st, 'sailing') > before + 20);
  st.found.push('borobudur'); assert(!report(st, 'borobudur').ok); st.at = { kind: 'port', port: 'melaka' }; const g = st.gold; assert(report(st, 'borobudur').ok && st.gold > g); assert(!report(st, 'borobudur').ok, 'paid twice'); }
assert(findRoute(gateOf('yuegang'), { lon: 110.4, lat: -8.4 }));
{ // friends ashore: every village wants and gives something sensible, swaps keep their promises, and nobody gets rich by standing still
  const all = SITES.filter((s) => s.kind === 'village'), pairs = new Set<string>(); let best = 0;
  for (const site of all) { const v = villageOf(newGame('haiyue', 1), site); assert(v.want && v.give && v.want.id !== v.give.id, site.id); pairs.add(v.want.id + v.give.id); best = Math.max(best, MOST * v.want.basePrice * 0.5); assert(v.rate > 0.3 && v.rate < 7, `${site.id} ${v.rate}`); }
  const site = all.find((s) => { for (let a = -2; a <= 2; a += 0.2) for (let b = -2; b <= 2; b += 0.2) { const p = { lon: s.lon + a, lat: s.lat + b }; if (miles(p, s) < 100 && !isLand(p.lon, p.lat) && coastDistance(p.lon, p.lat, 0.4) < 0.4) { spot = p; return true; } } return false; })!;
  const st = newGame('haiyue', 4); st.at = { kind: 'sea', pos: { ...spot }, anchored: true } as typeof st.at; assert.equal(villagesHere(st).filter((v) => v.site === site).length, 0, 'must be found first'); st.found.push(site.id);
  const v = villagesHere(st).find((x) => x.site === site)!, ship = st.fleet[0], count = (g: string) => st.fleet.reduce((n, s) => n + s.cargo.reduce((m, c) => m + (c.good === g ? c.qty : 0), 0), 0); ship.guns = 0; ship.gun = null; ship.water = ship.food = 40; ship.fresh = 0; ship.cargo = [{ good: v.want.id, qty: 40, paid: 50 }];
  st.flags[`h.${v.want.id}`] = 25; assert(swapFor(st, v).out <= 15, 'goods in trust stay aboard'); delete st.flags[`h.${v.want.id}`]; const w = swapFor(st, v); assert(w.out > 0 && w.out <= MOST);
  const r = callOn(st, site.id); assert(r.ok, JSON.stringify(r)); assert.equal(count(v.want.id), 40 - w.out); assert.equal(count(v.give.id), w.back); assert(!callOn(st, site.id).ok, 'no second call the same month'); for (const l of st.fleet.flatMap((s) => s.cargo)) assert(Number.isFinite(l.paid) && l.qty > 0);
  for (let i = 1; i < FRIEND; i++) { st.hour += REST_DAYS * 24; for (const s of st.fleet) { s.water = s.food = 60; s.cargo = []; } assert(callOn(st, site.id).ok); } assert.equal(villageOf(st, site).friend, FRIEND); assert.equal(st.maps.length, 1); assert(villageOf(st, site).rate > v.rate);
  console.log(`villages: ${all.length}, ${pairs.size} different swaps; ${site.name} takes ${v.want.name} for ${GOOD[v.give.id].name}; at most about ${Math.round(best)} silver of gain a visit`); }
console.log('explore ok');
