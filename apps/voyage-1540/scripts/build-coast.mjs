// Builds src/world3d/coastData.ts from Natural Earth 1:50m land (public domain).
//
//   node scripts/build-coast.mjs <path/to/ne_50m_land.geojson> [tolerance] [minArea]
//
// Source: https://github.com/nvkelso/natural-earth-vector  geojson/ne_50m_land.geojson
// Steps: read rings -> drop Antarctica and specks -> Visvalingam-Whyatt simplify ->
// quantise to 1/200 degree -> delta + zigzag varint -> base64 inside a .ts module.
// The decoder lives in src/world3d/coast.ts.

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const src = process.argv[2];
if (!src) {
  console.error('usage: node scripts/build-coast.mjs <ne_50m_land.geojson> [tolerance=0.00004] [minArea=0]');
  process.exit(1);
}
/** Triangle area (square degrees) below which a vertex is dropped. */
const TOLERANCE = Number(process.argv[3] ?? 0.00004);
/** Rings smaller than this (square degrees) are dropped altogether. */
const MIN_AREA = Number(process.argv[4] ?? 0);
const Q = 200; // quanta per degree
const SOUTH_LIMIT = -60; // rings wholly south of this are left out (Antarctica)

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, '..', 'src', 'world3d', 'coastData.ts');

const geo = JSON.parse(readFileSync(src, 'utf8'));

/** @type {number[][][]} */
const rings = [];
for (const f of geo.features) {
  const g = f.geometry;
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
  for (const poly of polys) for (const ring of poly) rings.push(ring);
}

function ringArea(r) {
  let a = 0;
  for (let i = 0, n = r.length; i < n; i++) {
    const p = r[i], q = r[(i + 1) % n];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return Math.abs(a) / 2;
}

function triArea(a, b, c) {
  return Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2;
}

/** Visvalingam-Whyatt on a closed ring, with a binary heap. Keeps at least `keep` points. */
function simplify(ring, tol, keep) {
  const n = ring.length;
  if (n <= keep) return ring;
  const prev = new Int32Array(n), next = new Int32Array(n);
  const area = new Float64Array(n);
  const alive = new Uint8Array(n).fill(1);
  // Points on the antimeridian or at the pole seam must stay, or split polygons gape.
  const pinned = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    prev[i] = (i + n - 1) % n; next[i] = (i + 1) % n;
    if (Math.abs(Math.abs(ring[i][0]) - 180) < 1e-6) pinned[i] = 1;
  }
  const heap = []; // [area, index, stamp]
  const stamp = new Int32Array(n);
  const push = (i) => {
    area[i] = pinned[i] ? Infinity : triArea(ring[prev[i]], ring[i], ring[next[i]]);
    stamp[i]++;
    const item = [area[i], i, stamp[i]];
    heap.push(item);
    let k = heap.length - 1;
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (heap[p][0] <= heap[k][0]) break;
      [heap[p], heap[k]] = [heap[k], heap[p]]; k = p;
    }
  };
  const pop = () => {
    const top = heap[0], last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      let k = 0;
      for (;;) {
        const l = 2 * k + 1, r = l + 1;
        let m = k;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === k) break;
        [heap[m], heap[k]] = [heap[k], heap[m]]; k = m;
      }
    }
    return top;
  };
  for (let i = 0; i < n; i++) push(i);
  let left = n;
  while (heap.length && left > keep) {
    const [a, i, s] = pop();
    if (!alive[i] || s !== stamp[i]) continue;
    if (a > tol) break;
    alive[i] = 0; left--;
    const p = prev[i], q = next[i];
    next[p] = q; prev[q] = p;
    push(p); push(q);
  }
  const outRing = [];
  for (let i = 0; i < n; i++) if (alive[i]) outRing.push(ring[i]);
  return outRing;
}

let inPts = 0, outPts = 0, dropped = 0;
const kept = [];
for (let ring of rings) {
  // GeoJSON repeats the first point at the end.
  if (ring.length > 1) {
    const a = ring[0], b = ring[ring.length - 1];
    if (a[0] === b[0] && a[1] === b[1]) ring = ring.slice(0, -1);
  }
  inPts += ring.length;
  let maxLat = -90;
  for (const p of ring) if (p[1] > maxLat) maxLat = p[1];
  if (maxLat < SOUTH_LIMIT) { dropped++; continue; }
  if (ringArea(ring) < MIN_AREA) { dropped++; continue; }
  const s = simplify(ring, TOLERANCE, 4);
  // Quantise and remove repeats.
  const q = [];
  for (const p of s) {
    const x = Math.round((p[0] + 180) * Q), y = Math.round((p[1] + 90) * Q);
    const m = q.length;
    if (m && q[m - 2] === x && q[m - 1] === y) continue;
    q.push(x, y);
  }
  if (q.length >= 4 && q[0] === q[q.length - 2] && q[1] === q[q.length - 1]) q.length -= 2;
  if (q.length < 6) { dropped++; continue; }
  kept.push(q);
  outPts += q.length / 2;
}
// Biggest rings first: it makes no difference to the decoder, but reads better in a dump.
kept.sort((a, b) => b.length - a.length);

const bytes = [];
const varint = (v) => { while (v >= 0x80) { bytes.push((v & 0x7f) | 0x80); v >>>= 7; } bytes.push(v); };
const zig = (v) => (v < 0 ? -2 * v - 1 : 2 * v);
// Header: magic, version, quanta per degree, ring count.
bytes.push(0x43, 0x31, 0x35, 0x34); // "C154"
varint(1); varint(Q); varint(kept.length);
for (const q of kept) {
  varint(q.length / 2);
  varint(q[0]); varint(q[1]);
  for (let i = 2; i < q.length; i += 2) {
    varint(zig(q[i] - q[i - 2]));
    varint(zig(q[i + 1] - q[i - 1]));
  }
}
const b64 = Buffer.from(bytes).toString('base64');

const text = `// Generated by scripts/build-coast.mjs. Do not edit by hand.
// Coastlines: Natural Earth 1:50m land, public domain (naturalearthdata.com).
// ${kept.length} rings, ${outPts} points, 1/${Q} degree quanta, zigzag varint deltas, base64.
export const COAST_RINGS = ${kept.length};
export const COAST_POINTS = ${outPts};
export const COAST_B64 =
  '${b64}';
`;
writeFileSync(out, text);
console.log(`rings in ${rings.length}, dropped ${dropped}, kept ${kept.length}`);
console.log(`points in ${inPts}, out ${outPts}`);
console.log(`binary ${bytes.length} bytes, file ${text.length} bytes -> ${out}`);
