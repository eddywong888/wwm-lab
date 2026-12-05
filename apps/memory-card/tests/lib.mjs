// Shared helpers for the browser tests. Each test file is a plain script:
// it plays the game in a headless browser and calls check() on what it sees.
import { chromium } from 'playwright-core';
import zlib from 'node:zlib';

export const URL = process.env.MEMORY_CARD_URL;
if (!URL) {
  console.error('Run the tests with "npm test" (it starts the site and sets MEMORY_CARD_URL).');
  process.exit(2);
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let failed = 0;
export function check(name, ok, detail) {
  if (ok) {
    console.log(`  ok    ${name}`);
  } else {
    failed += 1;
    console.log(`  FAIL  ${name}${detail === undefined ? '' : `\n        got: ${JSON.stringify(detail)}`}`);
  }
}
export const equal = (name, got, want) => check(name, JSON.stringify(got) === JSON.stringify(want), got);

// CHROME_PATH points at a browser to use instead of the one Playwright installed
export const launch = () => chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});

/** Collects uncaught page errors; every test ends by checking there were none. */
export function watch(page, errors) {
  page.on('pageerror', (e) => errors.push(String(e)));
}

export async function finish(browser, errors) {
  check('no errors on the page', errors.length === 0, errors);
  await browser.close();
  process.exit(failed ? 1 : 0);
}

/** Things every test does to the page. */
export function tools(page) {
  const click = (re) => page.getByRole('button', { name: re }).first().click();
  const cards = page.locator('.memory-card-wrapper');
  // Card names in board order, read while the opening peek shows them
  const peekLabels = async () => {
    await page.waitForSelector('.peek-countdown', { timeout: 10000 });
    return page.$$eval('.memory-card-wrapper', (els) => els.map((e) => e.getAttribute('aria-label')));
  };
  const untilPlay = () => page.waitForSelector('.game-stats-row', { timeout: 12000 });
  const deal = async () => {
    const labels = await peekLabels();
    await untilPlay();
    return labels;
  };
  const playPairs = async (pairs) => {
    for (const [a, b] of pairs) {
      await cards.nth(a).click();
      await cards.nth(b).click();
      await sleep(650);
    }
  };
  return { click, cards, peekLabels, untilPlay, deal, playPairs };
}

/** Board positions grouped into pairs, from the names read during the peek. */
export function pairsOf(labels) {
  const byName = {};
  labels.forEach((name, i) => (byName[name] ||= []).push(i));
  return Object.values(byName);
}

/** A small one-colour PNG, for filling the photo library without shipping picture files. */
export function png(r, g, b, size = 48) {
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(zlib.crc32(body) >>> 0, body.length + 4);
    return out;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(size, 0);
  head.writeUInt32BE(size, 4);
  head.set([8, 2, 0, 0, 0], 8); // 8 bits per channel, RGB
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(size * 3).map((_, i) => [r, g, b][i % 3])]);
  const pixels = zlib.deflateSync(Buffer.concat(Array.from({ length: size }, () => row)));
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', head),
    chunk('IDAT', pixels),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
