# Thane War III — Development Log

Every entry records which model did the work and at what effort. Thane War I and II
were led by Claude Fable 5; III is led by Claude Fable 5.2 with Claude Opus 5.5
subagents at high effort, and each sub-task goes through `/code-review` before commit.

## 2026-12-05 — Grace period before the first wave

**Model:** Claude Fable 5.2 (lead), at the owner's request. Bot III reached the player
after about two minutes on missions 3 to 5. The first wave now starts massing 1500 ticks
later on Normal and 2400 later on Easy (Hard unchanged); later waves keep their own
times unless that would put them within 600 ticks of the wave before. First contact on
Normal is now about tick 2600 to 3050 (bot benchmark, small garrison); regression passes.
The landing page has a Thane War III card linking to the game, the download and the
comparison page.

## 2026-12-05 — Comparison page

**Model:** Claude Fable 5.2 (lead). `public/thane-war-compare/` (live at
`/thane-war-compare/`): the same opening scene captured in I, II and III, who built
each, the movement and bot benchmark tables with the cases where II is ahead, and
what the tests do not show.

## 2026-12-05 — Banners: all-original art, icons and interface

**Models:** art direction, style rulebook and characters by Claude Fable 5.2 (lead,
using the frontend-design skill); terrain/buildings/props by one Claude Opus 5.5
subagent and icons/HUD/screens by another (both high effort), each working from the
rulebook; reviewed with `/code-review` (high).

Nothing visual is inherited from Thane War II any more: its extracted bitmap sprites
(`units48.ts`, `sprites.ts`) and pixel-rectangle terrain and buildings are deleted.

- **Direction** (`assets/art/style.ts`): flat heraldic cut-paper. An indigo ink line,
  two tones per form with light from the upper left, no gradients or noise, drawn in
  code at 3x and reduced. Each side shows its tinctures on cloth: Aldermark azure,
  argent and gold; Gharok sanguine, sable, bone and ember.
- **Characters** (`assets/art/figures.ts`): each unit is a small jointed figure posed
  in 3D and projected, so it has 8 facings, a 4-frame walk and 3-frame attacks (II had
  one mirrored pose). Research changes what is worn: cloth, mail, then plate with a
  plume; the spear's pennon grows a swallowtail. Sprites are drawn on demand and cached.
- **World** (`terrain.ts`, `buildings.ts`, `props.ts`): meadow, forest, water with
  shore foam, rock, rubble and 16 road tiles; two architectures (timber-and-plaster
  with azure roofs; hide, dark timber and bone), each building showing its job; waving
  pennons, smoke and forge glow as drawn shapes.
- **Interface** (`hud/`, `screens/`): about 40 original SVG glyphs replace the emoji;
  portraits are the real character art on a faction shield; the command card is a tile
  grid that fits 1280x800 and tablets; the title is a field of banners with one gust.
- Dev contact sheets: `/apps/thane-war-3/artlab.html?view=units|terrain|buildings`.

`/code-review` reported ten findings on the art and interface; all fixed: a mixed
unit-and-building selection no longer crashes the app, game-over and briefing panels
stay reachable on short screens, strikes stay inside the sprite, `Path2D.roundRect` is
replaced by a portable helper (older Safari/Firefox), the Barracks shows its research
row (it was hotkey-only since Thane War I), faint instructional text meets contrast,
dying and enemy units show their real gear, and unused sprite keys are gone.

Not verified: the Palatino/Optima font stack on a Mac (this server substitutes other
fonts), the reduced-motion rule, and the "Continue saved game" button.

## 2026-12-05 — Bot III

**Models:** design by Claude Fable 5.2 (lead); implementation, benchmark and fixes by a
Claude Opus 5.5 subagent (high effort); reviewed with `/code-review` (high), nine
findings, all fixed.

- **Attack-move resumes** after a kill instead of going idle (both sides).
- **Squads**: a wave gathers, marches to a staging point about 12 tiles out (side
  alternates by wave), regroups, then assaults the nearest player building, and keeps
  re-targeting until it is dead or has nothing left to attack.
- **Focus fire** for ranged units; AI archers **kite** one step from melee; wounded AI
  units **fall back to a Bone Shaman** and rejoin at 60% hp; healers follow the
  fighters instead of charging.
- **Pop-cap stall fixed**: a wave launches after 900 ticks without training progress,
  or at once when nothing more can ever be trained; idle squads disband.
- Units no longer flip-flop on a target they cannot reach.

### Benchmark against Thane War II's bot (`node apps/thane-war-3/bench/bot-compare.mjs`)

Passive defender, normal difficulty, two garrison sizes on m3, m4, m5 and the skirmish:
III wins all 8 runs, II wins 4; II never breaks the big garrison. In the regression run
(player kept alive), II never launches a second wave in m2 to m5; III launches every wave
that falls due.

Honest caveats: III loses more of its own units in 5 of 8 runs; arrival spread is not
better (III stops to regroup, so the metric fits it badly); kiting and retreat are only
proven in synthetic cases; the defender never reacts. The campaign is harder: first
contact comes at about tick 1100 to 1400 on missions 3 to 5.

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
