#!/usr/bin/env node
// Usage: node apps/thane-war-3/bench/compare.mjs [--scenario name]
// Runs run.mjs for II and III in separate child processes (each loads its own copy of the sim),
// prints one markdown table per scenario and writes bench/results.json.
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const APPS = [
  ['thane-war-2', 'II'],
  ['thane-war-3', 'III'],
];
const runner = fileURLToPath(new URL('./run.mjs', import.meta.url));
const extra = process.argv.slice(2);

function runApp(app) {
  const p = spawnSync(process.execPath, [runner, '--app', app, '--json', ...extra], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    timeout: 15 * 60 * 1000,
  });
  try {
    return JSON.parse(p.stdout);
  } catch {
    const why = p.error ? String(p.error) : `exit ${p.status}${p.signal ? ` (${p.signal})` : ''}`;
    return { app, ok: false, error: `${why}\n${(p.stderr || p.stdout || '').trim()}`, results: {} };
  }
}

const runs = Object.fromEntries(APPS.map(([app]) => [app, runApp(app)]));
for (const [app, label] of APPS) {
  const r = runs[app];
  if (!r.ok) console.log(`> **${label} (${app}) failed to load:**\n> ${r.error.split('\n').slice(0, 6).join('\n> ')}\n`);
}

const fmt = (v) => (v === undefined ? '' : v === null ? 'never' : String(v));
function change(a, b) {
  if (typeof a === 'boolean' || typeof b === 'boolean') return a === b ? '' : 'differs';
  if (typeof a !== 'number' || typeof b !== 'number') return a === b ? '' : 'n/a';
  const d = b - a;
  if (d === 0) return '0';
  const sign = d > 0 ? '+' : '';
  const pct = a !== 0 ? ` (${sign}${((d / a) * 100).toFixed(0)}%)` : '';
  return `${sign}${Number(d.toFixed(4))}${pct}`;
}

const names = [...new Set(APPS.flatMap(([app]) => Object.keys(runs[app].results)))];
for (const name of names) {
  const [a, b] = APPS.map(([app]) => runs[app].results[name] ?? {});
  console.log(`### ${name}\n`);
  for (const [app, label] of APPS) {
    const e = runs[app].results[name]?.error;
    if (e) console.log(`${label} errored: \`${e.split('\n')[0]}\`\n`);
  }
  const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => k !== 'error');
  if (keys.length === 0) continue;
  console.log('| metric | II | III | change |\n|---|---:|---:|---:|');
  for (const k of keys) console.log(`| ${k} | ${fmt(a[k])} | ${fmt(b[k])} | ${change(a[k], b[k])} |`);
  console.log('');
}

const outFile = fileURLToPath(new URL('./results.json', import.meta.url));
writeFileSync(outFile, JSON.stringify({ generatedAt: new Date().toISOString(), runs }, null, 2) + '\n');
console.log(`Wrote ${outFile}`);
