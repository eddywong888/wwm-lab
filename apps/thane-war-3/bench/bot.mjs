#!/usr/bin/env node
// Usage: node apps/thane-war-3/bench/bot.mjs --app thane-war-2|thane-war-3 [--mission m3] [--garrison small|big] [--ticks 9000] [--json]
//
// Enemy-bot benchmark. For m3, m4, m5 and the classic skirmish on normal difficulty, the player
// gets a fixed passive garrison (see botlib.withGarrison) and never issues an order; the enemy
// bot plays as written. Reports how fast and how hard the bot hits. Deterministic: the same app
// always prints the same numbers.
import { parseArgs, loadApp, withGarrison, GARRISONS, launchTracker, isMilitary, alive, dist } from './botlib.mjs';

const { app, opt, flag } = parseArgs(
  'usage: bot.mjs --app thane-war-2|thane-war-3 [--mission m3|m4|m5|skirmish] [--garrison small|big] [--ticks 9000] [--json]',
);
const GARRISON = opt('garrison') ?? 'small';
if (!GARRISONS.includes(GARRISON)) {
  console.error(`unknown garrison "${GARRISON}"; have: ${GARRISONS.join(', ')}`);
  process.exit(2);
}
const MAX_TICKS = Number(opt('ticks') ?? 9000);
const CONTACT_R = 8;
const ARRIVE_R = 10;
const MISSIONS = ['m3', 'm4', 'm5', 'skirmish'];

/**
 * Wave membership comes from botlib.launchTracker: on III the new squad's ids (exact); on II the
 * units switched onto a new attack-move on the launch tick. A wave's arrival spread (first to last
 * member within 10 tiles of playerStart) is reported only when at least 75% of the wave arrived;
 * otherwise it would describe a few survivors, not the wave, so it prints n/a.
 */
const SPREAD_MIN_SHARE = 0.75;

function runMission(Game, name, mission) {
  const game = new Game(withGarrison(mission, GARRISON), 'normal');
  const w = game.world;
  const ai = game['ai'];
  const ps = w.playerStart;
  const totalWaves = ai.profile.waves.length;

  const track = (pred) => new Set([...w.units.values()].filter((u) => alive(u) && pred(u)).map((u) => u.id));
  const playerUnits = track((u) => u.player === 0);
  const enemyMil = track((u) => u.player === 1 && isMilitary(u));
  const playerBldgs = new Set([...w.buildings.values()].filter((b) => b.player === 0 && b.kind !== 'goldmine').map((b) => b.id));

  const res = {
    mission: name,
    firstContact: null,
    firstLoss: null,
    playerUnitsKilled: 0,
    playerBuildingsDestroyed: 0,
    enemyMilitaryLost: 0,
    wavesLaunched: 0,
    wavesDefined: totalWaves,
    outcome: 'none',
    outcomeTick: null,
    ticks: 0,
  };
  const waveOf = new Map(); // unit id -> wave index
  const waves = []; // [{ ids: [], arrive: Map(id -> tick) }]
  const tracker = launchTracker(game);

  for (let t = 1; t <= MAX_TICKS && !game.gameOver; t++) {
    tracker.before();
    game.tick();
    const now = w.tick;
    const launch = tracker.after();
    if (launch) {
      // A unit sent again (a straggler or a disbanded squad's survivor) now belongs to this wave.
      const ids = launch.ids;
      for (const id of ids) waveOf.set(id, waves.length);
      waves.push({ wave: launch.wave, launchTick: now, ids, arrive: new Map() });
    }

    // Deaths and new arrivals (trained units join the tracked sets).
    const lost = (set, isGone) => {
      let n = 0;
      for (const id of set) {
        if (isGone(id)) {
          set.delete(id);
          n++;
        }
      }
      return n;
    };
    const unitGone = (id) => {
      const u = w.units.get(id);
      return !u || u.deadTicks > 0;
    };
    const pk = lost(playerUnits, unitGone);
    const bk = lost(playerBldgs, (id) => !w.buildings.has(id));
    res.playerUnitsKilled += pk;
    res.playerBuildingsDestroyed += bk;
    res.enemyMilitaryLost += lost(enemyMil, unitGone);
    if ((pk || bk) && res.firstLoss === null) res.firstLoss = now;
    for (const u of w.units.values()) {
      if (!alive(u)) continue;
      if (u.player === 0) playerUnits.add(u.id);
      else if (isMilitary(u)) enemyMil.add(u.id);
      if (u.player === 1 && isMilitary(u)) {
        const d = dist(u, ps);
        if (d <= CONTACT_R && res.firstContact === null) res.firstContact = now;
        const wi = waveOf.get(u.id);
        if (wi !== undefined && d <= ARRIVE_R && !waves[wi].arrive.has(u.id)) waves[wi].arrive.set(u.id, now);
      }
    }
    for (const b of w.buildings.values()) if (b.player === 0 && b.kind !== 'goldmine') playerBldgs.add(b.id);
  }

  res.ticks = w.tick;
  res.wavesLaunched = ai.waveIdx;
  if (game.gameOver) {
    res.outcome = game.gameOver;
    res.outcomeTick = w.tick;
  }
  res.waves = waves.map((wv) => {
    const ticks = [...wv.arrive.values()];
    const first = ticks.length ? Math.min(...ticks) : null;
    const last = ticks.length ? Math.max(...ticks) : null;
    const enough = ticks.length > 0 && ticks.length >= SPREAD_MIN_SHARE * wv.ids.length;
    return {
      wave: wv.wave + 1,
      launch: wv.launchTick,
      size: wv.ids.length,
      arrived: ticks.length,
      firstArrival: first,
      spread: enough ? last - first : 'n/a',
    };
  });
  return res;
}

const out = { app, garrison: GARRISON, ticks: MAX_TICKS, ok: true, error: null, results: {} };
try {
  const { Game, missions } = await loadApp(app);
  const only = opt('mission');
  for (const { name, mission } of missions) {
    if (!MISSIONS.includes(name) || (only && only !== name)) continue;
    try {
      out.results[name] = runMission(Game, name, mission);
    } catch (e) {
      out.ok = false;
      out.results[name] = { mission: name, error: String(e?.stack ?? e) };
    }
  }
} catch (e) {
  out.ok = false;
  out.error = `failed to load ${app}: ${e?.stack ?? e}`;
}

if (flag('json')) {
  console.log(JSON.stringify(out, null, 2));
} else if (out.error) {
  console.error(out.error);
} else {
  console.log(`# ${app} — enemy bot vs passive ${GARRISON} garrison, normal, ${MAX_TICKS} ticks max`);
  const cols = ['mission', 'firstContact', 'firstLoss', 'playerUnitsKilled', 'playerBuildingsDestroyed', 'enemyMilitaryLost', 'wavesLaunched', 'outcome', 'outcomeTick'];
  const cell = (v) => (v === undefined ? '' : v === null ? '-' : String(v));
  const rows = Object.values(out.results);
  const widths = cols.map((c) => Math.max(c.length, ...rows.map((r) => cell(r[c]).length)));
  const line = (vals) => vals.map((v, i) => v.padStart(widths[i])).join('  ');
  console.log(line(cols));
  for (const r of rows) console.log(r.error ? `${r.mission}: ERROR ${r.error.split('\n')[0]}` : line(cols.map((c) => cell(r[c]))));
  console.log('\nwave arrivals (within 10 tiles of playerStart; spread only when >= 75% of the wave arrived):');
  for (const r of rows) {
    for (const wv of r.waves ?? []) {
      console.log(`  ${r.mission} w${wv.wave}: launch ${wv.launch}, ${wv.arrived}/${wv.size} arrived, first ${cell(wv.firstArrival)}, spread ${cell(wv.spread)}`);
    }
  }
}
process.exit(out.ok ? 0 : 1);
