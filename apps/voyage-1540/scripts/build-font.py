"""Cuts Noto Serif CJK SC (SIL Open Font License 1.1) into small pieces holding only the characters the game uses.

Run from this folder after adding text: python3 scripts/build-font.py
The commonest characters share the first piece and the rest follow by frequency. The browser fetches a piece only
when one of its characters appears, so the download stays small while the text grows.
Needs fonttools, brotli and the Noto Serif CJK system fonts. scripts/pack.mjs refuses to publish text the font lacks.
"""
from collections import Counter
from pathlib import Path
from fontTools import subset
from fontTools.ttLib import TTCollection

app = Path(__file__).resolve().parent.parent
out = app / 'src/ui/fonts'
out.mkdir(exist_ok=True)
files = [p for p in sorted((app / 'src').rglob('*.ts*')) if p.name != 'coastData.ts']
uses = Counter(c for p in files for c in p.read_text('utf8') if ord(c) >= 0x20)
latin = [chr(c) for c in range(0x20, 0x7f)]
rest = [c for c, _ in sorted(((c, n) for c, n in uses.items() if c not in latin), key=lambda x: (-x[1], x[0]))]
pieces = [latin + rest[:500]] + [rest[i:i + 300] for i in range(500, len(rest), 300)]

for old in out.glob('voyage-*.woff2'):
    old.unlink()
css, covered = [], set()
for weight, name in ((400, 'Regular'), (700, 'Bold')):
    sizes, missing = [], []
    for n, piece in enumerate(pieces):
        fonts = TTCollection(f'/usr/share/fonts/opentype/noto/NotoSerifCJK-{name}.ttc').fonts
        font = next(f for f in fonts if f['name'].getDebugName(1).startswith('Noto Serif CJK SC'))
        s = subset.Subsetter(subset.Options(layout_features=['kern', 'tnum', 'locl', 'ccmp'], notdef_outline=True, hinting=False, name_IDs=[0, 1, 2, 13, 14]))
        s.populate(text=''.join(piece))
        s.subset(font)
        have = set(font.getBestCmap())
        covered |= have
        missing += [c for c in piece if ord(c) not in have]
        file = out / f'voyage-{weight}-{n}.woff2'
        font.flavor = 'woff2'
        font.save(file)
        sizes.append(file.stat().st_size // 1024)
        ranges = ', '.join(f'U+{c:X}' for c in sorted(have))
        css.append(f'@font-face {{ font-family: "Voyage Serif"; src: url("./{file.name}") format("woff2"); font-weight: {weight}; font-display: swap; unicode-range: {ranges}; }}')
    print(name, len(covered), 'characters in', len(pieces), 'pieces, kB:', sizes, 'missing:', ''.join(missing) or 'none')
(out / 'fonts.css').write_text('/* Written by scripts/build-font.py */\n' + '\n'.join(css) + '\n', 'utf8')
(app / 'scripts/font-chars.txt').write_text(''.join(chr(c) for c in sorted(covered)), 'utf8')
