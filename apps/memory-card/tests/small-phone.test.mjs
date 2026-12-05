// A 320px phone: the biggest Places board in picture-to-name with a move limit.
import { URL, check, equal, finish, launch, pairsOf, sleep, tools, watch } from './lib.mjs';

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 320, height: 700 } });
const errors = [];
watch(page, errors);
const { click, cards, peekLabels, untilPlay } = tools(page);

await page.goto(URL);
equal('the setup page does not scroll sideways at 320px', await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
await click(/^Places$/);
await click(/Picture to name/);
await click(/Move limit/);
await click(/^48 cards/);
await click(/Start match/);
const labels = await peekLabels();
equal('no broken pictures', await page.$$eval('.card-image', (els) => els.filter((i) => !i.naturalWidth).length), 0);
const nameCard = await page.evaluate(() => {
  const n = document.querySelector('.card-name-only');
  return { bg: getComputedStyle(n.parentElement).backgroundColor, color: getComputedStyle(n).color };
});
equal('postcard name cards are light type on ink', nameCard, { bg: 'rgb(10, 10, 10)', color: 'rgb(250, 250, 248)' });
await untilPlay();
const pairs = pairsOf(labels);
const stat = () => page.textContent('.game-stats-row');
check('the limit starts at 48 moves with 24 misses to spare', /0 of 48 moves, 24 misses to spare$/.test(await stat()), await stat());
await cards.nth(pairs[0][0]).click();
await cards.nth(pairs[0][1]).click();
await sleep(100);
check('a pair about to land does not cost a spare miss', /1 of 48 moves, 24 misses to spare$/.test(await stat()), await stat());
await sleep(700);
check('nor once it has landed', /1 of 48 moves, 24 misses to spare$/.test(await stat()), await stat());
const row = await page.evaluate(() => ({
  right: Math.round(document.querySelector('.game-stats-row').getBoundingClientRect().right),
  page: document.documentElement.scrollWidth,
}));
check('the stats row fits the screen', row.right <= 320 && row.page <= 320, row);

await finish(browser, errors);
