# Last Card

An original multiplayer shedding card game for 2 to 6 players. Everyone plays on their own phone or computer: one person creates a room, the others join by scanning a QR code or typing a 4-letter code. Any seat can be a bot.

## Rules

- 94-card deck: four suits (Sun, Moon, Star, Wave) with numbers 1-8 (two copies each), `skip` x2, `turn` x2, `plus2` x2 per suit, plus `wild` x4 and `storm` x2 (suitless).
- Deal 7 each. The starting discard is always a number card; its suit is the active suit.
- Play a card if it is suitless, matches the active suit, or matches the top card's rank.
- `skip`: next player loses their turn. `turn`: direction reverses (with 2 players it acts like skip). `plus2`: next player draws 2 unless they stack another `plus2`; whoever cannot stack draws the whole pile and their turn ends. `wild`: choose the suit. `storm`: every other player draws 1, and you choose the suit.
- Cannot or will not play: draw 1, then play only that card (if legal) or pass.
- First to empty their hand wins the round and scores the cards left in the other hands: number cards are worth their number, `skip`, `turn` and `plus2` are worth 10, `wild` and `storm` are worth 20. Scores carry across rounds; the starting seat rotates each round. With a points target set (100, 200 or 300) the first player to reach it wins the game, and the host's next start is a fresh game with scores back at zero.
- Last card: say it (the `call` action) on your turn before playing down to one card. If you forget, any other player may `catch` you until the next player acts, and you draw 2. You can still call late if nobody has caught you. Bots catch people after 2.5 seconds and forget to call 15% of the time.
- House rules, set by the host in the lobby: `+2` stacking on or off (off: you just draw 2), draw one card or draw until a card fits, a starting hand of 5, 7 or 10, whether playable cards lift out of the hand, a points target (off, 100, 200, 300) and a turn timer (off, 15, 30, 60 seconds). The defaults are the rules above, with no target and no timer.
- Lift hint: with the house rule on, each player can still switch the lift off for themselves with the Lift pill beside their hand (kept on the device). With the lift off, any card can be tapped and one that does not fit stays in the hand.
- On each device: the Sort pill beside the hand lays the hand out as dealt, by suit or by number; every seat shows how many cards that player has left; and when a player goes down to one card a bold notice shows over the piles with its own sound. The home screen keeps that device's stats (rounds played and won, points, best round, best winning run, games won).
- Turn timer: runs for people at the table, once per turn (a draw does not restart it). When it runs out the player draws (a waiting `plus2` pile if there is one) and the turn passes. The host owns the clock and sends the time left with each view.

## How multiplayer works

Host-authoritative WebRTC via [PeerJS](https://peerjs.com) and its free public broker. The host's browser owns the game state and runs the rules; guests only send intents (play / draw / pass / call / catch) and receive their own view of the table (never other hands or the deck order). Game data flows device to device, so this site runs no game server. The broker is used only to introduce peers. The host peer id is `wwmlab-lastcard-<CODE>`.

Guests keep a per-room player id in `localStorage`, so a refresh or dropped connection re-joins the same seat. The host's state is saved in `sessionStorage`, so reloading the host tab offers to resume the room.

Dropping and coming back:

- Guests send a heartbeat every 2.5 seconds. A guest that goes quiet for 8 seconds is marked offline even if its connection still looks open (a closed page or a dead phone), and the guest does the same check on the host.
- An offline player gets one 8-second grace period; after that the bot plays their turns at normal bot speed. A player who taps Leave mid-round is played by the bot at once.
- The guest reconnects on its own for about 150 seconds, and straight away when the page becomes visible again or the network returns. After that it shows Try again; the seat is not given up.
- The home screen remembers the last room joined as a guest (for 3 hours) and offers Rejoin game.
- A device with no saved id (another phone, cleared storage) can take an offline seat back by joining with the same name. A different name is turned away once the game has started.

Host handover:

- The deputy is the first connected guest in seat order (on the current version of the page). The host sends the deputy the full game state after every change. That means this one device's browser memory holds the other hands and the deck order.
- If the host disappears, the deputy takes over about 10 seconds after the host was last heard from, under the same room code, so the other guests reconnect to it by themselves. If the host's device died without closing the page, the broker can take up to about a minute to release the room code, so it can take that long.
- The old host's seat stays theirs: the bot plays their turns, and if they come back they rejoin as a normal player in that seat. In the lobby their seat is simply removed.

### Known limits

- Handover needs at least one other person at the table on the current version of the page. With only bots, if the host leaves the game still ends. If the host and the deputy vanish together, the game ends too. The host should still keep the tab open and the screen awake (the app requests a wake lock during rounds).
- Some strict mobile or corporate networks block WebRTC peer connections (no TURN relay is configured).
- The public broker is a free shared service with no uptime guarantee.

## Layout

- `src/game/`: pure rules engine (no React, DOM or PeerJS). Runs directly under Node.
- `src/net/`: PeerJS host and guest rooms, message protocol and validators, quick reactions.
- `src/components/`: React UI.
- `scripts/simulate.ts`: bot-only simulation and rule assertions.

## The 3D table

The table is plain CSS 3D, no WebGL. `.felt` leans back by `TILT_X` degrees (`src/flights.ts`; the stylesheet reads the same number from `--tilt-x`), the draw pile is a stack of slabs that gets lower as it runs down, and the count badge stands up on its corner.

Cards that move (the deal, a draw, a play) are stand-ins drawn in `Flights.tsx`: a two-sided card animated with the Web Animations API from one measured spot to another. The real card in the hand or on the pile is hidden (`visibility`) until its stand-in lands. The layout effect in `Table.tsx` works out what moved by comparing the view with the one before; nothing about it reaches the host or the rules.

- `filter` on an element flattens its 3D children, so the deck and the discard pile use a blurred shadow element instead of `drop-shadow`.
- A stand-in measures the hand card it flies to, so hand cards must not have an entrance animation of their own.
- With "reduce motion" set on the device the felt lies flat and nothing flies.

## Player pictures

Each player shows one of 12 famous portrait faces (`src/game/avatars.ts`, images in `src/assets/avatars/`, sources in
`CREDITS.md`). You pick yours under the name box on the home screen; the choice is kept on the device
(`wwmlab-lastcard-avatar`) and sent to the host when you join. Two people may pick the same face. Bots take faces
nobody shows and carry a small robot badge; a bot moves to another face when a person joins with its face. A guest
on an older copy of the page sends no face and is given a free one; a host on an older copy sends none, and players
then show their first letter as before.

## Character voices

Each face speaks when its player draws, passes, says "Last card", catches someone, wins, or plays a Skip, Turn, +2,
Wild or Storm (`src/voice.ts`). The words are spoken by the device's own English voice (the browser's speech
synthesis), bent by a pitch and speed per character; each character has a few lines of its own, made up for the game.
The table picks the lines out of the game log, one per update. "Last card", a catch and a win interrupt whoever is
talking; other lines are dropped while someone talks, so fast bots do not queue up. The sound switch silences the
voices too, and a device with no English voice stays quiet.

## Sounds

Placing, drawing and shuffling cards play real recordings (`src/assets/sounds/`, CC0, see `CREDITS.md`), fetched
after the first tap; the special cards use a firmer card slap and the Storm a fan of cards. The signals (your turn,
last card, caught, win, lose, the timer) are still synthesised in `src/sound.ts`. Until a recording has loaded its
old synthesised stand-in plays.

## Development

```bash
npm run dev          # from the repo root: http://localhost:5173/apps/last-card/
npm run build        # from apps/last-card via the root: npm run build --prefix apps/last-card
npm run test:rules   # from apps/last-card: compiles the rules engine and runs scripts/simulate.ts
```

`npm run build` runs the rules test first, so a broken rule fails the build (and the deploy) instead of going live. The build runs a short version (400 games, a few seconds); `npm run test:rules` runs all 3,600. The test is compiled with `tsc` into `.rules-test/` (see `tsconfig.rules.json`), so it does not depend on Node being able to run TypeScript directly.

Quick reactions (six emoji) are relayed by the host and shown over a player's seat for a moment. They are not part of the game state; the host drops unknown emoji and bursts from one player.

Dependencies are installed at the repo root only.
