# Thane War III — Development Log

Every entry records which model did the work and at what effort. Thane War I and II
were led by Claude Fable 5; III is led by Claude Fable 5.2 with Claude Opus 5.5
subagents at high effort, and each sub-task goes through `/code-review` before commit.

## 2026-12-05 — Movement III

**Models:** design and sim code by Claude Fable 5.2 (lead session); benchmark harness
by a Claude Opus 5.5 subagent (high effort); reviewed with `/code-review` (high).

Forked from Thane War II (`apps/thane-war-2`, Fable 5 era) with the rules, missions and
art unchanged, then replaced the movement layer.

- **Shared flow fields** (`game/nav.ts`): a group order, a building or a tree is one
  cached distance field that every unit heading there descends. A unit picks among
  free downhill tiles each step, so crowds pour around each other instead of queueing
  on one A* line. Fields rebuild only when walkability changes (`map.rev`).
- **Formation tiles**: a group order gives each unit its own tile around the target,
  fighters in front, then archers, then support, then siege, keeping left-to-right
  order so paths don't cross.
- **Tile reservations**: a unit reserves the tile it steps into, so two units never
  enter one tile on the same tick; a follower may take a tile its holder is already
  walking out of, so columns move as one body.
- **Blocked? Work out why**: swap with a friend coming the other way, ask an idle
  friend to step aside (or hand it the destination in a packed corridor), wait
  behind traffic, or search a detour around units that are busy standing still.
  Detour searches are budgeted per tick.
- **Buildings are approached from the nearest side**, not always the top-left corner;
  miners step out of the mine on the side facing the town hall.
- **Melee chase** aims for a free tile actually within reach of the target and
  throttles re-pathing when blocked.

### Benchmark against Thane War II (`node apps/thane-war-3/bench/compare.mjs`)

| scenario | Thane War II | Thane War III |
|---|---|---|
| 30 units across open ground | 4 units never stop walking, 14 stacked pairs | all settled at tick 118, 0 stacked |
| 30 units through a 1-tile gap | 4 never stop, 13 stacked pairs | all settled at tick 156, 0 stacked |
| two groups of 15 head-on in a 2-wide corridor | deadlock, nobody arrives | all arrive by tick 114 |
| 12 units past 4 idle friends in a corridor | deadlock | all arrive by tick 99 |
| 40 units converging on a point | 5 never stop, 20 stacked pairs | all settled at tick 61 |
| 10 workers mining for 3000 ticks | 48,200 gold | 68,100 gold (+41%) |

Honest caveat: II gets its first units to the target sooner in the open and choke
tests (e.g. last unit within range at tick 93 vs 120 through the 1-tile gap) because
it lets several units walk into the same tile. III never stacks, so it queues.

Also checked: all five campaign missions and the classic skirmish run 6000 ticks
headless with no exceptions, enemy bases fully built and waves launched.

### Code review

`/code-review` (high) reported ten findings; all are fixed in this entry: attack-movers
now turn to a building they lock on to, the walk animation follows real displacement,
clerics re-check their patient while walking, swaps hand tiles over immediately, a mixed
selection shares one formation, stacked units only take one legal step, a follower backs
off to the tile it came from, units blocked mid-route keep their order instead of going
idle, the nudge lookup is bounds-checked, and roads/rubble no longer invalidate fields.

Browser smoke: the packed single-file build starts a skirmish, a group order settles in
formation, 400 ticks with no console errors (headless Chromium).
