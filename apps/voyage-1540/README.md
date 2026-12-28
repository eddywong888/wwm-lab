# 新大航海1540

An original Age of Sail role-playing game in Simplified Chinese, set in 1540. Its story, characters,
items, prices, art and text were made for this project. It is not connected to any other sailing game
or its publisher.

Live build: the whole world of 1540 (156 ports) and the full stories of two heroes, 林海月 and 拉希德.
Preview under `next/` (`npm run pack:voyage-1540-next` from the repo root): walkable ports, a helm the
player steers and a dashboard round the view, for 柔佛 and 马六甲 only. It keeps its own saves.
In the source but not released yet: the finished stories of 真嘉户 and 贝娅特丽丝, a draft of 萨利姆,
ports that change hands, village visits and allied ships.

Source is private, like the Thane War games. The site ships the committed `prebuilt/` bundle:
`npm run pack:voyage-1540` from the repo root.

Checks (run from this folder with plain `node`): `scripts/economy-sim.ts`, `port-test.ts`,
`route-test.ts`, `explore-test.ts`, `story-check.ts`, `story-play.ts`, `fight-test.ts`,
`battle-sim.ts`, `town-test.ts` (every door of a walkable town can be reached), `story-fights.ts` (how winnable each story battle is), `systems-test.ts`, `house-test.ts`, `world-check.ts`, `regress.ts`, and `tests/slice.mjs`,
`tests/sea.mjs` and `tests/sound.mjs` for the browser.

Coastlines: Natural Earth (public domain). 3D: Three.js (MIT). Font: a subset of Noto Serif CJK SC
(SIL Open Font License 1.1), used only where the device has no Chinese serif font.
