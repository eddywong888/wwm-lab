// Checks the switched-off world data (src/data/world) together with the live lists, on the real coast and route code.
//   node scripts/world-check.ts                 data, coast, sites, and one far port per region
//   node scripts/world-check.ts routes 0 8      加勒 to every port, part 0 of 8 (a search takes 1 to 4 seconds)
//   WORLD_ROUTE=/path/route.ts node ...         the same, on another copy of the route module
import { pathToFileURL } from 'node:url';
import { GOOD, GOODS } from '../src/data/goods.ts';
import { ITEM, ITEMS, SHELVES } from '../src/data/items.ts';
import { OFFICERS } from '../src/data/officers.ts';
import { PORT, PORTS } from '../src/data/ports.ts';
import { SHIPS } from '../src/data/ships.ts';
import { SITES } from '../src/data/sites.ts';
import type { ItemDef, LonLat, RegionId } from '../src/data/types.ts';
import { leads, MARCH_MILES } from '../src/sim/explore.ts';
import { newGame } from '../src/sim/newGame.ts';
import { miles } from '../src/sim/sailing.ts';
import { sellsHere } from '../src/sim/trade.ts';
import { coastDistance, isLand } from '../src/world3d/coast.ts';
import { combineWorld } from './world-combine.ts';

const live = combineWorld();
const { findRoute, gateOf, routeMiles } = await import(process.env.WORLD_ROUTE ? pathToFileURL(process.env.WORLD_ROUTE).href : '../src/sim/route.ts') as typeof import('../src/sim/route.ts');
const bad: string[] = [];
const fail = (what: string) => { bad.push(what); };
const need = (ok: unknown, what: string) => { if (!ok) fail(what); };
const REGIONS: RegionId[] = ['eastAsia', 'nusantara', 'bengal', 'arabianSea', 'eastAfrica', 'westAfrica', 'mediterranean', 'northSea', 'caribbean', 'southAmerica'];
const HUB = 'galle';

const routes = process.argv[2] === 'routes';
if (routes) {
  const part = Number(process.argv[3] ?? 0), parts = Number(process.argv[4] ?? 1);
  const list = PORTS.filter((p, i) => p.id !== HUB && i % parts === part);
  let reached = 0, slow = 0, far = 0;
  for (const p of list) {
    const t = performance.now();
    try {
      const from = gateOf(HUB), r = findRoute(from, gateOf(p.id));
      if (r) { reached++; far = Math.max(far, routeMiles(from, r)); } else fail(`no sea route from ${PORT[HUB].name} to ${p.name} (${p.id})`);
    } catch (e) { fail(`${p.name} (${p.id}): ${(e as Error).message}`); }
    slow = Math.max(slow, performance.now() - t);
  }
  finish(`routes part ${part} of ${parts}: ${reached}/${list.length} ports reached from ${PORT[HUB].name}, farthest ${far.toFixed(0)} nm, slowest search ${(slow / 1000).toFixed(1)}s`);
} else {
  data(); text(); places(); farPorts();
  const new_ = (n: number, k: keyof typeof live) => `${n} (${live[k]} live + ${n - live[k]} new)`;
  console.log(`ports ${new_(PORTS.length, 'ports')}, goods ${new_(GOODS.length, 'goods')}, sites ${new_(SITES.length, 'sites')} of which villages ${SITES.filter((s) => s.kind === 'village').length}`);
  console.log(`items ${new_(ITEMS.length, 'items')}, ship types ${new_(SHIPS.length, 'ships')}, officers for hire ${OFFICERS.filter((o) => !o.storyOnly).length} of ${OFFICERS.length}`);
  finish('world data');
}

function finish(what: string) {
  for (const b of bad.slice(0, 60)) console.log('  FAULT', b);
  if (bad.length > 60) console.log(`  ... and ${bad.length - 60} more`);
  console.log(`${bad.length ? 'FAIL' : 'PASS'} ${what}: ${bad.length} fault${bad.length === 1 ? '' : 's'}`);
  process.exitCode = bad.length ? 1 : 0;
}

function data() {
  const lists = { port: PORTS, good: GOODS, site: SITES, item: ITEMS, ship: SHIPS, officer: OFFICERS };
  for (const [k, list] of Object.entries(lists)) for (const key of ['id', 'name'] as const) {
    const seen = new Set<string>();
    for (const x of list) { need(!seen.has(x[key]), `two ${k}s share the ${key} ${x[key]}`); seen.add(x[key]); }
  }
  for (const [what, n, want] of [['ports', PORTS.length, 130], ['goods', GOODS.length, 100], ['sites', SITES.length, 150], ['villages', SITES.filter((s) => s.kind === 'village').length, 100], ['items', ITEMS.length, 200], ['ships', SHIPS.length, 25], ['officers for hire', OFFICERS.filter((o) => !o.storyOnly).length, 60]] as [string, number, number][]) need(n >= want, `only ${n} ${what}, target ${want}`);

  const st = newGame('haiyue', 1);
  for (const p of PORTS) {
    need(REGIONS.includes(p.region), `${p.id}: region ${p.region}`);
    need(p.commerce >= 50 && p.commerce <= 1000 && p.industry >= 0 && p.industry <= 1000, `${p.id}: commerce or industry out of range`);
    need(new Set(p.facilities).size === p.facilities.length, `${p.id}: a facility twice`);
    for (const f of ['market', 'shipyard', 'tavern', 'inn'] as const) need(p.facilities.includes(f), `${p.id}: no ${f}`);
    for (const g of [...p.sells.map((s) => s.good), ...p.wants]) need(GOOD[g], `${p.id}: unknown good ${g}`);
    for (const s of p.sells) need(!p.wants.includes(s.good), `${p.id}: sells and wants ${s.good}`);
    need(p.sells.length && p.wants.length, `${p.id}: nothing to buy or nothing wanted`);
    need(p.sells.some((s) => sellsHere(st, p.id, s.good)), `${p.id}: empty market at the start`);
    need(p.facilities.includes('itemShop') === !!SHELVES[p.id]?.length, `${p.id}: item shop and shelf do not match`);
  }
  for (const r of REGIONS) {
    need(PORTS.some((p) => p.region === r), `${r}: no port`);
    need(SITES.some((s) => s.region === r), `${r}: no site`);
    const yards = PORTS.filter((p) => p.region === r);
    need(SHIPS.some((s) => s.regions.includes(r) && s.needsIndustry === 0), `${r}: no ship a poor yard can build`);
    for (const s of SHIPS.filter((x) => x.regions.includes(r))) need(yards.some((p) => p.industry >= s.needsIndustry - 150), `${s.id}: no yard in ${r} comes near the industry it needs`);
  }
  for (const g of GOODS) {
    const sold = PORTS.filter((p) => sellsHere(st, p.id, g.id));
    need(PORTS.some((p) => p.sells.some((s) => s.good === g.id)), `${g.id}: sold nowhere`);
    need(PORTS.some((p) => p.wants.includes(g.id)), `${g.id}: wanted nowhere`);
    for (const r of g.sources) need(REGIONS.includes(r), `${g.id}: source ${r}`);
    for (const p of sold) need(g.basePrice > 0, `${g.id}: price at ${p.id}`);
  }
  for (const p of PORTS.slice(live.ports)) for (const g of GOODS) for (const n of g.contrabandIn ?? []) if (p.nation === n) need(!p.sells.some((s) => s.good === g.id), `${p.id}: sells its own contraband ${g.id}`);

  const rewards = new Map<string, string>();
  for (const s of SITES) if (s.reward) { need(ITEM[s.reward], `${s.id}: unknown reward ${s.reward}`); need(!rewards.has(s.reward), `${s.reward}: found twice`); rewards.set(s.reward, s.id); }
  for (const [p, ids] of Object.entries(SHELVES)) { need(PORT[p], `shelf for unknown port ${p}`); need(new Set(ids).size === ids.length, `${p}: an item twice on the shelf`); for (const id of ids) { need(ITEM[id], `${p}: unknown item ${id}`); if (ITEM[id]) need(ITEM[id].price > 0, `${p}: sells the find ${id}`); } }
  const newItems = ITEMS.slice(live.items);
  for (const x of newItems) {
    const shelved = Object.values(SHELVES).some((ids) => ids.includes(x.id));
    need(shelved || rewards.has(x.id), `${x.id}: cannot be bought or found`);
    need(x.kind !== 'consumable', `${x.id}: the engine has no use for a new consumable`);
    need(Object.keys(x.effect).length, `${x.id}: no effect`);
    price(x);
  }
  for (const s of SHIPS.slice(live.ships)) {
    need(s.minCrew < s.maxCrew && s.hold > 0 && s.regions.every((r) => REGIONS.includes(r)), `${s.id}: crew, hold or region`);
    for (const k of ['speed', 'turning', 'windward', 'durability', 'hold', 'price'] as const) { const old = SHIPS.slice(0, live.ships).map((x) => x[k]); need(s[k] >= Math.min(...old) * 0.8 && s[k] <= Math.max(...old) * 1.2, `${s.id}: ${k} ${s[k]} is off the existing scale`); }
  }
  for (const o of OFFICERS) {
    need(PORT[o.homePort], `${o.id}: home port ${o.homePort}`);
    const sum = Object.values(o.skills).reduce((a, b) => a + b, 0);
    need(Object.values(o.skills).every((v) => v >= 0 && v <= 100) && sum >= 190 && sum <= 310, `${o.id}: skills add up to ${sum}`);
    need(o.wage >= 20 && o.wage <= 45 && o.fameNeeded <= 60, `${o.id}: wage or fame`);
  }
}

function price(x: ItemDef) {
  const cap = { attack: 17, defence: 15, sailing: 14, lore: 13, trade: 12, charm: 10, combat: 12, blade: 12 }, weight = { attack: 7.5, defence: 9.5, sailing: 12, trade: 9, lore: 10, charm: 10, combat: 12, blade: 12 };
  const e = Object.entries(x.effect) as [keyof typeof cap, number][];
  for (const [k, v] of e) need(v > 0 && v <= cap[k], `${x.id}: ${k} ${v} is above the scale`);
  if (!x.price) return;
  const fair = x.kind === 'gift' ? e.reduce((n, [, v]) => n + v, 0) * 125 : e.reduce((n, [k, v]) => n + weight[k] * v * v, 0);
  need(x.price > fair * 0.55 && x.price < fair * 1.8, `${x.id}: ${x.price} gold against a fair ${fair.toFixed(0)}`);
}

function text() {
  const lines: [string, string][] = [...PORTS.slice(live.ports).map((p) => [p.id, p.blurb]), ...GOODS.slice(live.goods).map((g) => [g.id, g.note]), ...SITES.slice(live.sites).map((s) => [s.id, s.text]), ...ITEMS.slice(live.items).map((i) => [i.id, i.note]), ...SHIPS.slice(live.ships).map((s) => [s.id, s.note]), ...OFFICERS.slice(live.officers).map((o) => [o.id, o.bio])] as [string, string][];
  const seen = new Map<string, string>(), opening = new Map<string, string>();
  for (const [id, t] of lines) {
    need(!seen.has(t), `${id} and ${seen.get(t)} share a line`); seen.set(t, id);
    const start = t.slice(0, 5);
    need(!opening.has(start), `${id} and ${opening.get(start)} open the same way: ${start}`); opening.set(start, id);
    need(t.length >= 6 && t.length <= 56, `${id}: line of ${t.length} characters`);
    need(!/[,;:!?()"']|\.(?!\d)|[A-Za-z]/.test(t), `${id}: half-width punctuation or Latin letters in 「${t}」`);
    need(/[。？！”]$/.test(t), `${id}: line has no full stop`);
    need(!/烟草|烟斗|辣椒|番茄|土豆|马铃薯|澳门|马尼拉|长崎|巴达维亚|菲律宾|印度尼西亚|泰国|越南|意大利人|德国/.test(t), `${id}: a thing or name out of its time in 「${t}」`);
    need(!/奴隶|黑奴/.test(t) || !GOOD[id], `${id}: people as goods`);
  }
  for (const g of GOODS) need(!/奴/.test(g.name), `${g.id}: people as goods`);
}

function places() {
  const N = 6, W = 360 * N, H = 180 * N, sea = new Uint8Array(W * H), label = new Int32Array(W * H);
  const lon = (c: number) => ((c % W) + 0.5) / N - 180, lat = (c: number) => (Math.floor(c / W) + 0.5) / N - 90, cell = (p: LonLat) => Math.floor((p.lat + 90) * N) * W + Math.floor((p.lon + 180) * N);
  for (let c = 0; c < W * H; c++) if (Math.abs(lat(c)) < 75) sea[c] = isLand(lon(c), lat(c)) ? 0 : 1;
  const sizes = [0];
  for (let s = 0; s < W * H; s++) if (sea[s] && !label[s]) {
    const id = sizes.length, q = [s]; let n = 0; label[s] = id;
    while (q.length) { const c = q.pop()!; n++; const x = c % W; for (const k of [c - x + ((x + 1) % W), c - x + ((x + W - 1) % W), c + W, c - W]) if (k >= 0 && k < W * H && sea[k] && !label[k]) { label[k] = id; q.push(k); } }
    sizes.push(n);
  }
  const gates = new Map<string, LonLat>(), shore: string[] = [];
  for (const p of PORTS) {
    const d = coastDistance(p.lon, p.lat, 2);
    if (d > 0.35) shore.push(`${p.name}${d.toFixed(2)}`);
    // Banda is live already and too small for the coast data, so only the new ports are held to this.
    if (PORTS.indexOf(p) >= live.ports) { need(d < 0.9, `${p.id}: ${d.toFixed(2)} degrees from the coast`); need(isLand(p.lon, p.lat) || d < 0.25, `${p.id}: stands in open water, ${d.toFixed(2)} degrees out`); }
    try { const g = gateOf(p.id); gates.set(p.id, g); const off = miles(p, g); need(off < 75, `${p.id}: sea gate ${off.toFixed(0)} nm away`); if (off > 35) shore.push(`${p.name} gate ${off.toFixed(0)}nm`); } catch (e) { fail(`${p.id}: ${(e as Error).message}`); }
  }
  console.log(`far from the drawn coast, by degrees or gate: ${shore.join(' ') || 'none'}`);
  for (const [i, a] of PORTS.entries()) for (const b of PORTS.slice(i + 1)) if (Math.abs(a.lat - b.lat) < 0.5 && miles(a, b) < 8) fail(`${a.id} and ${b.id} are ${miles(a, b).toFixed(1)} nm apart`);

  const st = newGame('haiyue', 1); let sailed = 0, longest = 0;
  for (const s of SITES) {
    if (s.hidden) st.flags[`r.${s.id}`] = 1;
    const dy = Math.ceil((MARCH_MILES / 60) * N), dx = Math.ceil(dy / Math.cos((s.lat * Math.PI) / 180)), at = cell(s), spots: { pos: LonLat; c: number; d: number }[] = [];
    for (let y = -dy; y <= dy; y++) for (let x = -dx; x <= dx; x++) {
      const c = at + y * W + x; if (!sea[c] || sizes[label[c]] < 1500) continue;
      const pos = { lon: lon(c), lat: lat(c) }, d = miles(pos, s);
      if (d <= MARCH_MILES && coastDistance(pos.lon, pos.lat, 0.4) < 0.4) spots.push({ pos, c, d });
    }
    const seen = spots.sort((a, b) => a.d - b.d).filter((x) => { st.at = { kind: 'sea', pos: x.pos, heading: 0, anchored: true }; return leads(st).some((l) => l.site.id === s.id); });
    if (!seen.length) { fail(`${s.id}: ${spots.length ? 'always crowded out of the three leads' : 'no water within a march'}`); continue; }
    // The nearest cell is often a closed inlet, so a cell with sea all round it comes first.
    const go = seen.find((x) => [-1, 0, 1].every((y) => [-1, 0, 1].every((k) => sea[x.c + y * W + k]))) ?? seen[0], near = PORTS.filter((p) => gates.has(p.id) && label[cell(gates.get(p.id)!)] === label[go.c]).sort((a, b) => miles(gates.get(a.id)!, go.pos) - miles(gates.get(b.id)!, go.pos)).slice(0, 3);
    const r = near.map((p) => findRoute(gates.get(p.id)!, go.pos)).find(Boolean);
    if (!r) { fail(`${s.id}: no route from ${near.map((p) => p.id).join(', ') || 'any port'}`); continue; }
    sailed++; longest = Math.max(longest, miles(gates.get(near[0].id)!, go.pos));
  }
  console.log(`sites a ship can sail to and search with nothing else found yet: ${sailed}/${SITES.length}, farthest from a port ${longest.toFixed(0)} nm`);
}

function farPorts() {
  for (const id of ['matsumae', 'havana', 'callao', 'caffa', 'danzig', 'antwerp']) {
    if (!PORT[id]) { fail(`sample port ${id} is gone`); continue; }
    try { const r = findRoute(gateOf(HUB), gateOf(id)); if (!r) fail(`no sea route from ${PORT[HUB].name} to ${PORT[id].name} (${id})`); } catch (e) { fail(`route to ${PORT[id].name}: ${(e as Error).message}`); }
  }
}
