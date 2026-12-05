# Thane War movement bench

Headless harness that runs the same movement scenarios against Thane War II
(`apps/thane-war-2/src`) and Thane War III (`apps/thane-war-3/src`) and compares them.
It imports the sim's TypeScript directly with plain Node (native type stripping) and drives it
only through the public `Game` API: `new Game(mission)`, `tick()`, `world.units`,
`world.players`, and `selection` + `pendingOrder` + `issuePendingOrder(x, y)`. Mining workers get
the same `harvestGold` state the right-click order sets. Nothing in `movement.ts` or
`pathfinding.ts` is called directly.

## Run (from the repo root)

```sh
node apps/thane-war-3/bench/run.mjs --app thane-war-2            # table for one app
node apps/thane-war-3/bench/run.mjs --app thane-war-3 --scenario choke-30 --json
node apps/thane-war-3/bench/compare.mjs [--scenario name]        # II vs III, writes bench/results.json
```

Each app runs in its own child process (`compare.mjs`), so their module state never mixes. If an
app fails to load (for example mid-edit), `compare.mjs` says so and still prints the other.
`BENCH_TRANSPILE=1` switches the loader from native type stripping to `ts.transpileModule`.
A full run takes about 30 s per app.

## Scenarios (48x48 maps with a rock border, no RNG, `survive` objective that never completes)

| name | setup |
|---|---|
| `open-30` | 30 spearmen+archers (6x5 block) ordered ~28 tiles east over open grass |
| `choke-30` | same, through a rock wall at x=24 with a 1-tile gap |
| `choke-wide-30` | same, with a 3-tile gap |
| `headon-2x15` | two 15-unit groups in rooms joined by a 2-wide, 28-long corridor, swap rooms on the same tick |
| `scatter-40` | 40 units on rings of radius 12 and 17, all ordered to the centre |
| `idle-block` | 12 units ordered through the 2-wide corridor; 4 idle friendlies stand in it as two full-width pairs |
| `mining-10` | town hall and gold mine 10 tiles apart, 10 laborers on gold for 3000 ticks |

## Metrics

Move scenarios run until every ordered unit has been idle for 20 consecutive ticks, or 3000 ticks.
R = ceil(sqrt(N)) + 1 tiles, where N is the size of the order group.

- `t50` / `t90` / `t100`: first tick at which 50/90/100% of ordered units are within R of their
  destination (`-` / `never` if not reached).
- `settledFar`: ordered units idle but farther than R away at the end; `stillMoving`: ordered
  units not idle at the end (non-zero only if the run hit the cap).
- `finalSpread`: mean distance of ordered units from their destination at the end.
- `ticks`: ticks actually run; `avgTravelled`: mean distance walked per ordered unit.
- `overlapUnitTicks`: sum over ticks of unit pairs (alive, not hidden, all units) closer than 0.45
  tiles. `finalOverlapPairs`: the same count on the last tick only.
- `stuckUnitTicks`: sum over ticks of units (alive, not hidden) whose state is not `idle` but whose
  position did not change since the previous tick.
- `msPerTickAvg` / `msPerTickMax`: wall-clock cost of `game.tick()` alone, measured on a second
  run after an untimed warm-up run.
- `deterministic`: the warm-up and measured runs agree on every non-timing metric.
- `goldGained` (mining only): player gold at the end minus at the start.

## Caveats

- If a scenario runs to the 3000-tick cap, `overlapUnitTicks` and `stuckUnitTicks` grow with the
  cap: a few units stacked or frozen for the whole run dominate them. Read them together with
  `ticks`, `stillMoving` and `finalOverlapPairs`.
- `stuckUnitTicks` counts any non-idle unit that did not move, including legitimate waits (a
  worker queued beside a full mine, a unit giving way).
- Timing numbers vary run to run; compare them only within one `compare.mjs` run.
