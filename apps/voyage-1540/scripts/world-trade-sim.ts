// Trade over the whole world: which routes pay absurdly, and which regions cannot feed a beginner.
//   node scripts/world-trade-sim.ts            rates for every route, then short careers in each region
// Distances are straight lines stretched by region, not real courses; scripts/world-check.ts covers the courses.
import { GOOD, GOODS } from '../src/data/goods.ts';
import { PORT, PORTS } from '../src/data/ports.ts';
import { SHIP, SHIPS } from '../src/data/ships.ts';
import type { PortDef, RegionId } from '../src/data/types.ts';
import { newGame } from '../src/sim/newGame.ts';
import { DAY_WAGE } from '../src/sim/port.ts';
import { miles, shipKnots } from '../src/sim/sailing.ts';
import { depthOf, goodsFor, marketDay, quoteBuy, quoteSell } from '../src/sim/trade.ts';
import type { GameState, Ship } from '../src/sim/state.ts';
import { combineWorld } from './world-combine.ts';

const live = combineWorld();
const REGIONS = [...new Set(PORTS.map((p) => p.region))];
const bad: string[] = [];

/** Sea miles between two harbours. Lands in the way are covered by going through a few well-known corners. */
const CORNERS: Record<string, [number, number]> = { cape: [18, -36], agulhas: [28, -36], verde: [-19, 14], finisterre: [-11, 43], channel: [1.5, 50.8], skagen: [10.8, 58.2], sund: [12.6, 55.3], gibraltar: [-6.2, 35.9], sicily: [11.5, 37.2], matapan: [22.5, 36], cretewest: [23.2, 35], hellespont: [25.9, 40], bosphorus: [29.2, 41.3], babmandeb: [43.2, 12.4], guardafui: [52, 12], ormuz: [56.8, 26.2], comorin: [77.3, 7.3], dondra: [80.6, 5.5], acheh: [95, 6.2], malacca: [101.5, 2.6], singapore: [104.6, 1.2], sunda: [105, -6.6], cochinchina: [107.5, 8.3], hainan: [111.5, 18], taiwan: [120, 25], kyushu: [129.3, 31], tsugaru: [139.8, 40.8], luzon: [120, 18.7], sulu: [119.5, 6], makassar: [118.5, -3], banda: [127, -4.5], gulfguinea: [3, 3], sanroque: [-34.5, -5], frio: [-41, -24], horn: [-66, -57], chiloe: [-76, -45], parinas: [-82, -5], azores: [-30, 37], windward: [-73.8, 20.5], yucatan: [-86, 21.8], florida: [-80, 25], leeward: [-61, 17.5], mocambique: [42, -14], natal: [36.5, -24], corrientes: [-82, 7], tehuan: [-97, 14] };
const LINKS = 'cape-agulhas cape-gulfguinea cape-verde cape-sanroque cape-frio cape-horn agulhas-natal natal-mocambique agulhas-dondra agulhas-sunda mocambique-guardafui mocambique-dondra mocambique-comorin verde-gulfguinea verde-finisterre verde-gibraltar verde-azores verde-leeward verde-sanroque verde-frio finisterre-channel finisterre-gibraltar finisterre-azores azores-leeward azores-florida azores-channel azores-gibraltar channel-skagen skagen-sund gibraltar-sicily gibraltar-leeward sicily-matapan matapan-cretewest matapan-hellespont hellespont-bosphorus babmandeb-guardafui guardafui-ormuz guardafui-comorin ormuz-comorin comorin-dondra dondra-acheh acheh-malacca malacca-singapore dondra-sunda sunda-singapore sunda-makassar singapore-cochinchina singapore-makassar singapore-sulu cochinchina-hainan cochinchina-sulu cochinchina-luzon hainan-taiwan hainan-luzon taiwan-luzon taiwan-kyushu kyushu-tsugaru sulu-luzon sulu-makassar makassar-banda sanroque-leeward sanroque-frio frio-horn horn-chiloe chiloe-parinas parinas-corrientes corrientes-tehuan windward-leeward windward-yucatan windward-florida yucatan-florida'.split(' ');
const names = Object.keys(CORNERS), at = names.map((n) => ({ lon: CORNERS[n][0], lat: CORNERS[n][1] }));
const D = names.map((_, i) => names.map((_, j) => (i === j ? 0 : Infinity)));
for (const l of LINKS) { const [a, b] = l.split('-').map((n) => names.indexOf(n)); if (a < 0 || b < 0) throw new Error(l); D[a][b] = D[b][a] = miles(at[a], at[b]); }
for (let k = 0; k < names.length; k++) for (let i = 0; i < names.length; i++) for (let j = 0; j < names.length; j++) D[i][j] = Math.min(D[i][j], D[i][k] + D[k][j]);
/** The corners each harbour opens onto. */
const EXITS: Record<RegionId, string[]> = { eastAsia: ['hainan', 'taiwan', 'kyushu', 'tsugaru', 'luzon'], nusantara: ['singapore', 'malacca', 'acheh', 'sunda', 'cochinchina', 'sulu', 'makassar', 'banda', 'luzon', 'hainan'], bengal: ['acheh', 'dondra', 'comorin', 'malacca'], arabianSea: ['guardafui', 'ormuz', 'comorin', 'babmandeb'], eastAfrica: ['guardafui', 'mocambique', 'natal'], westAfrica: ['verde', 'gulfguinea', 'gibraltar', 'azores', 'cape'], mediterranean: ['gibraltar', 'finisterre', 'sicily', 'matapan', 'cretewest', 'hellespont', 'bosphorus'], northSea: ['finisterre', 'channel', 'skagen', 'sund'], caribbean: ['windward', 'leeward', 'yucatan', 'florida', 'corrientes', 'tehuan'], southAmerica: ['sanroque', 'frio', 'parinas', 'horn'] };
const PACIFIC = new Set(['panama', 'huatulco', 'callao', 'paita']), RED_SEA = new Set(['jeddah', 'suez', 'massawa']), BLACK = new Set(['caffa', 'trebizond']), BALTIC = new Set(['copenhagen', 'lubeck', 'danzig', 'reval', 'stockholm']), OCEAN = new Set(['lisbon', 'porto', 'seville']);
const exits = (p: PortDef) => PACIFIC.has(p.id) ? ['parinas', 'corrientes', 'tehuan'] : RED_SEA.has(p.id) ? ['babmandeb'] : BLACK.has(p.id) ? ['bosphorus'] : BALTIC.has(p.id) ? ['sund'] : OCEAN.has(p.id) ? ['gibraltar', 'finisterre', 'azores', 'verde'] : EXITS[p.region].filter((n) => !['parinas', 'corrientes', 'tehuan'].includes(n));
const basin = (p: PortDef) => PACIFIC.has(p.id) ? 'pacific' : RED_SEA.has(p.id) ? 'red' : BLACK.has(p.id) ? 'black' : BALTIC.has(p.id) ? 'baltic' : OCEAN.has(p.id) ? 'ocean' : p.region;
const seaCache = new Map<string, number>();
function sea(a: PortDef, b: PortDef) {
  const key = a.id < b.id ? `${a.id}/${b.id}` : `${b.id}/${a.id}`, hit = seaCache.get(key);
  if (hit !== undefined) return hit;
  let best = basin(a) === basin(b) || (miles(a, b) < 900 && a.region === b.region && !PACIFIC.has(a.id) && !PACIFIC.has(b.id)) ? miles(a, b) * 1.2 : Infinity;
  for (const x of exits(a)) for (const y of exits(b)) { const i = names.indexOf(x), j = names.indexOf(y); best = Math.min(best, miles(a, at[i]) + D[i][j] + miles(at[j], b)); }
  seaCache.set(key, best);
  return best;
}
/** A fair average wind: half the passage with it behind the beam, half close to it. */
const knots = (s: Ship) => (shipKnots(s, 0, { from: 120, force: 4.5 }) + shipKnots(s, 0, { from: 50, force: 4.5 })) / 2;

function fit(st: GameState, id: string) {
  const d = SHIP[id], s = st.fleet[0];
  Object.assign(s, { def: id, crew: Math.round(d.minCrew * 1.3), sick: 0, hull: d.durability, maxHull: d.durability, fouling: 0, guns: 0, cargo: [], water: 0, food: 0, fresh: 0 });
  st.fleet = [s];
  return s;
}
/** Hold left for cargo after stores for the passage, and what the passage costs in food and pay. */
function voyage(s: Ship, nm: number) {
  const days = nm / (knots(s) * 24), stores = (s.crew / 10) * (days * 1.3 + 4) * 2.3;
  return { days, room: Math.floor(SHIP[s.def].hold - stores / 4), cost: (s.crew / 10) * (days * 1.3 + 4) * 3 + s.crew * days * DAY_WAGE };
}
type Leg = { a: PortDef; b: PortDef; good: string; qty: number; out: number; gain: number; days: number; nm: number };
function bestLeg(st: GameState, s: Ship, a: PortDef, purse: number, to: PortDef[]): Leg | null {
  let best: Leg | null = null;
  for (const b of to) {
    if (a === b) continue;
    const nm = sea(a, b), v = voyage(s, nm);
    if (v.room < 5) continue;
    for (const g of goodsFor(st, a.id)) for (const part of [0.3, 0.6, 1]) {
      const qty = Math.floor(v.room * part), out = quoteBuy(st, a.id, g.id, qty);
      if (qty < 1 || out + v.cost > purse) break;
      const gain = quoteSell(st, b.id, g.id, qty) - out - v.cost, days = v.days + 3;
      if (!best || gain / days > best.gain / best.days) best = { a, b, good: g.id, qty, out, gain, days, nm };
    }
  }
  return best;
}
const show = (l: Leg) => `${l.a.name}→${l.b.name} ${GOOD[l.good].name}×${l.qty}: ${(l.gain / l.days).toFixed(0)} gold a day, ${(l.gain / l.out * 100).toFixed(0)}% on ${l.out} gold, ${l.days.toFixed(0)} days, ${l.nm.toFixed(0)} nm`;

{ // 1. A rich captain with a big ship: is any single leg far above the rest?
  const st = newGame('haiyue', 1), s = fit(st, 'nau');
  const byPort = PORTS.map((p) => bestLeg(st, s, p, 1e7, PORTS)).filter((l): l is Leg => !!l && l.gain > 0).sort((x, y) => y.gain / y.days - x.gain / x.days);
  const rate = byPort.map((l) => l.gain / l.days), mid = rate[Math.floor(rate.length / 2)];
  const asia = PORTS.slice(0, live.ports).map((p) => bestLeg(st, s, p, 1e7, PORTS.slice(0, live.ports))).filter((l): l is Leg => !!l).map((l) => l.gain / l.days).sort((x, y) => y - x);
  console.log(`best leg out of each port, nau of ${SHIP.nau.hold} hold: ${byPort.length}/${PORTS.length} ports pay, median ${mid.toFixed(0)} gold a day, top ${rate[0].toFixed(0)} (today's Asia alone: median ${asia[Math.floor(asia.length / 2)].toFixed(0)}, top ${asia[0].toFixed(0)})`);
  for (const l of byPort.slice(0, 8)) console.log('   ', show(l));
  if (rate[0] > asia[0] * 2) bad.push(`the best leg pays ${(rate[0] / asia[0]).toFixed(1)} times the best leg in the live Asia`);
  const boat = fit(newGame('haiyue', 1), 'barca');
  const dead = PORTS.filter((p) => !byPort.some((l) => l.a === p) && !((bestLeg(st, boat, p, 1e7, PORTS)?.gain ?? 0) > 0));
  if (dead.length) bad.push(`nothing pays out of ${dead.map((p) => p.name).join(' ')}`);
  const margin = byPort.map((l) => l.gain / l.out).sort((x, y) => y - x);
  console.log(`profit on the money laid out: median ${(margin[Math.floor(margin.length / 2)] * 100).toFixed(0)}%, top ${(margin[0] * 100).toFixed(0)}%`);
  const loops: { rate: number; text: string }[] = [];
  for (const a of PORTS) for (const b of PORTS) if (a.id < b.id) { const x = bestLeg(st, s, a, 1e7, [b]), y = bestLeg(st, s, b, 1e7, [a]); if (x && y) loops.push({ rate: (x.gain + y.gain) / (x.days + y.days), text: `${a.name}⇄${b.name} ${GOOD[x.good].name} / ${GOOD[y.good].name}, ${x.nm.toFixed(0)} nm` }); }
  loops.sort((x, y) => y.rate - x.rate);
  console.log('best there-and-back pairs at calm prices:', loops.slice(0, 5).map((l) => `${l.text} ${l.rate.toFixed(0)}`).join('; '));
}

{ // 2. Which goods carry the profit? One good behind most best legs means the rest are scenery.
  const st = newGame('haiyue', 1), s = fit(st, 'nau'), count: Record<string, number> = {};
  for (const p of PORTS) { const l = bestLeg(st, s, p, 1e7, PORTS); if (l) count[l.good] = (count[l.good] ?? 0) + 1; }
  const top = Object.entries(count).sort((x, y) => y[1] - x[1]);
  console.log(`goods that are some port's best cargo: ${top.length} of ${GOODS.length}; most often ${top.slice(0, 6).map(([g, n]) => `${GOOD[g].name}${n}`).join(' ')}`);
  if (top[0][1] > PORTS.length * 0.25) bad.push(`${GOOD[top[0][0]].name} is the best cargo of ${top[0][1]} ports`);
}

{ // 3. A beginner who only makes short hops: 1,500 gold and the smallest ship sold in the region, one year.
  const HOP = 1200;
  for (const r of REGIONS) {
    const home = PORTS.filter((p) => p.region === r), cheap = SHIPS.filter((d) => d.regions.includes(r) && home.some((p) => p.industry >= d.needsIndustry)).sort((x, y) => x.price - y.price);
    const ends: number[] = [], rates: number[] = []; let stuck = 0, trips = 0;
    for (const start of home) {
      const st = newGame('haiyue', 1 + home.indexOf(start)), s = fit(st, cheap[0].id);
      let purse = 1500, day = 0, here = start; const been = new Set([start.id]);
      while (day < 365) {
        const l = bestLeg(st, s, here, purse, PORTS.filter((p) => sea(here, p) <= HOP));
        if (!l || l.gain <= 0) {
          // Nothing pays from here: sail light to the nearest harbour not tried since the last sale.
          const next = PORTS.filter((p) => !been.has(p.id) && sea(here, p) <= HOP).sort((x, y) => sea(here, x) - sea(here, y))[0], v = next && voyage(s, sea(here, next));
          if (!next || !v || v.cost > purse) { stuck++; break; }
          purse -= v.cost; day += v.days + 1; here = next; been.add(next.id); continue;
        }
        const depth = (id: string) => depthOf(st.ports[id].commerce, l.good);
        purse += l.gain; day += l.days; trips++;
        st.ports[l.a.id].pressure[l.good] = (st.ports[l.a.id].pressure[l.good] ?? 0) + l.qty / depth(l.a.id);
        st.ports[l.b.id].pressure[l.good] = (st.ports[l.b.id].pressure[l.good] ?? 0) - l.qty / depth(l.b.id);
        for (let d = 0; d < l.days; d++) marketDay(st);
        st.hour += Math.round(l.days) * 24; here = l.b; been.clear(); been.add(here.id);
      }
      ends.push(purse); rates.push((purse - 1500) / Math.max(1, day));
    }
    ends.sort((x, y) => x - y);
    console.log(`${r.padEnd(13)} ${String(home.length).padStart(2)} ports, starts in ${cheap[0].name}: after a year median ${ends[Math.floor(ends.length / 2)].toFixed(0)}, worst ${ends[0].toFixed(0)}, best ${ends[ends.length - 1].toFixed(0)} gold; stuck ${stuck}; ${(trips / home.length).toFixed(0)} trips`);
    if (stuck > home.length * 0.2) bad.push(`${r}: a beginner gets stuck in ${stuck} of ${home.length} ports`);
    if (ends[Math.floor(ends.length / 2)] < 3000) bad.push(`${r}: the middling beginner ends the year with ${ends[Math.floor(ends.length / 2)].toFixed(0)} gold`);
  }
}
for (const b of bad) console.log('  FAULT', b);
console.log(`${bad.length ? 'FAIL' : 'PASS'} world trade: ${bad.length} faults`);
process.exitCode = bad.length ? 1 : 0;
