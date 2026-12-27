# 新大航海1540

An original Age of Sail role-playing game in Simplified Chinese, set in 1540. Its story, characters,
items, prices, art and text were made for this project. It is not connected to any other sailing game
or its publisher.

Playable now: the whole world of 1540 (156 ports) and the stories of two heroes, 林海月 and 拉希德.

Source is private, like the Thane War games. The site ships the committed `prebuilt/` bundle:
`npm run pack:voyage-1540` from the repo root.

Checks (run from this folder with plain `node`): `scripts/economy-sim.ts`, `port-test.ts`,
`route-test.ts`, `explore-test.ts`, `story-check.ts`, `story-play.ts`, `fight-test.ts`,
`battle-sim.ts`, `systems-test.ts`, `house-test.ts`, `world-check.ts`, `regress.ts`, and `tests/slice.mjs`,
`tests/sea.mjs` and `tests/sound.mjs` for the browser.

Coastlines: Natural Earth (public domain). 3D: Three.js (MIT). Font: a subset of Noto Serif CJK SC
(SIL Open Font License 1.1), used only where the device has no Chinese serif font.
