#!/usr/bin/env node
// Usage: node apps/thane-war-3/bench/bot-compare.mjs [--garrison small|big|both] [--mission name] [--ticks 9000]
// Runs bot.mjs for Thane War II and III in separate child processes and prints II vs III side
// by side per mission (and per garrison size), plus the per-wave arrival lines.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const APPS = [
  ['thane-war-2', 'II'],
  ['thane-war-3', 'III'],
];
const runner = fileURLToPath(new URL('./bot.mjs', import.meta.url));
const args = process.argv.slice(2);
const gi = args.indexOf('--garrison');
const garrisonArg = gi >= 0 ? args[gi + 1] : 'both';
const passthrough = gi >= 0 ? [...args.slice(0, gi), ...args.slice(gi + 2)] : args;
const garrisons = garrisonArg === 'both' ? ['small', 'big'] : [garrisonArg];

function runApp(app, garrison) {
  const p = spawnSync(process.execPath, [runner, '--app', app, '--garrison', garrison, '--json', ...passthrough], {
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

const KEYS = [
  ['firstContact', 'first enemy within 8 of start (tick)'],
  ['firstLoss', 'first player loss (tick)'],
  ['playerUnitsKilled', 'player units killed'],
  ['playerBuildingsDestroyed', 'player buildings destroyed'],
  ['enemyMilitaryLost', 'enemy military lost'],
  ['wavesLaunched', 'waves launched'],
  ['outcome', 'outcome'],
  ['outcomeTick', 'outcome tick'],
];
const fmt = (v) => (v === undefined ? '' : v === null ? '-' : String(v));

for (const garrison of garrisons) {
  const runs = Object.fromEntries(APPS.map(([app]) => [app, runApp(app, garrison)]));
  console.log(`## ${garrison} garrison\n`);
  for (const [app, label] of APPS) {
    if (runs[app].error) console.log(`> **${label} (${app}) failed:** ${runs[app].error.split('\n').slice(0, 4).join(' / ')}\n`);
  }
  const names = [...new Set(APPS.flatMap(([app]) => Object.keys(runs[app].results)))];
  for (const name of names) {
    const [a, b] = APPS.map(([app]) => runs[app].results[name] ?? {});
    console.log(`### ${name}\n`);
    for (const [app, label] of APPS) {
      const e = runs[app].results[name]?.error;
      if (e) console.log(`${label} errored: \`${e.split('\n')[0]}\`\n`);
    }
    console.log('| metric | II | III |\n|---|---:|---:|');
    for (const [k, desc] of KEYS) console.log(`| ${desc} | ${fmt(a[k])} | ${fmt(b[k])} |`);
    const waveLine = (r) =>
      (r.waves ?? []).map((w) => `w${w.wave}@${w.launch}: ${w.arrived}/${w.size} in, spread ${fmt(w.spread)}`).join('; ') || '-';
    console.log(`| waves (arrived/size, arrival spread) | ${waveLine(a)} | ${waveLine(b)} |\n`);
  }
}
