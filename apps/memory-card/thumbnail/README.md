# Landing page thumbnail

`thumb.html` is the source of `public/previews/memory-card.jpg` (1800×1125, the 16:10 crop of the project card).
`my.svg` is the flag on the face-up pair (from flagcdn.com). Fonts load from Google Fonts, so rendering needs network.

To re-render after an edit, from this folder:

```sh
chrome-headless-shell --no-sandbox --hide-scrollbars --window-size=1800,1125 \
  --virtual-time-budget=8000 --screenshot=out.png "file://$PWD/thumb.html"
python3 -c "from PIL import Image; Image.open('out.png').convert('RGB').save('../../../public/previews/memory-card.jpg', quality=88, optimize=True, progressive=True)"
rm out.png
```

Any headless Chromium works (Playwright's is under `~/.cache/ms-playwright/`).
Then bump the `?v=` on the image URL in `src/components/ProjectGrid.tsx`, because browsers cache the old picture.
