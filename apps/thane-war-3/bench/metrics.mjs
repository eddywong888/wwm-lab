// Runs one scenario against a Game class and collects metrics. Uses only the public Game API:
// constructor, tick(), world.units / world.players, selection + pendingOrder + issuePendingOrder.

const MOVE_CAP = 3000;
const SETTLE_TICKS = 20;
const OVERLAP_DIST = 0.45;

const alive = (u) => u.deadTicks === 0 && !u.hidden;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** Player-0 units in spawn order (ids are handed out sequentially at construction). */
function playerUnits(game) {
  return [...game.world.units.values()].filter((u) => u.player === 0).sort((a, b) => a.id - b.id);
}

/** Runs the scenario once; only game.tick() itself is inside the timed region. */
export function runScenario(Game, sc) {
  const game = new Game(structuredClone(sc.mission), 'normal');
  const spawned = playerUnits(game);
  if (spawned.length !== sc.mission.player.units.length) {
    throw new Error(`expected ${sc.mission.player.units.length} player units, got ${spawned.length}`);
  }

  // tracked: [{ unit, dest, r }] for move scenarios; workers for mining.
  const tracked = [];
  if (sc.orders) {
    for (const o of sc.orders) {
      const ids = o.unitIdx.map((i) => spawned[i].id);
      const r = Math.ceil(Math.sqrt(ids.length)) + 1;
      game.selection = ids;
      game.pendingOrder = 'move';
      game.issuePendingOrder(o.dest.x, o.dest.y);
      for (const id of ids) tracked.push({ unit: game.world.units.get(id), dest: o.dest, r });
    }
    game.selection = [];
  } else {
    const mine = [...game.world.buildings.values()].find((b) => b.kind === 'goldmine');
    // A mine starts with 20000 gold, which 10 workers can exhaust in under 3000 ticks; once it
    // collapses the throughput metric saturates, so make it bottomless.
    mine.goldRemaining = 1e9;
    for (const i of sc.mining.unitIdx) {
      const u = spawned[i];
      u.state = { t: 'harvestGold', mineId: mine.id, phase: 'toMine', timer: 0 };
      u.path = null;
      u.hidden = false;
      tracked.push({ unit: u });
    }
  }

  const goldStart = game.world.players[0].gold;
  const cap = sc.mining ? sc.mining.ticks : MOVE_CAP;
  const n = tracked.length;
  const need = { t50: Math.ceil(n * 0.5), t90: Math.ceil(n * 0.9), t100: n };
  const reached = { t50: null, t90: null, t100: null };
  const prev = new Map(); // unit id -> [x, y] after the previous tick
  for (const u of game.world.units.values()) prev.set(u.id, [u.x, u.y]);

  let overlapUnitTicks = 0;
  let overlapNow = 0; // overlapping pairs on the latest tick
  let stuckUnitTicks = 0;
  let travelled = 0;
  let idleStreak = 0;
  const tickMs = [];

  for (let t = 1; t <= cap; t++) {
    const t0 = performance.now();
    game.tick();
    tickMs.push(performance.now() - t0);
    if (game.gameOver) throw new Error(`game ended (${game.gameOver}) at tick ${game.world.tick}`);

    const live = [...game.world.units.values()].filter(alive);
    overlapNow = 0;
    for (let i = 0; i < live.length; i++) {
      for (let j = i + 1; j < live.length; j++) {
        if (dist(live[i], live[j]) < OVERLAP_DIST) overlapNow++;
      }
    }
    overlapUnitTicks += overlapNow;
    for (const u of live) {
      const p = prev.get(u.id);
      if (p && u.state.t !== 'idle' && p[0] === u.x && p[1] === u.y) stuckUnitTicks++;
    }
    for (const { unit } of tracked) {
      const p = prev.get(unit.id);
      if (p && alive(unit)) travelled += Math.hypot(unit.x - p[0], unit.y - p[1]);
    }
    for (const u of game.world.units.values()) prev.set(u.id, [u.x, u.y]);

    if (sc.mining) continue;
    const within = tracked.filter((k) => dist(k.unit, k.dest) <= k.r).length;
    for (const key of Object.keys(need)) if (reached[key] === null && within >= need[key]) reached[key] = t;
    idleStreak = tracked.every((k) => k.unit.state.t === 'idle') ? idleStreak + 1 : 0;
    if (idleStreak >= SETTLE_TICKS) break;
  }

  const ms = tickMs.reduce((a, b) => a + b, 0);
  const common = {
    ticks: game.world.tick,
    avgTravelled: round(travelled / n),
    overlapUnitTicks,
    finalOverlapPairs: overlapNow,
    stuckUnitTicks,
    msPerTickAvg: round(ms / tickMs.length, 4),
    msPerTickMax: round(Math.max(...tickMs), 3),
  };
  if (sc.mining) return { goldGained: game.world.players[0].gold - goldStart, ...common };

  const idle = (k) => k.unit.state.t === 'idle';
  return {
    ...reached,
    settledFar: tracked.filter((k) => idle(k) && dist(k.unit, k.dest) > k.r).length,
    stillMoving: tracked.filter((k) => !idle(k)).length,
    finalSpread: round(tracked.reduce((a, k) => a + dist(k.unit, k.dest), 0) / n),
    ...common,
  };
}

export const TIMING_KEYS = ['msPerTickAvg', 'msPerTickMax'];

const round = (v, d = 2) => Math.round(v * 10 ** d) / 10 ** d;
