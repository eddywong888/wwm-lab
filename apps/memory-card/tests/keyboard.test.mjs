// Keyboard play: Tab reaches the board once, the arrow keys move between cards, Enter turns one.
import { URL, check, equal, finish, launch, pairsOf, sleep, tools, watch } from './lib.mjs';

const browser = await launch();
const errors = [];

async function run(width, height, columns) {
  const page = await browser.newPage({ viewport: { width, height } });
  watch(page, errors);
  const { click, deal } = tools(page);
  const at = (name) => `${width}px: ${name}`;
  const focused = () =>
    page.evaluate(() => [...document.querySelectorAll('.memory-card-wrapper')].indexOf(document.activeElement));
  const press = async (key, times = 1) => {
    for (let i = 0; i < times; i++) await page.keyboard.press(key);
  };

  await page.goto(URL);
  await click(/^Animals$/);
  await click(/^24 cards/);
  await click(/Start match/);
  const labels = await deal();
  equal(at('only one card is a Tab stop'), await page.locator('.memory-card-wrapper[tabindex="0"]').count(), 1);
  await page.locator('.memory-card-wrapper').first().focus();
  equal(at('focus starts on the first card'), await focused(), 0);
  await press('ArrowRight');
  equal(at('right moves one card'), await focused(), 1);
  await press('ArrowLeft', 3);
  equal(at('left stops at the start of the row'), await focused(), 0);
  await press('ArrowDown');
  equal(at('down moves one row'), await focused(), columns);
  await press('End');
  equal(at('End goes to the end of the row'), await focused(), 2 * columns - 1);
  await press('ArrowRight');
  equal(at('right stops at the end of the row'), await focused(), 2 * columns - 1);
  await press('Home');
  await press('ArrowUp', 2);
  equal(at('up stops at the top'), await focused(), 0);
  await press('ArrowDown', 30);
  equal(at('down stops at the bottom'), await focused(), 24 - columns);
  equal(at('the arrow keys do not scroll the page'), await page.evaluate(() => window.scrollY), 0);
  equal(at('the moved-to card becomes the Tab stop'), await page.evaluate(() => [...document.querySelectorAll('.memory-card-wrapper')].findIndex((c) => c.tabIndex === 0)), 24 - columns);

  // Play a pair with the keyboard alone: walk from card to card and press Enter / Space
  const walk = async (from, to) => {
    const [fr, fc, tr, tc] = [Math.floor(from / columns), from % columns, Math.floor(to / columns), to % columns];
    await press(tr > fr ? 'ArrowDown' : 'ArrowUp', Math.abs(tr - fr));
    await press(tc > fc ? 'ArrowRight' : 'ArrowLeft', Math.abs(tc - fc));
  };
  const [a, b] = pairsOf(labels)[0];
  await walk(24 - columns, a);
  await press('Enter');
  equal(at('Enter turns the card'), await page.locator('.memory-card-wrapper.flipped').count(), 1);
  equal(at('focus stays on the turned card'), await focused(), a);
  await walk(a, b);
  await press('Space');
  await sleep(700);
  equal(at('Space turns the second card and the pair is found'), await page.locator('.memory-card-wrapper.matched').count(), 2);
  equal(at('focus is still on the board after the match'), await focused(), b);
  await press('ArrowRight');
  check(at('and the arrow keys keep working'), (await focused()) === (b % columns === columns - 1 ? b : b + 1));
  await page.close();
}

await run(1280, 800, 6); // wide screens: 24 cards in 6 columns
await run(390, 800, 4); // upright phone: the same board in 4 columns
await finish(browser, errors);
