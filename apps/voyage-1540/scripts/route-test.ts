import { PORT, PORTS } from '../src/data/ports.ts';
import { newGame } from '../src/sim/newGame.ts';
import { findRoute, followHour, gateOf, routeDays, routeMiles } from '../src/sim/route.ts';
import { miles } from '../src/sim/sailing.ts';
import { isLand } from '../src/world3d/coast.ts';

const [part, parts] = [Number(process.argv[2] ?? 0), Number(process.argv[3] ?? 1)];
if (part === 0) console.log('gates (sea miles from town):', PORTS.map((p) => `${p.name}${miles(p, gateOf(p.id)).toFixed(0)}`).join(' '));
let hours = 0, ashore = 0; const where = new Set<string>();
let n = 0, ground = 0, slowest = 0, errSum = 0; const bad: string[] = [];
const pairs = PORTS.flatMap((a) => PORTS.filter((b) => b !== a).map((b) => [a.id, b.id])).filter((_, i) => i % parts === part);
for (const [a, b] of pairs) {
  const from = gateOf(a), t = performance.now(), route = findRoute(from, gateOf(b));
  slowest = Math.max(slowest, performance.now() - t);
  if (!route) { bad.push(`${PORT[a].name}→${PORT[b].name} no route`); continue; }
  const st = newGame('haiyue', n + 1), s = st.fleet[0];
  st.at = { kind: 'sea', pos: { ...from }, heading: 0, anchored: false };
  s.water = s.food = s.fresh = 1e5;
  const guess = routeDays(st, from, route), nm = routeMiles(from, route), h0 = st.hour, left = route.map((p) => ({ ...p }));
  while (left.length && st.hour - h0 < 24 * 150) {
    for (const e of followHour(st, left)) if (e.kind === 'aground') ground++;
    s.hull = s.maxHull; s.fouling = 0;
    if (st.at.kind === 'sea') { hours++; if (isLand(st.at.pos.lon, st.at.pos.lat)) { ashore++; where.add(`${st.at.pos.lon.toFixed(2)},${st.at.pos.lat.toFixed(2)}`); } }
  }
  if (left.length) bad.push(`${PORT[a].name}→${PORT[b].name} never arrived (${nm.toFixed(0)} nm)`);
  errSum += Math.abs((st.hour - h0) / 24 - guess) / Math.max(1, guess);
  n++;
}
console.log(`part ${part}: ${n}/${pairs.length} voyages, aground ${ground}, slowest route search ${slowest.toFixed(0)}ms, day estimate off by ${((errSum / n) * 100).toFixed(0)}% on average, problems: ${bad.length ? bad.slice(0, 8).join('; ') : 'none'}`);
console.log(`  hours drawn on land: ${ashore} of ${hours}`, [...where].slice(0, 6).join(' '));
process.exitCode = bad.length || ashore > hours * 0.0005 ? 1 : 0;
