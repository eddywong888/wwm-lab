# Last Card

An original multiplayer shedding card game for 2 to 6 players. Everyone plays on their own phone or computer: one person creates a room, the others join by scanning a QR code or typing a 4-letter code. Any seat can be a bot.

## Rules

- 94-card deck: four suits (Sun, Moon, Star, Wave) with numbers 1-8 (two copies each), `skip` x2, `turn` x2, `plus2` x2 per suit, plus `wild` x4 and `storm` x2 (suitless).
- Deal 7 each. The starting discard is always a number card; its suit is the active suit.
- Play a card if it is suitless, matches the active suit, or matches the top card's rank.
- `skip`: next player loses their turn. `turn`: direction reverses (with 2 players it acts like skip). `plus2`: next player draws 2 unless they stack another `plus2`; whoever cannot stack draws the whole pile and their turn ends. `wild`: choose the suit. `storm`: every other player draws 1, and you choose the suit.
- Cannot or will not play: draw 1, then play only that card (if legal) or pass.
- First to empty their hand wins the round (+1 win). Wins persist across rounds; the starting seat rotates each round. 
- Last card: say it (the `call` action) on your turn before playing down to one card. If you forget, any other player may `catch` you until the next player acts, and you draw 2. You can still call late if nobody has caught you. Bots catch people after 2.5 seconds and forget to call 15% of the time.

## How multiplayer works

Host-authoritative WebRTC via [PeerJS](https://peerjs.com) and its free public broker. The host's browser owns the game state and runs the rules; guests only send intents (play / draw / pass / call / catch) and receive their own view of the table (never other hands or the deck order). Game data flows device to device, so this site runs no game server. The broker is used only to introduce peers. The host peer id is `wwmlab-lastcard-<CODE>`.

Guests keep a per-room player id in `localStorage`, so a refresh or dropped connection re-joins the same seat. The host's state is saved in `sessionStorage`, so reloading the host tab offers to resume the room. A disconnected player is played by the bot after 8 seconds.

### Known limits

- The host must keep the tab open (and the screen awake; the app requests a wake lock during rounds). If the host leaves, the game ends.
- Some strict mobile or corporate networks block WebRTC peer connections (no TURN relay is configured).
- The public broker is a free shared service with no uptime guarantee.

## Layout

- `src/game/`: pure rules engine (no React, DOM or PeerJS). Runs directly under Node.
- `src/net/`: PeerJS host and guest rooms, message protocol and validators.
- `src/components/`: React UI.
- `scripts/simulate.ts`: bot-only simulation and rule assertions.

## Development

```bash
npm run dev          # from the repo root: http://localhost:5173/apps/last-card/
npm run build        # from apps/last-card via the root: npm run build --prefix apps/last-card
npm run test:rules   # from apps/last-card: node scripts/simulate.ts
```

Dependencies are installed at the repo root only.
