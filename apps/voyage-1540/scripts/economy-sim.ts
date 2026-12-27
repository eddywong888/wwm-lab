import assert from 'node:assert/strict';
import { GOOD, GOODS } from '../src/data/goods.ts';
import { PORT, PORTS } from '../src/data/ports.ts';
import { SHIP } from '../src/data/ships.ts';
import { DAY_WAGE, dockWork, plan } from '../src/sim/port.ts';
import { newGame } from '../src/sim/newGame.ts';
import { seaMiles } from '../src/sim/distance.ts';
import { followHour, gateOf } from '../src/sim/route.ts';
import { daysTo, miles } from '../src/sim/sailing.ts';
import { buy, goodsFor, quoteBuy, quoteSell, roomIn, sell } from '../src/sim/trade.ts';

for (const p of PORTS) for (const id of [...p.sells.map((s) => s.good), ...p.wants]) assert(GOOD[id], `${p.id}: unknown good ${id}`);
for (const g of GOODS) if (!PORTS.some((p) => p.sells.some((s) => s.good === g.id))) console.log('not sold anywhere yet:', g.name);

{ // Same-port round trips must lose money, and splitting an order must not change the price.
  const a = newGame('haiyue', 1), b = structuredClone(a);
  a.gold = b.gold = 1e6;
  buy(a, a.fleet[0], 'sugar', 60); sell(a, a.fleet[0], 'sugar', 60);
  assert(a.gold < 1e6, 'round trip made money');
  const c = structuredClone(b);
  buy(b, b.fleet[0], 'sugar', 60); for (let i = 0; i < 6; i++) buy(c, c.fleet[0], 'sugar', 10);
  assert(Math.abs(b.gold - c.gold) <= 6, `split order differs: ${b.gold} ${c.gold}`);
}

const START = process.argv[2] ?? 'yuegang', YEARS = Number(process.argv[3] ?? 200);
function year(seed: number, from = START) {
  const st = newGame('haiyue', seed, from), ship = st.fleet[0];
  const routes: Record<string, number> = {};
  let trips = 0, dead = false, lostCrew = 0, worked = 0;
  while (st.hour < 24 * 365 && !dead) {
    if (st.at.kind !== 'port') throw new Error('not in port');
    const here = st.at.port;
    const days = Object.fromEntries(PORTS.map((t) => [t.id, t.id === here ? 0 : (daysTo(st, PORT[here], t) * seaMiles(here, t.id)) / Math.max(1, miles(PORT[here], t))]));
    if (st.gold < 400) { let n = 0; while (st.gold < 1500 && dockWork(st).ok) n++; worked += n; }
    // Ports within easy sail, or the fourteen nearest where harbours are far apart.
    const reach = Math.max(1500, PORTS.map((t) => seaMiles(here, t.id)).sort((x, y) => x - y)[14]);
    let best = { score: -Infinity, to: '', good: '', qty: 0 };
    for (const g of goodsFor(st, here)) {
      for (const share of [0.15, 0.3, 0.5, 0.75, 1]) {
        const qty = Math.floor(roomIn(ship) * share);
        if (qty < 1) continue;
        const cost = quoteBuy(st, here, g.id, qty);
        if (cost > st.gold * 0.9) break;
        for (const t of PORTS) {
          if (t.id === here || seaMiles(here, t.id) > reach) continue;
          const trip = days[t.id] * 1.4 + 4, running = (ship.crew / 10) * trip * 3 + ship.crew * trip * DAY_WAGE;
          const score = (quoteSell(st, t.id, g.id, qty) - cost - running) / (days[t.id] + 2);
          if (score > best.score) best = { score, to: t.id, good: g.id, qty };
        }
      }
    }
    if (!best.to) { const near = PORTS.filter((t) => t.id !== here).sort((x, y) => seaMiles(here, x.id) - seaMiles(here, y.id)); best.to = near[trips % 3].id; }
    else assert(buy(st, ship, best.good, best.qty).ok);
    const supply = days[best.to] * 1.4 + 4;
    const crewWanted = Math.round(SHIP[ship.def].minCrew * 1.4);
    st.gold -= Math.min(st.gold, Math.ceil((ship.crew / 10) * supply * 3 + ship.crew * supply * DAY_WAGE + (crewWanted - ship.crew) * 20));
    lostCrew += crewWanted - ship.crew;
    ship.crew = crewWanted; ship.sick = 0; ship.fouling = 0;
    ship.water = ship.food = (ship.crew / 10) * supply; ship.fresh = (ship.crew / 10) * supply * 0.3;
    routes[`${PORT[here].name}→${PORT[best.to].name} ${best.good ? GOOD[best.good].name : '空船'}`] = (routes[`${PORT[here].name}→${PORT[best.to].name} ${best.good ? GOOD[best.good].name : '空船'}`] ?? 0) + 1;
    st.at = { kind: 'sea', pos: { ...gateOf(here) }, heading: 0, anchored: false };
    const route = plan(here, best.to);
    let h = 0;
    while (st.at.kind === 'sea' && route.length) {
      followHour(st, route);
      if (++h > 24 * 300) { dead = true; break; }
    }
    ship.hull = ship.maxHull; st.hour += 24;
    st.at = { kind: 'port', port: best.to };
    for (const lot of [...ship.cargo]) sell(st, ship, lot.good, lot.qty);
    assert(st.gold >= 0 && ship.crew > 0 && ship.crew <= SHIP[ship.def].maxCrew);
    trips++;
  }
  return { gold: st.gold, worked, lostCrew, trips, routes, dead, json: JSON.stringify(st) };
}
const runs = Array.from({ length: YEARS }, (_, i) => year(i + 1));
assert.equal(year(7).json, runs[6].json, 'same seed, different result');
const gold = runs.map((r) => r.gold).sort((a, b) => a - b);
console.log(`dock work needed in ${runs.filter((r) => r.worked > 0).length} of ${YEARS} years`);
console.log(`broke (under 200 gold) ${runs.filter((r) => r.gold < 200).length} of ${YEARS}`);
console.log(`crew lost per year, mean ${(runs.reduce((n, r) => n + r.lostCrew, 0) / YEARS).toFixed(1)}`);
console.log(`${START}, ${YEARS} years: gold p10 ${gold[Math.floor(YEARS * 0.1)]} median ${gold[YEARS >> 1]} p90 ${gold[Math.floor(YEARS * 0.9)]}; trips median ${runs.map((r) => r.trips).sort((a, b) => a - b)[YEARS >> 1]}; stuck ${runs.filter((r) => r.dead).length}`);
const all: Record<string, number> = {};
for (const r of runs) for (const [k, v] of Object.entries(r.routes)) all[k] = (all[k] ?? 0) + v;
const sum = Object.values(all).reduce((a, b) => a + b, 0);
console.log(`empty voyages ${((Object.entries(all).filter(([k]) => k.endsWith('空船')).reduce((n, [, v]) => n + v, 0) / sum) * 100).toFixed(1)}%, different routes used ${Object.keys(all).length}`);
for (const [k, v] of Object.entries(all).sort((a, b) => b[1] - a[1]).slice(0, 10)) console.log(`${((v / sum) * 100).toFixed(1)}%  ${k}`);
