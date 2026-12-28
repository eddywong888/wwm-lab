# 新大航海1540 — Development Log

This file is public, so it stays free of story spoilers. The design contract and story bible are in the
private source.

## 2026-12-27 — First playable chapter

**Models:** Claude Opus 5.6 (lead: rules, economy, routes, screens, tests). Claude Fable 5.2 subagents:
the story and its writing, the fleet battle and duel rules, and the 3D sea.

An original game, set in real 1540 history. No names, characters, text, data, art or music come from any
other sailing game.

What is in: 22 ports from Japan to the Spice Islands, 36 goods, 14 ships, 24 officers for hire, 37 places
to discover, monsoon winds, crew supplies and illness, hex fleet battles, card duels, and the prologue and
first chapter of one hero.

Rules worth knowing before changing anything:

- `sim/` is plain, seeded TypeScript with no browser code, so every rule can be tested in Node.
- Prices are path-independent: splitting a sale into small lots never pays more than selling at once.
- Every chance shown to the player comes from the same function that rolls the dice.
- A captain can always recover: free waiting on deck, dock work in every port, and a tow at sea.
- Hand saves and autosaves use separate slots. A new game only replaces the autosave.

Code review (high) found 15 faults, all fixed, each with a check in `scripts/regress.ts`. The most useful
lesson was about a test, not the game: the discovery test reported unreachable places and still passed.
It now fails, and it only counts places a fleet can really sail to.

A second review (high) of the 3D sea found 15 more, all fixed and replayed in a browser by
`tests/sea.mjs`. The one to remember: the game clock runs a day in seconds, so the sky must never follow
it directly, or it flashes like a strobe. While sailing, the sky keeps its own day of 24 seconds.

Known gaps: port scenes are menus, characters have no portraits, there is no sound, and the hard
computer opponent is only slightly better than the normal one. No test shows that the game is fun, that
the writing is good, or how smoothly the 3D sea runs on a real phone.

## 2026-12-28 — Port life, strangers at sea, portraits, chapters 2 and 3

**Models:** Claude Opus 5.6 (lead: new systems, screens, fixes, tests). Claude Fable 5.2 subagents: the
portraits and port scenes, chapters 2 and 3, and the world data (written, not switched on).

New: guild jobs and court commissions, ranks and port papers, customs searches, bargaining, a night shop,
a fortune teller, a dice game, figureheads, a price book, a captain's log, three difficulty levels, and
meetings at sea with raiders, merchants, patrols and castaways. Every port is now a drawn harbour whose
buildings are the menu, and every speaker has a face with thirteen moods.

- Job boards, night-shop stock and similar offers come from `rollFor`, a private roll for one place and
  date. Looking at an offer never changes the game's own dice, so reloading cannot reroll it.
- Saves are version 2. Version 1 saves are filled in when loaded.
- `scripts/systems-test.ts` compares every chance shown with what happens over thousands of tries, and
  checks that no price, rank or paper makes it pay to buy and sell on the spot.

Code review (high) of the art and screens found 14 faults, all fixed. The two to remember: a story choice
appeared exactly where the player had been tapping, so choices now wait 0.4 s; and the tap area of a
building covered the name of the one behind it, at all 22 ports.

Known gaps: no sound, one hero, and the world outside Asia is not open yet.

## 2026-12-28 — The whole world, two full stories, music

**Models:** Claude Opus 5.6 (lead: rules, world map and routes, screens, music, tests). Claude Fable 5.2
subagents: the stories, all port scenes and portraits.

New: 156 ports in ten seas, 126 goods, 210 places to discover, 231 items, 32 ship types, 83 officers for
hire, and two complete hero stories with several endings each. New systems: refits, port shares, gold and
silver exchange, chart sales, treasure maps, feasts, officers who can leave, repeatable trade routes, a
trick-taking card game, regional charts to buy, currents, eleven tunes and a set of sounds.

- Trade prices use the distance a ship really sails, not the straight line. `src/data/seaMiles.ts` holds all
  12,090 pairs. Run `scripts/build-sea-miles.ts` (about ten minutes) after adding or moving a port.
- Markets for dear goods are thin. Without that, one hold of cloves from the Moluccas to Europe paid for a
  fleet, and flattening the price curve instead left beginners stuck in East Africa and Venice.
- Every rule about a ship asks `specOf(ship)`, never the catalogue, because refits change it.
- The music is made in the browser from written notes (`src/audio/tunes.ts`), so it costs no download.
  `tests/sound.mjs` checks tuning, loudness and clipping. It cannot say whether a tune is good.
- Hard captains play their best few orders through on a copy of the battle with dice of its own. They now
  beat normal captains about 7 times in 10; before, it was little better than even.
- Saves are version 3. Each hero has separate saves; old saves belong to 林海月.

Code review (Opus subagent, read plus browser) found 17 faults, all fixed; 12 now have a check in
`scripts/house-test.ts`. Most were in the repeatable trade route: it never autosaved, spent its last silver
on goods too dear to resell, and could not pay its own crew. The others to remember: a hand-laid strait must
be joinable from the middle, not only from its ends; anything bet belongs in the saved state, or walking away
loses it; and odds worked out with every card face up are too low for hands played half blind.

Known gaps: four more heroes, the shared last chapter, and real phones and Safari are untested.

## Adding text

The bundled font holds only the characters the game uses. After adding story text, run
`python3 scripts/build-font.py`; packing fails if a character is missing.

## 2026-12-28 — 真嘉户, ports that change hands, friends ashore (in source, not in the live build)

**Models:** Claude Opus 5.6 (lead: new systems, screens, balance, tests). Claude Fable 5.2 subagents: the
third hero's story and the new portraits.

Saved in the source when the owner changed the game's direction (see the next entry); the live build
is still the release above. The rule tests pass; the last browser check and the code review of this
work were stopped half way.

New: the full story of 真嘉户 (about ninety scenes, four endings) and of 贝娅特丽丝 (ninety-five scenes,
four endings), and a draft of 萨利姆. Merchant nations now compete for every
port's trade: put money in under a nation's name and that nation can take the port over, which decides
whose papers clear the market dues. Villages can be visited again once found, to swap goods, fill the
water casks and hear about places nobody has charted. Friends can fight beside the player in story battles.

- A hero's story is fetched when that hero is played, so the first download is about a quarter smaller
  and no longer grows with each hero.
- The calendar is held to the story. Before, a quick captain could reach events of 1544 in the summer of
  1540, because nothing made the seasons pass. Chapters now wait for their month, and nobody is paid or
  offended meanwhile.
- `scripts/story-fights.ts` fights every story battle with the fleet a player really has by then. Four
  battles turned out to be nearly unwinnable; the older test had tossed a coin for the result.

Known gaps: 萨利姆 is a draft, 马泰奥 is not written, and the shared last chapter is only outlined. No test shows that the game is fun, that the
writing is good, or how smoothly the 3D sea runs on a real phone.

## 2026-12-28 — Change of direction: walkable ports, a helm, a dashboard (preview under next/)

**Models:** Claude Fable 5.2 (lead: all of it; no subagents for this step).

The owner stopped new content and asked for new screens over the same rules, data, stories and saves:
ports the player walks through, a ship steered by hand on the chart, and a dashboard always round the
view with four menus (情报, 经营, 命令, 航海术). This first slice covers 柔佛 and 马六甲 and waits for the
owner's approval before any other port. It is published beside the live game, under `next/`, with its
own save database, so the live game is unchanged.

- `src/town/`: `maps.ts` holds each town's layout, `engine.ts` the collision grid and path-finding (plain
  code, tested in Node by `scripts/town-test.ts`), `figure.tsx` the walking figures, `TownView.tsx` the
  view. Buildings are the existing harbour drawings, stood on a ground the player walks over.
- Walking is by arrow keys or WASD, by a click, or by a tap. A building is entered by its door; what is
  inside is the same panel as before. Townspeople's talk about prices is filled in from the port's market
  on the day, and a port they name goes onto the chart.
- At sea the captain sets a heading (keys, a tap on the water, or the rose) and `sailHour` does the rest.
  Ports appear on the chart when known or when the lookout sights them; the crew furl the sails on arrival
  off a harbour. A posted navigator can still take a known route from the 航海术 menu.
- New rules, because the dashboard shows them: timber mends two points of hull a day at sea, and guns
  spend one piece of shot a volley. Other fleets never run dry; old saves with guns get a full locker.

Checked: the whole slice played in a browser by keys, clicks and taps at desktop and phone sizes, on the
development build and on the packed one. Not shown by any test: whether walking and steering feel good,
phone frame rates, and Safari or Firefox.
