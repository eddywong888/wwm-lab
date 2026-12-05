// Builds the game, serves it locally, runs every *.test.mjs against it, and reports.
//   npm test                 all tests
//   npm test -- daily cpu    only the files whose names contain these words
import { spawn, spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { dirname, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const appDir = resolve(here, '..');
const BASE = '/apps/memory-card/';
const port = process.env.MEMORY_CARD_PORT ?? '5198';
const url = `http://127.0.0.1:${port}${BASE}`;
const only = process.argv.slice(2);
const files = readdirSync(here)
  .filter((f) => f.endsWith('.test.mjs'))
  .filter((f) => only.length === 0 || only.some((word) => f.includes(word)))
  .sort();

// The tests run against a real build of the game, kept in tests/.site and
// served from here, so nothing else going on in the repo can disturb them.
const siteDir = resolve(here, '.site');
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', jpg: 'image/jpeg', png: 'image/png', svg: 'image/svg+xml', json: 'application/json', woff2: 'font/woff2', ico: 'image/x-icon' };

function build() {
  const result = spawnSync('npx', ['vite', 'build', '--outDir', siteDir, '--emptyOutDir', '--logLevel', 'warn'], {
    cwd: appDir,
    stdio: 'inherit',
  });
  if (result.status !== 0) throw new Error('The game did not build.');
}

function serve() {
  const server = createServer(async (req, res) => {
    const path = decodeURIComponent(new URL(req.url, url).pathname);
    const inside = path.startsWith(BASE) ? path.slice(BASE.length) || 'index.html' : null;
    const file = inside === null ? null : resolve(siteDir, inside);
    try {
      if (!file || !file.startsWith(siteDir)) throw new Error('outside the site');
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': TYPES[extname(file).slice(1)] ?? 'application/octet-stream' });
      res.end(body);
    } catch {
      res.writeHead(404).end('Not found');
    }
  });
  return new Promise((ready, fail) => {
    server.once('error', fail);
    server.listen(Number(port), '127.0.0.1', () => ready(server));
  });
}

const runFile = (file) =>
  new Promise((done) => {
    const child = spawn(process.execPath, [resolve(here, file)], {
      stdio: 'inherit',
      env: { ...process.env, MEMORY_CARD_URL: url },
    });
    child.on('exit', (code) => done(code ?? 1));
  });

let failedFiles = [];
let server = null;
try {
  build();
  server = await serve();
  for (const file of files) {
    console.log(`\n${file}`);
    if ((await runFile(file)) !== 0) failedFiles.push(file);
  }
} catch (e) {
  console.error(String(e.message ?? e));
  failedFiles = ['(setup)'];
} finally {
  server?.close();
  server?.closeAllConnections();
}

console.log(
  failedFiles.length
    ? `\n${failedFiles.length} of ${files.length} test files failed: ${failedFiles.join(', ')}`
    : `\nAll ${files.length} test files passed.`,
);
process.exit(failedFiles.length ? 1 : 0);
