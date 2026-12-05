// Picture sets deal whole boards; picture to name; the move limit and the clock.
import { URL, check, equal, finish, launch, pairsOf, sleep, tools, watch } from './lib.mjs';

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 420, height: 800 } });
const errors = [];
watch(page, errors);
const { click, cards, deal, playPairs } = tools(page);
const faces = () =>
  page.$$eval('.memory-card-front', (els) =>
    els.map((e) => (e.querySelector('.card-name-only') ? 'name' : e.querySelector('.card-label') ? 'both' : 'picture')),
  );

await page.goto(URL);
for (const set of ['Food', 'Vehicles', 'ABC', '123', 'Faces', 'Asian faces', 'Places']) {
  await click(new RegExp(`^${set}$`));
  await click(/^48 cards/);
  await click(/Start match/);
  const pairs = pairsOf(await deal());
  check(`${set}: 48 cards in 24 different pairs`, pairs.length === 24 && pairs.every((p) => p.length === 2), pairs.length);
  equal(`${set}: no broken pictures`, await page.$$eval('.card-image', (els) => els.filter((i) => !i.naturalWidth).length), 0);
  await click(/New game/);
}

// Picture to name: each pair is one picture card and one name card
await click(/^Flags$/);
await click(/^12 cards/);
await click(/Picture to name/);
await click(/Start match/);
await page.waitForSelector('.peek-countdown', { timeout: 10000 });
const kinds = await faces();
let labels = await deal();
equal('six picture cards and six name cards', [kinds.filter((k) => k === 'picture').length, kinds.filter((k) => k === 'name').length], [6, 6]);
check('every pair is a picture and its name', pairsOf(labels).every(([a, b]) => kinds[a] !== kinds[b]));
await playPairs(pairsOf(labels));
await page.waitForSelector('.victory-modal');
equal('its record is kept apart from the same-picture board', await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('memory_card_best')))), ['flags+name-12']);
await click(/Change settings/);
await click(/Same picture/);
await click(/^Animals$/);

// Move limit: 12 moves for 6 pairs; the seventh miss leaves too few
await click(/Move limit/);
equal('move limit hint', await page.textContent('.setup-hint'), 'Clear the board in 12 moves.');
await click(/Start match/);
let pairs = pairsOf(await deal());
equal('the limit is shown', await page.textContent('.game-stats-row'), '0:000 of 12 moves, 6 misses to spare');
let misses = 0;
while ((await page.locator('.victory-modal').count()) === 0 && misses < 12) {
  await cards.nth(pairs[0][0]).click();
  await cards.nth(pairs[1][0]).click();
  await sleep(450);
  await page.locator('.card-grid-wrapper').click({ position: { x: 5, y: 5 } });
  await sleep(150);
  misses += 1;
}
equal('the game ends on the seventh miss', misses, 7);
equal('with the losing title', await page.textContent('.victory-title'), 'Too many misses!');
equal('and what was found', await page.textContent('.victory-scores'), '0 of 6 pairs found. The moves left cannot cover the rest.');
equal('no stars for a loss', await page.locator('.victory-stars').count(), 0);
check('no confetti for a loss', await page.locator('.confetti-container').isHidden());
await click(/Try again/);
await playPairs(pairsOf(await deal()));
await page.waitForSelector('.victory-modal');
equal('a clean game wins inside the limit', await page.textContent('.victory-scores'), 'Done with 6 moves to spare.');
await click(/Change settings/);

// Beat the clock: 48 seconds for 12 cards; the test drives the clock
await click(/Beat the clock/);
equal('clock hint', await page.textContent('.setup-hint'), 'Clear the board in 0:48.');
await page.clock.install();
await click(/Start match/);
await page.clock.runFor(5000);
equal('the time left is shown', await page.textContent('.game-stats-row'), '0:48 left0 moves');
await page.clock.runFor(40000);
equal('the last ten seconds are marked', await page.locator('.stat-item--low').count(), 1);
await page.clock.runFor(10000);
equal('time runs out', await page.textContent('.victory-title'), "Time's up!");

await finish(browser, errors);
