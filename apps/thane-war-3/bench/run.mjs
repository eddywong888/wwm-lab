#!/usr/bin/env node
// Usage: node apps/thane-war-3/bench/run.mjs --app thane-war-2|thane-war-3 [--scenario name] [--json]
import './loader.mjs';
import { SCENARIOS } from './scenarios.mjs';
import { runScenario, TIMING_KEYS } from './metrics.mjs';

const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const app = opt('app');
const only = opt('scenario');
const asJson = args.includes('--json');

if (!['thane-war-2', 'thane-war-3'].includes(app)) {
  console.error('usage: run.mjs --app thane-war-2|thane-war-3 [--scenario name] [--json]');
  process.exit(2);
}
const scenarios = only ? SCENARIOS.filter((s) => s.name === only) : SCENARIOS;
if (scenarios.length === 0) {
  console.error(`unknown scenario "${only}"; have: ${SCENARIOS.map((s) => s.name).join(', ')}`);
  process.exit(2);
}

const out = { app, ok: true, error: null, results: {} };
let Game;
try {
  ({ Game } = await import(new URL(`../../${app}/src/game/game.ts`, import.meta.url).href));
} catch (e) {
  out.ok = false;
  out.error = `failed to load ${app}: ${e?.stack ?? e}`;
}

const stripTiming = (m) => Object.fromEntries(Object.entries(m).filter(([k]) => !TIMING_KEYS.includes(k)));

if (Game) {
  for (const sc of scenarios) {
    try {
      // Untimed warm-up run so the JIT has compiled the hot paths, then the measured run.
      // The two runs must agree on every non-timing metric (in-process determinism check).
      const warm = runScenario(Game, sc);
      const res = runScenario(Game, sc);
      res.deterministic = JSON.stringify(stripTiming(warm)) === JSON.stringify(stripTiming(res));
      out.results[sc.name] = res;
    } catch (e) {
      out.results[sc.name] = { error: String(e?.stack ?? e) };
    }
  }
}

if (asJson) {
  console.log(JSON.stringify(out, null, 2));
} else if (!out.ok) {
  console.error(out.error);
} else {
  console.log(`# ${app}`);
  const rows = Object.entries(out.results).map(([name, r]) => (r.error ? { scenario: name, error: r.error.split('\n')[0] } : { scenario: name, ...r }));
  const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  const cell = (v) => (v === undefined ? '' : v === null ? '-' : String(v));
  const widths = cols.map((c) => Math.max(c.length, ...rows.map((r) => cell(r[c]).length)));
  const line = (vals) => vals.map((v, i) => v.padStart(widths[i])).join('  ');
  console.log(line(cols));
  for (const r of rows) console.log(line(cols.map((c) => cell(r[c]))));
}
process.exit(out.ok ? 0 : 1);
