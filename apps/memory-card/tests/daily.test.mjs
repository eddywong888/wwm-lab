// The daily board: the same deal for everyone on a date, one result per day, sharing, the streak.
import { URL, check, equal, finish, launch, pairsOf, sleep, tools, watch } from './lib.mjs';

const browser = await launch();
const errors = [];

/** A fresh visitor (empty storage) whose clock says it is this date, mid-morning. */
async function visitor(date, width = 1280) {
  const ctx = await browser.newContext({ viewport: { width, height: 800 } });
  await ctx.addInitScript(() => {
    window.__copied = [];
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => void window.__copied.push(t) }, configurable: true });
  });
  return openOn(ctx, date);
}
/** A page in this visitor's browser with the clock set to the date; time then runs normally. */
async function openOn(ctx, date) {
  const page = await ctx.newPage();
  watch(page, errors);
  await page.clock.install({ time: new Date(`${date}T10:00:00`) });
  await page.goto(URL);
  return page;
}
const tick = (_page, ms) => sleep(ms);
async function dealDaily(page, button = /Play today’s board/) {
  await page.getByRole('button', { name: button }).click();
  await tick(page, 300);
  await page.waitForSelector('.peek-countdown', { timeout: 10000 });
  const labels = await page.$$eval('.memory-card-wrapper', (els) => els.map((e) => e.getAttribute('aria-label')));
  await page.waitForSelector('.game-stats-row', { timeout: 12000 });
  return labels;
}
async function playAll(page, labels, missesFirst = 0) {
  const cards = page.locator('.memory-card-wrapper');
  const pairs = pairsOf(labels);
  for (let i = 0; i < missesFirst; i++) {
    await cards.nth(pairs[0][0]).click();
    await cards.nth(pairs[1][0]).click();
    await tick(page, 1400);
  }
  for (const [a, b] of pairs) {
    await cards.nth(a).click();
    await cards.nth(b).click();
    await tick(page, 700);
  }
  await page.waitForSelector('.victory-modal');
}

// Two different visitors on the same day get the same board; another day differs
const ann = await visitor('2026-12-05');
equal('the panel shows the date and the set', await ann.textContent('.daily-leaf'), 'Dec5');
check('and says what today is', /^(Animals|Flags|Food|Places|Vehicles|Faces|123|Asian faces|ABC), 24 cards\. The same board for everyone today\.$/.test((await ann.textContent('.daily-line')).replace(/^.*?: /, '')), await ann.textContent('.daily-line'));
const annBoard = await dealDaily(ann);
const bo = await visitor('2026-12-05', 360);
equal('the panel fits a 360px phone', await bo.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
const boBoard = await dealDaily(bo);
equal('24 cards in 12 pairs', [annBoard.length, pairsOf(annBoard).length], [24, 12]);
equal('two visitors on the same day get the same board', boBoard, annBoard);
const later = await visitor('2026-12-06');
const nextBoard = await dealDaily(later);
check('the next day has a different board', JSON.stringify(nextBoard) !== JSON.stringify(annBoard));
check('from a different picture set', (await later.textContent('.game-status-text')) && pairsOf(nextBoard).every((p) => !annBoard.includes(nextBoard[p[0]])));
await later.context().close();
await bo.context().close();

// Restart deals the same cards again
check('the status line names the daily board', /^Daily board, Sat 5 Dec\. 0 of 12 pairs found\.$/.test(await ann.textContent('.game-status-text')), await ann.textContent('.game-status-text'));
await ann.getByRole('button', { name: /^Restart$/ }).click();
await tick(ann, 300);
await ann.waitForSelector('.peek-countdown');
equal('restart deals the same board', await ann.$$eval('.memory-card-wrapper', (els) => els.map((e) => e.getAttribute('aria-label'))), annBoard);
await ann.waitForSelector('.game-stats-row', { timeout: 12000 });

// First finished game: 4 misses then every pair = 16 moves for 12 pairs, three stars
await playAll(ann, annBoard, 4);
equal('the win names the daily board', await ann.textContent('.victory-scores'), 'Daily board, Sat 5 Dec.');
equal('16 moves for 12 pairs is three stars', await ann.getAttribute('.victory-stars', 'aria-label'), '3 of 3 stars');
equal('it is the result for the day', await ann.textContent('.victory-daily .victory-best'), 'That is your result for today. A new board comes tomorrow.');
const stored = await ann.evaluate(() => JSON.parse(localStorage.getItem('memory_card_daily')));
equal('saved under the date', [Object.keys(stored), stored['2026-12-05'].moves, stored['2026-12-05'].stars], [['2026-12-05'], 16, 3]);
equal('ordinary records are left alone', await ann.evaluate(() => localStorage.getItem('memory_card_best')), null);
await ann.getByRole('button', { name: 'Copy result' }).click();
await tick(ann, 100);
const copied = (await ann.evaluate(() => window.__copied.at(-1))) ?? '';
const lines = copied.split('\n');
equal('the copied result has four lines', lines.length, 4);
equal('line 1: the game and the date', lines[0], 'Memory Card Match, daily board 5 Dec 2026');
check('line 2: the set and size', /, 24 cards$/.test(lines[1]), lines[1]);
check('line 3: stars, time and moves', /^★★★ \d:\d\d, 16 moves$/.test(lines[2]), lines[2]);
equal('line 4: the link', lines[3], URL);
equal('the button confirms', await ann.getByRole('button', { name: 'Copied' }).count(), 1);

// A second game the same day is practice and does not replace the result
await ann.getByRole('button', { name: /Play again/ }).click();
await tick(ann, 300);
await ann.waitForSelector('.game-stats-row', { timeout: 12000 });
await playAll(ann, annBoard, 0);
check('a second game is a practice round', /^Practice round\. Your result for today stays \d:\d\d · 16 moves\.$/.test(await ann.textContent('.victory-daily .victory-best')), await ann.textContent('.victory-daily .victory-best'));
equal('the stored result is unchanged', await ann.evaluate(() => JSON.parse(localStorage.getItem('memory_card_daily'))['2026-12-05'].moves), 16);
await ann.getByRole('button', { name: 'Back to start' }).click();
check('the start screen shows the result', /^★★★ \d:\d\d, 16 moves$/.test(await ann.textContent('.daily-result')), await ann.textContent('.daily-result'));
equal('and offers practice and copying', [await ann.getByRole('button', { name: 'Play again for practice' }).count(), await ann.getByRole('button', { name: 'Copy result' }).count()], [1, 1]);
equal('the saved setup is untouched by the daily board', await ann.evaluate(() => localStorage.getItem('memory_card_setup')), null);

// The next day: a new board, and the streak carries on
const next = await openOn(ann.context(), '2026-12-06');
equal('the next morning the panel shows the new date', await next.textContent('.daily-leaf'), 'Dec6');
equal('and the run so far', await next.textContent('.daily-result'), '1 day in a row so far. Play today to keep it going.');
const day2 = await dealDaily(next);
await playAll(next, day2, 0);
equal('two days running is a streak', await next.textContent('.victory-daily .victory-best'), 'That is your result for today. 2 days in a row.');
await next.getByRole('button', { name: 'Copy result' }).click();
await tick(next, 100);
check('the streak goes into the shared text', ((await next.evaluate(() => window.__copied.at(-1))) ?? '').includes('\n2 days in a row\n'));

await finish(browser, errors);
