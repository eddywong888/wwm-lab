# Memory Card Game

A responsive, highly interactive browser memory match game.

## Features

- **1-4 Players Mode**: Score tracking and turn management.
- **6 Board Sizes**: 12, 16, 24, 32, 40 or 48 cards (6 to 24 pairs).
- **Opening Peek**: every card is shown before play starts, 3 seconds on small boards up to 7 seconds on 48 cards. Pictures are loaded first so nothing shows blank.
- **Themes**:
  - Default: Country flags with country names (fetched via fast Flag CDN).
  - Animals, Food, Vehicles: emoji sets with names.
  - ABC: capital letters, named with both cases (Aa).
  - 123: the numbers 1 to 30, named in words.
  - Faces: 24 famous portrait paintings, shown full-card with the name on an ivory plaque.
  - Asian faces: 24 portraits from China, Korea, Japan, India and South-East Asia (emperors, a kabuki actor, Tagore, Raden Saleh, José Rizal and more), in the same full-card style.
  - Places: 24 photographs (city, jungle, desert, reef and more), shown as full-bleed postcards with the name on a corner tab.
    Image sources and licences are listed in `CREDITS.md`; the files live in `src/assets/sets/`.
  - Custom uploads: Upload your own images and set custom names. Each game picks a random set from your library.
- **Match Styles**: "Same picture" (two identical cards) or "Picture to name" (one card shows the picture, its pair shows only the name).
  Flags also offer "Flag to capital" and Animals "Animal to baby" (cat to kitten), both in English.
- **Names in Three Languages**: English, Bahasa Melayu or 中文 for Flags, Animals, Food, Vehicles, 123 and Places; in Asian faces, 中文 gives the Chinese sitters their Chinese names and leaves the others in English.
- **Say Names Aloud**: an on/off switch (setup screen and the speech button in the game) reads each card's name when it is turned, using the device's own voices. Sound off silences it too; a language the device has no voice for stays silent.
- **Solo Games**: free play, Beat the clock (8 seconds per pair), Move limit (2 moves per pair), or vs Computer (easy, normal, hard; it remembers a share of the cards it sees).
- **Daily Board**: one 24-card board a day, the same for everyone (it changes at each player's own midnight, and the picture sets take turns). The first finished game of the day is the result that counts; later games that day are practice. The result (stars, time, moves, days in a row) can be copied or shared as text. Kept in the browser's local storage for 60 days.
- **Solo Records**: 1 to 3 stars from moves per pair, plus best time and fewest moves kept per board size and picture set (in the browser's local storage).
- **Rematches**: "Play again" keeps a tally of games won, and last place starts the next game.
- **Remembers Your Setup**: players, names, board size and picture set come back on the next visit.
- **Tap to Move On**: after a miss, tap the board (or the next card) instead of waiting.
- **Turn Hand-over**: the next player's name flashes in their colour; phones that support it vibrate on a match or a slip.
- **Keyboard Play**: Tab reaches the board once; the arrow keys move from card to card (Home and End jump along a row) and Enter or Space turns a card.
- **Web Audio FX**: Synthetic retro sound effects generated in-browser.
- **Responsive Layout**: Ink-on-Paper theme, designed with pure CSS.

## Development

Run local dev server:
```bash
npm run dev
```

Build:
```bash
npm run build
```

Check the code (from the repo root):
```bash
npx eslint apps/memory-card
```

## Browser tests

`tests/` holds nine scripts that play the game in a headless browser: dealing, solo and two-player
games, the solo challenges, the computer opponent, a shared phone, a 320px phone, names and speech,
the daily board, and keyboard play. The runner builds the game into `tests/.site`, serves it itself (port 5198) and stops afterwards.

First time only:
```bash
cd tests
npm install
npx playwright-core install chromium-headless-shell
```

Then:
```bash
npm test              # everything, about 4 minutes
npm test -- daily     # only the files whose names contain "daily"
```

Each check prints `ok` or `FAIL`; the last line says whether every file passed. Run them before pushing a change to the game.
