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
  - Faces: 24 famous portrait paintings, shown as oval portrait miniatures with an italic name label.
  - Places: 24 photographs (city, jungle, desert, reef and more), shown as full-bleed postcards with the name on a corner tab.
    Image sources and licences are listed in `CREDITS.md`; the files live in `src/assets/sets/`.
  - Custom uploads: Upload your own images and set custom names. Each game picks a random set from your library.
- **Match Styles**: "Same picture" (two identical cards) or "Picture to name" (one card shows the picture, its pair shows only the name).
- **Solo Games**: free play, Beat the clock (8 seconds per pair), Move limit (2 moves per pair), or vs Computer (easy, normal, hard; it remembers a share of the cards it sees).
- **Solo Records**: 1 to 3 stars from moves per pair, plus best time and fewest moves kept per board size and picture set (in the browser's local storage).
- **Rematches**: "Play again" keeps a tally of games won, and last place starts the next game.
- **Remembers Your Setup**: players, names, board size and picture set come back on the next visit.
- **Tap to Move On**: after a miss, tap the board (or the next card) instead of waiting.
- **Turn Hand-over**: the next player's name flashes in their colour; phones that support it vibrate on a match or a slip.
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
