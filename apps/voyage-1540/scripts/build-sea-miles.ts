// Works out the shortest sea course between every two ports and writes src/data/seaMiles.ts. Run again after adding or moving a port. Takes several minutes.
import { writeFileSync } from 'node:fs';
import { PORTS } from '../src/data/ports.ts';
import { floodMiles, gateOf } from '../src/sim/route.ts';

const DIGITS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/', gates = PORTS.map((p) => gateOf(p.id));
let out = '';
for (let i = 1; i < PORTS.length; i++) {
  const t = Date.now(), row = floodMiles(gates[i], gates.slice(0, i));
  row.forEach((d, j) => { if (d === null) throw new Error(`${PORTS[i].name} cannot reach ${PORTS[j].name}`); const n = Math.max(1, Math.round(d / 5)); if (n > 4095) throw new Error(`${PORTS[i].name} to ${PORTS[j].name}: ${d}`); out += DIGITS[n >> 6] + DIGITS[n & 63]; });
  if (i % 20 === 1) console.log(`${i}/${PORTS.length - 1} ${PORTS[i].name} ${Date.now() - t} ms`);
}
writeFileSync(new URL('../src/data/seaMiles.ts', import.meta.url), `// Made by scripts/build-sea-miles.ts. Two characters a pair, in units of five sea miles; see sim/distance.ts.\nexport const SEA_PORTS = '${PORTS.map((p) => p.id).join(',')}';\nexport const SEA_MILES = '${out}';\n`);
console.log(`wrote ${out.length} characters for ${out.length / 2} pairs`);
