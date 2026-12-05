// Solo play and a two-player match: misses, skipping the wait, stars, records, turns, rematch.
import { URL, check, equal, finish, launch, pairsOf, sleep, tools, watch } from './lib.mjs';

const browser = await launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
await ctx.addInitScript(() => {
  window.__buzz = [];
  navigator.vibrate = (p) => {
    window.__buzz.push(p);
    return true;
  };
});
const page = await ctx.newPage();
const errors = [];
watch(page, errors);
const { click, cards, deal, playPairs } = tools(page);
const flipped = () => page.locator('.memory-card-wrapper.flipped').count();

await page.goto(URL);
await click(/^Animals$/);
await click(/^12 cards/);
await click(/Start match/);
let labels = await deal();
let pairs = pairsOf(labels);
const [a0] = pairs[0];
const [b0] = pairs[1];
const [c0] = pairs[2];

// A miss with nothing to go on is quiet
await cards.nth(a0).click();
await cards.nth(b0).click();
await sleep(150);
equal('a blind miss shows no badge and does not buzz', [await page.locator('.streak-badge').count(), await page.evaluate(() => window.__buzz.length)], [0, 0]);
// Tapping the next card skips the wait and turns it
await sleep(250);
await cards.nth(c0).click();
await sleep(120);
equal('tapping the next card skips the wait and turns that card', await flipped(), 1);
// Turning a card seen before, and missing, is a real miss
await cards.nth(a0).click();
await sleep(150);
check('a miss on a card seen before shows a badge', (await page.locator('.streak-badge-title').count()) === 1);
equal('and buzzes', await page.evaluate(() => JSON.stringify(window.__buzz)), '[[30,50,30]]');
// A tap in the first moment after a miss does not skip it
await sleep(1300);
await cards.nth(a0).click();
await cards.nth(b0).click();
await cards.nth(c0).click({ delay: 0 });
await sleep(60);
equal('an instant tap right after a miss does not skip it', await flipped(), 2);
await sleep(1300);
await cards.nth(a0).click();
await cards.nth(b0).click();
await sleep(400);
await cards.nth(a0).click();
await sleep(100);
equal('tapping a missed card skips the wait without turning anything', await flipped(), 0);

// Finish the game: stars, stats and the first record
await playPairs(pairs);
await page.waitForSelector('.victory-modal');
equal('10 moves for 6 pairs is two stars', await page.getAttribute('.victory-stars', 'aria-label'), '2 of 3 stars');
equal('the first finished game says so', await page.textContent('.victory-best'), 'First game on this board. That is the score to beat.');
equal('moves shown', await page.locator('.victory-stat-value').nth(1).textContent(), '10');
equal('a win buzzes', await page.evaluate(() => JSON.stringify(window.__buzz.at(-1))), '[60,40,60,40,120]');
await click(/Play again/);
labels = await deal();
await playPairs(pairsOf(labels));
await page.waitForSelector('.victory-modal');
equal('a perfect game is three stars', await page.getAttribute('.victory-stars', 'aria-label'), '3 of 3 stars');
equal('and beats both records', await page.textContent('.victory-best'), 'New best time and fewest moves!');
const stored = JSON.parse(await page.evaluate(() => localStorage.getItem('memory_card_best')));
equal('the record is saved with 6 moves', stored['emojis-12']?.moves, 6);
await click(/Change settings/);
check('the setup screen shows the record', /Your best on this board: \d:\d\d · 6 moves/.test(await page.textContent('.setup-best')));

// Two players
await click(/2 players/);
await page.locator('.player-name-input').nth(0).fill('Ann');
await page.locator('.player-name-input').nth(1).fill('Bo');
equal('no solo record line with two players', await page.locator('.setup-best').count(), 0);
await click(/^16 cards/);
await click(/Start match/);
labels = await deal();
pairs = pairsOf(labels);
const starter = await page.textContent('.score-card.active .player-name');
const second = starter === 'Ann' ? 'Bo' : 'Ann';
// The starter misses once, the other player then takes every pair
await cards.nth(pairs[0][0]).click();
await cards.nth(pairs[1][0]).click();
await page.waitForSelector('.turn-flash', { timeout: 2000 });
equal('the turn passes with a banner', await page.textContent('.turn-flash'), `${second}, your turn`);
await sleep(1200);
equal('the banner goes away', await page.locator('.turn-flash').count(), 0);
await playPairs(pairs);
await page.waitForSelector('.victory-modal');
equal('the second player wins', await page.textContent('.victory-title'), `${second} wins the match!`);
equal('standings', await page.$$eval('.victory-rank-row', (r) => r.map((e) => e.textContent)), [`#1${second}8 pairs · 1 win`, `#2${starter}0 pairs · 0 wins`]);
await click(/Play again/);
await page.waitForSelector('.first-player-modal');
equal('last place starts the rematch', await page.textContent('.first-player-modal'), `🔁${starter} goes first!Last place starts the rematch.`);
await deal();
// A restart mid-game keeps the wins and draws the starter at random
await page.getByRole('button', { name: /^Restart$/ }).click();
await page.waitForSelector('.first-player-modal');
equal('a mid-game restart is a plain draw', await page.locator('.first-player-note').count(), 0);
check('and keeps the tally of wins', (await page.$$eval('.player-wins', (r) => r.map((e) => e.textContent))).sort().join() === '0 wins,1 win');
await page.reload();
equal('names are remembered', await page.$$eval('.player-name-input', (i) => i.map((e) => e.value)), ['Ann', 'Bo']);
equal('and so is the setup', await page.$$eval('.setup-form button[aria-pressed=true]', (b) => b.map((e) => e.textContent)), ['2 players', '16', 'Animals', 'Same picture', 'English']);

await finish(browser, errors);
