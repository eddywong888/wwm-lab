"""Cuts Noto Serif CJK SC (SIL Open Font License 1.1) down to the characters the game uses.

Run from this folder after adding text: python3 scripts/build-font.py
Needs fonttools, brotli and the Noto Serif CJK system fonts. scripts/pack.mjs refuses to publish text the font lacks.
"""
from pathlib import Path
from fontTools import subset
from fontTools.ttLib import TTCollection

app = Path(__file__).resolve().parent.parent
out = app / 'src/ui/fonts'
out.mkdir(exist_ok=True)
text = ''.join(p.read_text('utf8') for p in sorted((app / 'src').rglob('*.ts*')) if p.name != 'coastData.ts') + (app / 'index.html').read_text('utf8')
chars = sorted({c for c in text if ord(c) >= 0x20} | {chr(c) for c in range(0x20, 0x7f)})
for weight, name in ((400, 'Regular'), (700, 'Bold')):
    fonts = TTCollection(f'/usr/share/fonts/opentype/noto/NotoSerifCJK-{name}.ttc').fonts
    font = next(f for f in fonts if f['name'].getDebugName(1).startswith('Noto Serif CJK SC'))
    opts = subset.Options(flavor='woff2', layout_features=['kern', 'tnum', 'locl', 'ccmp'], notdef_outline=True, hinting=False, name_IDs=[0, 1, 2, 13, 14])
    s = subset.Subsetter(opts)
    s.populate(text=''.join(chars))
    s.subset(font)
    have = set(font.getBestCmap())
    missing = [c for c in chars if ord(c) not in have]
    font.flavor = 'woff2'
    font.save(out / f'voyage-{weight}.woff2')
    print(name, len(have), 'characters,', (out / f'voyage-{weight}.woff2').stat().st_size // 1024, 'kB, missing:', ''.join(missing) or 'none')
(app / 'scripts/font-chars.txt').write_text(''.join(chr(c) for c in sorted(have)), 'utf8')
