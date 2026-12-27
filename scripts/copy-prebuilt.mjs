/**
 * Copies committed prebuilt bundles (games shipped without source) into dist/.
 * Runs as the last step of the root build, so deploys work on machines that
 * don't have the private game sources (e.g. Cloudflare Pages CI).
 *
 * Each entry maps a committed folder inside the app to its place in dist/.
 */
import { cpSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const dist = join(root, 'dist');

const BUNDLES = [
  ['apps/thane-war/prebuilt/web', 'apps/thane-war'],
  ['apps/thane-war/prebuilt/downloads', 'downloads'],
  ['apps/thane-war-2/prebuilt/web', 'apps/thane-war-2'],
  ['apps/thane-war-2/prebuilt/downloads', 'downloads'],
  ['apps/thane-war-3/prebuilt/web', 'apps/thane-war-3'],
  ['apps/thane-war-3/prebuilt/downloads', 'downloads'],
  ['apps/voyage-1540/prebuilt/web', 'apps/voyage-1540'],
];

for (const [from, to] of BUNDLES) {
  const src = join(root, from);
  if (existsSync(src)) {
    cpSync(src, join(dist, to), { recursive: true });
    console.log(`✓ ${from} → dist/${to}`);
  } else {
    console.log(`(missing ${from}, skipping)`);
  }
}
