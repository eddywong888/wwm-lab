// Shared helpers for the bot benchmark (bot.mjs) and the bot regression check (regress.mjs).
// Everything here uses only API that Thane War II and III have in common:
// `new Game(mission, difficulty)`, `game.tick()`, `game.world`, `game.gameOver`, the private
// `game['ai'].waveIdx` / `.profile`, and each app's own CAMPAIGN / makeSkirmish exports.
import './loader.mjs';

export const APPS = ['thane-war-2', 'thane-war-3'];

/** Parses `--app` (required) plus any other `--name value` options. */
export function parseArgs(usage) {
  const args = process.argv.slice(2);
  const opt = (name) => {
    const i = args.indexOf(`--${name}`);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const app = opt('app');
  if (!APPS.includes(app)) {
    console.error(usage);
    process.exit(2);
  }
  return { app, opt, flag: (name) => args.includes(`--${name}`) };
}

/** Loads one app's Game class and its missions: [{ name, mission }] for m1..m5 + the classic skirmish. */
export async function loadApp(app) {
  const base = new URL(`../../${app}/src/`, import.meta.url);
  const { Game } = await import(new URL('game/game.ts', base).href);
  const { dealDamage } = await import(new URL('game/world.ts', base).href);
  const missions = await import(new URL('data/missions/index.ts', base).href);
  const list = missions.CAMPAIGN.map((m) => ({ name: m.id, mission: m }));
  list.push({ name: 'skirmish', mission: missions.makeSkirmish(missions.CLASSIC_SKIRMISH_SEED) });
  return { Game, dealDamage, missions: list };
}

/**
 * Wave launch tracking. Call `before()` just before game.tick() and `after()` just after; `after`
 * returns a launch record { wave, tick, ids, popRoom, popCap } on the tick `ai.waveIdx` goes up,
 * else null (popRoom = AI pop cap minus pop used at launch).
 * III (has `ai.squads`): members are the new squad's ids. II: the enemy military units switched
 * onto a new attack-move on that tick (II launches a wave with one attack-move order to every
 * idle military unit).
 */
export function launchTracker(game) {
  const w = game.world;
  const ai = () => game['ai'];
  const key = (u) => (u.state.t === 'attackMove' ? `am:${u.state.dest.x},${u.state.dest.y}` : u.state.t);
  let prevWave = 0;
  let states = null;
  return {
    usesSquads: () => Array.isArray(ai().squads),
    before() {
      prevWave = ai().waveIdx;
      states = null;
      if (!Array.isArray(ai().squads) && (w.tick + 1) % 10 === 0) {
        states = new Map();
        for (const u of w.units.values()) if (u.player === 1 && alive(u) && isMilitary(u)) states.set(u.id, key(u));
      }
    },
    after() {
      if (ai().waveIdx <= prevWave) return null;
      let ids = [];
      if (Array.isArray(ai().squads)) {
        const sq = ai().squads.find((s) => s.wave === prevWave);
        ids = sq ? [...sq.ids] : [];
      } else if (states) {
        for (const u of w.units.values()) {
          if (u.player !== 1 || !alive(u) || !isMilitary(u)) continue;
          if (u.state.t === 'attackMove' && states.get(u.id) !== key(u)) ids.push(u.id);
        }
      }
      // Pop room left at launch: units the AI could still have trained for this wave.
      const p1 = w.players[1];
      // Tech buildings the AI had completed at launch (archer/cleric need a lumber mill, raider a smithy).
      const tech = new Set([...w.buildings.values()].filter((b) => b.player === 1 && b.complete).map((b) => b.kind));
      return { wave: prevWave, tick: w.tick, ids, popRoom: Math.max(0, p1.popCap - p1.popUsed), popCap: p1.popCap, tech };
    },
  };
}

/**
 * The fixed passive player garrison used by bot.mjs, plus a resource cheat. Added through the
 * mission definition so both apps spawn them with their own spawnUnit (nearest open tile),
 * identically. `small`: 4 spearmen in front of the player's start and 4 archers just behind them.
 * `big`: three 8-wide ranks (spearmen, archers, spearmen) = 16 spearmen + 8 archers, enough that
 * early waves break on it, so the later, larger waves (and clerics) get played out.
 */
export const GARRISONS = ['small', 'big'];
export function withGarrison(mission, size = 'small') {
  const m = structuredClone(mission);
  const { x, y } = m.playerStart;
  m.player.gold += 5000;
  m.player.lumber += 5000;
  if (size === 'big') {
    for (let i = 0; i < 8; i++) {
      for (let j = 0; j < 3; j++) m.player.units.push({ kind: j === 1 ? 'archer' : 'spearman', x: x + 2 + i, y: y - 2 - j });
    }
    return m;
  }
  for (let i = 0; i < 4; i++) m.player.units.push({ kind: 'spearman', x: x + 3 + i, y: y - 3 });
  for (let i = 0; i < 4; i++) m.player.units.push({ kind: 'archer', x: x + 3 + i, y: y - 1 });
  return m;
}

/** Units a wave could actually contain given the AI's completed tech buildings (same gates in II and III). */
export const TECH_GATE = { archer: 'lumbermill', cleric: 'lumbermill', raider: 'smithy' };
export function trainableNeed(army, tech) {
  let n = 0;
  for (const [kind, count] of Object.entries(army)) if (!TECH_GATE[kind] || tech.has(TECH_GATE[kind])) n += count ?? 0;
  return n;
}

export const isMilitary = (u) => u.kind !== 'laborer';
export const alive = (u) => u.deadTicks === 0;
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
