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

## Adding text

The bundled font holds only the characters the game uses. After adding story text, run
`python3 scripts/build-font.py`; packing fails if a character is missing.
