#!/usr/bin/env node
// Usage: node apps/thane-war-3/bench/regress.mjs --app thane-war-2|thane-war-3 [--ticks 6000] [--difficulty normal] [--json]
//
// Bot regression check over every campaign mission plus the classic skirmish, player passive
// (no orders, unmodified mission). The player is kept alive for the whole run by a "fortress"
// that works identically in II and III: before every tick the player's town halls are restored
// to full hp, and every enemy military unit within FORT_R tiles of a hall's footprint is killed
// (world.dealDamage). Without it a passive player is wiped out early and the bot stops being
// exercised; without the kill zone, squads would besiege an indestructible hall forever and
// hold the AI's pop cap, which would mask (or fake) wave stalls.
//
// Fails (exit 1) when:
//  - the sim throws;
//  - any enemy building is still incomplete at tick 2500 (CLAUDE.md gotcha 11);
//  - a mission that defines waves has launched none by the end;
//  - a wave that was due — atTick + ALLOWANCE (600 + 100 per unit in the wave) inside the run —
//    has not launched (stall), or launched late;
//  - a wave launched with fewer than 80% of its achievable strength: its defined (difficulty-
//    scaled) size, minus unit kinds whose tech building the AI lacked at launch (m2's AI never
//    builds a lumber mill, so its archers can never exist), capped by what the AI's pop cap
//    allowed at launch (units sent + pop room left).
//    Several missions define waves larger than the AI's pop cap minus its workers can ever hold
//    (m5: cap 17, ~7 workers, waves of 12-35), so "full defined strength" is impossible there; a
//    wave that leaves pop room unused while launching small is the bug this catches.
//  - III only (it has squads): a squad timed out marching instead of reaching its staging point.
import { parseArgs, loadApp, launchTracker, trainableNeed, isMilitary, alive } from './botlib.mjs';

const { app, opt, flag } = parseArgs(
  'usage: regress.mjs --app thane-war-2|thane-war-3 [--ticks 6000] [--difficulty easy|normal|hard] [--json]',
);
const MAX_TICKS = Number(opt('ticks') ?? 6000);
const DIFFICULTY = opt('difficulty') ?? 'normal';
const BUILD_DEADLINE = 2500;
const STAGE_R = 5;
const FORT_R = 7; // covers every enemy weapon range (catapult 6 + slack)
const STRENGTH_MIN = 0.8;
const allowance = (need) => 600 + 100 * need;

function distToFootprint(u, b) {
  const cx = Math.max(b.tx, Math.min(b.tx + b.w - 1, u.x));
  const cy = Math.max(b.ty, Math.min(b.ty + b.h - 1, u.y));
  return Math.hypot(u.x - cx, u.y - cy);
}

function runMission(Game, dealDamage, name, mission) {
  const game = new Game(mission, DIFFICULTY);
  const w = game.world;
  const r = { mission: name, ok: true, failures: [], ticks: 0, wavesLaunched: 0, wavesDefined: 0, outcome: 'none', enemyBuildingsAt2500: null, waves: [] };
  const fail = (msg) => {
    r.ok = false;
    r.failures.push(msg);
  };
  const halls = [...w.buildings.values()].filter((b) => b.player === 0 && b.kind === 'townhall');
  const hallHp = new Map(halls.map((b) => [b.id, b.hp]));
  const tracker = launchTracker(game);
  const launches = [];
  const squads = new Map(); // wave -> { stage, size, reached, regroupTick }
  let fortKills = 0;
  try {
    const profile = game['ai'].profile;
    r.wavesDefined = profile.waves.length;
    for (let t = 1; t <= MAX_TICKS && !game.gameOver; t++) {
      for (const b of halls) {
        if (!w.buildings.has(b.id)) continue;
        b.hp = hallHp.get(b.id);
        for (const u of w.units.values()) {
          if (u.player === 1 && alive(u) && isMilitary(u) && distToFootprint(u, b) <= FORT_R) {
            dealDamage(w, u, 1e6);
            fortKills++;
          }
        }
      }
      tracker.before();
      game.tick();
      const launch = tracker.after();
      if (launch) launches.push(launch);
      const ai = game['ai'];
      if (Array.isArray(ai.squads) && w.tick % 10 === 0) {
        for (const sq of ai.squads) {
          let rec = squads.get(sq.wave);
          if (!rec) squads.set(sq.wave, (rec = { stage: sq.stage, size: sq.ids.length, reached: null, regroupTick: null }));
          if (rec.reached === null && sq.phase !== 'march') {
            rec.regroupTick = w.tick;
            rec.reached = sq.ids.some((id) => {
              const u = w.units.get(id);
              return u && Math.hypot(u.x - sq.stage.x, u.y - sq.stage.y) <= STAGE_R + 0.01;
            });
          }
        }
      }
      if (w.tick === BUILD_DEADLINE) {
        const enemy = [...w.buildings.values()].filter((b) => b.player === 1 && b.kind !== 'goldmine');
        const pending = enemy.filter((b) => !b.complete);
        r.enemyBuildingsAt2500 = `${enemy.length - pending.length}/${enemy.length} complete`;
        for (const b of pending) fail(`enemy ${b.kind} at (${b.tx},${b.ty}) incomplete at tick ${BUILD_DEADLINE} (progress ${b.progress})`);
      }
    }
    if (game.gameOver) r.outcome = `${game.gameOver}@${w.tick}`;
    r.ticks = w.tick;
    r.fortKills = fortKills;
    r.wavesLaunched = game['ai'].waveIdx;
    if (r.enemyBuildingsAt2500 === null) fail(`run ended at tick ${w.tick}, before ${BUILD_DEADLINE}`);
    if (r.wavesDefined > 0 && r.wavesLaunched === 0) fail('mission defines waves but none launched');
    profile.waves.forEach((wave, i) => {
      const need = Object.values(wave.army).reduce((a, b) => a + (b ?? 0), 0);
      const due = wave.atTick + allowance(need);
      const l = launches.find((x) => x.wave === i);
      const achievable = l ? Math.min(trainableNeed(wave.army, l.tech), l.ids.length + l.popRoom) : need;
      const rec = { wave: i + 1, atTick: wave.atTick, need, achievable, due, launch: l ? l.tick : null, size: l ? l.ids.length : null, popRoom: l ? l.popRoom : null, verdict: '' };
      if (l) {
        const full = l.ids.length >= Math.ceil(STRENGTH_MIN * achievable);
        rec.verdict = full ? 'ok' : 'UNDER STRENGTH';
        if (!full && l.tick <= due) fail(`wave ${i + 1} launched under strength: ${l.ids.length}/${need} (achievable ${achievable}, pop room ${l.popRoom}) at tick ${l.tick}`);
        if (!full && l.tick > due) fail(`wave ${i + 1} launched late and under strength: ${l.ids.length}/${need} (achievable ${achievable}) at tick ${l.tick} (due ${due})`);
        if (full && l.tick > due) {
          rec.verdict = 'late';
          fail(`wave ${i + 1} launched late: tick ${l.tick}, due by ${due}`);
        }
      } else if (due <= w.tick) {
        rec.verdict = 'STALLED';
        fail(`wave ${i + 1} (atTick ${wave.atTick}, ${need} units) never launched; due by ${due}, run ended ${w.tick}`);
      } else {
        rec.verdict = 'not due';
      }
      r.waves.push(rec);
    });
  } catch (e) {
    r.ticks = w.tick;
    fail(`exception at tick ${w.tick}: ${e?.stack ?? e}`);
  }
  if (squads.size > 0) {
    r.squads = [...squads.entries()].map(([wave, s]) => ({
      wave: wave + 1,
      stage: `${s.stage.x},${s.stage.y}`,
      size: s.size,
      staged: s.reached === null ? 'died/marching' : s.reached ? `yes@${s.regroupTick}` : `TIMEOUT@${s.regroupTick}`,
    }));
    for (const s of r.squads) if (s.staged.startsWith('TIMEOUT')) fail(`wave ${s.wave} never reached its stage (${s.stage})`);
  }
  return r;
}

const out = { app, difficulty: DIFFICULTY, ok: true, error: null, results: [] };
try {
  const { Game, dealDamage, missions } = await loadApp(app);
  for (const { name, mission } of missions) {
    const r = runMission(Game, dealDamage, name, mission);
    out.results.push(r);
    if (!r.ok) out.ok = false;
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
  console.log(`# ${app} bot regression (${DIFFICULTY}, ${MAX_TICKS} ticks, passive player behind an indestructible hall)`);
  for (const r of out.results) {
    console.log(
      `${r.ok ? 'PASS' : 'FAIL'} ${r.mission.padEnd(8)} ticks ${r.ticks}, waves ${r.wavesLaunched}/${r.wavesDefined}, ` +
        `enemy buildings @${BUILD_DEADLINE}: ${r.enemyBuildingsAt2500}, game over ${r.outcome}, fort kills ${r.fortKills ?? '-'}`,
    );
    for (const wv of r.waves) {
      const sq = r.squads?.find((s) => s.wave === wv.wave);
      console.log(
        `       wave ${wv.wave}: at ${wv.atTick}, ${wv.need} units, due ${wv.due}; launched ${wv.launch ?? '-'} with ${wv.size ?? '-'}` +
          (wv.launch !== null ? ` (achievable ${wv.achievable}, pop room ${wv.popRoom})` : '') +
          ` → ${wv.verdict}` +
          (sq ? `; stage (${sq.stage}) staged ${sq.staged}` : ''),
      );
    }
    for (const f of r.failures) console.log(`       - ${f.split('\n')[0]}`);
  }
  console.log(out.ok ? 'ALL PASS' : 'FAILED');
}
process.exit(out.ok ? 0 : 1);
