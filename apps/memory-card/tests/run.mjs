// Starts the site locally, runs every *.test.mjs against it, and reports.
//   npm test                 all tests
//   npm test -- daily cpu    only the files whose names contain these words
import { spawn } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, '../../..');
const port = process.env.MEMORY_CARD_PORT ?? '5198';
const url = `http://127.0.0.1:${port}/apps/memory-card/`;
const only = process.argv.slice(2);
const files = readdirSync(here)
  .filter((f) => f.endsWith('.test.mjs'))
  .filter((f) => only.length === 0 || only.some((word) => f.includes(word)))
  .sort();

const server = spawn('npx', ['vite', '--host', '127.0.0.1', '--port', port, '--strictPort'], {
  cwd: repoRoot,
  stdio: ['ignore', 'pipe', 'pipe'],
  detached: true,
});
let serverLog = '';
server.stdout.on('data', (d) => (serverLog += d));
server.stderr.on('data', (d) => (serverLog += d));
const stopServer = () => {
  try {
    process.kill(-server.pid);
  } catch {
    // already gone
  }
};
process.on('SIGINT', () => {
  stopServer();
  process.exit(130);
});

async function waitForSite() {
  for (let i = 0; i < 60; i++) {
    if (server.exitCode !== null) throw new Error(`The site did not start:\n${serverLog}`);
    try {
      if ((await fetch(url)).ok) return;
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`The site did not answer at ${url}:\n${serverLog}`);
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
try {
  await waitForSite();
  for (const file of files) {
    console.log(`\n${file}`);
    if ((await runFile(file)) !== 0) failedFiles.push(file);
  }
} catch (e) {
  console.error(String(e.message ?? e));
  failedFiles = ['(setup)'];
} finally {
  stopServer();
}

console.log(
  failedFiles.length
    ? `\n${failedFiles.length} of ${files.length} test files failed: ${failedFiles.join(', ')}`
    : `\nAll ${files.length} test files passed.`,
);
process.exit(failedFiles.length ? 1 : 0);
