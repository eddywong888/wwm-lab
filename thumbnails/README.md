# Landing page thumbnails

Sources for five of the project card pictures in `public/previews/` (1800×1125, the card's 16:10 crop):

| Source | Output |
| --- | --- |
| `wwm-lab.html` | `public/previews/wwm-lab.jpg` |
| `thane-war.html` | `public/previews/thane-war.jpg` |
| `thane-war-2.html` | `public/previews/thane-war-2.jpg` |
| `thane-war-3.html` | `public/previews/thane-war-3.jpg` |
| `last-card.html` | `public/previews/last-card.jpg` |

`base.css` holds the shared layout and type. `sprites/` holds unit sprites exported from each game's
`buildSprites()` (spearman and orc, facing each other). The Thane War III pair are not pixel art: they are
`drawUnit(...)` from `apps/thane-war-3/src/assets/art/figures.ts` drawn at 20x (headings 3 and 5) and cropped. The wwm-lab page uses `public/avatar.jpg`.
`last-card.html` is self-contained: the five cards are the game's own SVGs, copied from the home screen.
If the card artwork changes, run the site (`npm run dev`), open `/apps/last-card/`, and replace each
`<svg>` in the file with the matching one from `.home__fan` (copy its outer HTML from the browser's inspector).
The Memory Card Match source is in `apps/memory-card/thumbnail/`.
The Wing It picture (`public/previews/wing-it.jpg`) has no source page: it is a 1800×1125 screenshot of the game itself, a six-bird race
just after take-off, with the home screen's title laid over it.

Fonts load from Google Fonts, so rendering needs network. To re-render one, from this folder:

```sh
chrome-headless-shell --no-sandbox --hide-scrollbars --allow-file-access-from-files \
  --window-size=1800,1125 --virtual-time-budget=8000 --screenshot=out.png "file://$PWD/thane-war.html"
python3 -c "from PIL import Image; Image.open('out.png').convert('RGB').save('../public/previews/thane-war.jpg', quality=90, optimize=True, progressive=True)"
rm out.png
```

Any headless Chromium works (Playwright's is under `~/.cache/ms-playwright/`).
Then bump the `?v=` on the image URL in `src/components/ProjectGrid.tsx`, because browsers cache the old picture.
