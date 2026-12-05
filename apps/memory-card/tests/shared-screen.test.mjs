// Several people at one phone: nobody can skip another player's miss too early, ties, the tally.
import { URL, check, equal, finish, launch, pairsOf, sleep, tools, watch } from './lib.mjs';

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 360, height: 740 } });
const errors = [];
watch(page, errors);
const { click, cards, deal, playPairs } = tools(page);
const flipped = () => page.locator('.memory-card-wrapper.flipped').count();

await page.goto(URL);
await click(/2 players/);
await page.locator('.player-name-input').nth(0).fill('Bartholomew III');
await page.locator('.player-name-input').nth(1).fill('Wilhelmina Rose');
await click(/^Animals$/);
await click(/^12 cards/);
equal('the setup page does not scroll sideways at 360px', await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
await click(/Start match/);
let pairs = pairsOf(await deal());

await cards.nth(pairs[0][0]).click();
await cards.nth(pairs[1][0]).click();
await sleep(400);
await cards.nth(pairs[2][0]).click({ force: true });
await sleep(80);
equal('an early tap does not skip a miss on a shared screen', await flipped(), 2);
await sleep(450);
await cards.nth(pairs[2][0]).click({ force: true });
await sleep(120);
equal('a later tap skips it without turning a card for the next player', await flipped(), 0);
await page.waitForSelector('.turn-flash');
await sleep(250);
const flash = await page.evaluate(() => {
  const el = document.querySelector('.turn-flash');
  const r = el.getBoundingClientRect();
  return { inside: r.left >= 0 && r.right <= innerWidth, clipped: el.scrollWidth > el.clientWidth, said: document.querySelector('[role=status]').textContent };
});
check('the turn banner fits a 360px screen with long names', flash.inside && !flash.clipped, flash);
check('and is announced', / your turn$/.test(flash.said), flash.said);
await sleep(1200);

// A 3-3 tie through deliberate misses
const take = async ([a, b]) => {
  await cards.nth(a).click();
  await cards.nth(b).click();
  await sleep(650);
};
const miss = async (x, y) => {
  await cards.nth(x[0]).click();
  await cards.nth(y[0]).click();
  await sleep(1350);
};
await take(pairs[0]);
await miss(pairs[1], pairs[2]);
await take(pairs[1]);
await take(pairs[2]);
await take(pairs[3]);
await miss(pairs[4], pairs[5]);
await take(pairs[4]);
await take(pairs[5]);
await page.waitForSelector('.victory-modal');
equal('three pairs each is a tie', await page.textContent('.victory-title'), "It's a tie!");
await click(/Play again/);
await page.waitForSelector('.first-player-modal');
equal('after a tie nobody is last, so the starter is drawn', await page.locator('.first-player-note').count(), 0);
await playPairs(pairsOf(await deal()));
await page.waitForSelector('.victory-modal');
await click(/Change settings/);
await click(/^16 cards/);
await click(/Start match/);
await page.waitForSelector('.score-card');
equal('the tally of wins survives a change of board size', (await page.$$eval('.player-wins', (r) => r.map((e) => e.textContent))).sort(), ['0 wins', '1 win']);

await finish(browser, errors);
