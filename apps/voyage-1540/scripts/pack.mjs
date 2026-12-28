/**
 * Publishes the built game without its source: copies dist/apps/voyage-1540 to prebuilt/web, which is committed.
 * Run from the repo root: npm run pack:voyage-1540
 */
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

// `node scripts/pack.mjs next` packs the preview build, which lives under next/ and has its own saves.
const next = process.argv[2] === 'next', web = new URL('../prebuilt/web', import.meta.url).pathname;
const built = new URL(next ? '../../../dist/apps/voyage-1540-next' : '../../../dist/apps/voyage-1540', import.meta.url).pathname, out = next ? join(web, 'next') : web;
if (!existsSync(join(built, 'index.html'))) throw new Error('Build the game first: ' + built);
const files = readdirSync(built, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => join(f.parentPath, f.name));
if (files.some((f) => f.endsWith('.map'))) throw new Error('Source maps would publish the private source.');
if (files.some((f) => f.endsWith('.js') && /__voyage|__sea\b|__sound/.test(readFileSync(f, 'utf8')))) throw new Error('The development handle is still in the bundle.');
const known = new Set(readFileSync(new URL('font-chars.txt', import.meta.url), 'utf8'));
const used = new Set(files.filter((f) => /\.(js|html)$/.test(f)).flatMap((f) => [...readFileSync(f, 'utf8')]).filter((c) => /[\u2000-\u206f\u3000-\u9fff\uff00-\uffef]/.test(c)));
const lacking = [...used].filter((c) => !known.has(c));
if (lacking.length) throw new Error(`The font lacks ${lacking.join('')}. Run: python3 scripts/build-font.py`);
// A normal pack leaves the preview alone, and the other way round.
for (const f of existsSync(out) ? readdirSync(out) : []) if (next || f !== 'next') rmSync(join(out, f), { recursive: true, force: true });
mkdirSync(out, { recursive: true });
cpSync(built, out, { recursive: true });
if (next) rmSync(built, { recursive: true, force: true });
console.log(`✓ prebuilt/web${next ? '/next' : ''} refreshed, ${files.length} files`);
