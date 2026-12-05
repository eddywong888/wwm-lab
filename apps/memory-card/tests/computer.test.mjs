// A full game against the computer at each level; a person cannot play on its turn.
import { URL, check, finish, launch, tools, watch } from './lib.mjs';

const browser = await launch();
const errors = [];
for (const level of ['Easy', 'Normal', 'Hard']) {
  const page = await browser.newPage({ viewport: { width: 420, height: 800 } });
  watch(page, errors);
  const { click, cards } = tools(page);
  await page.clock.install();
  await page.goto(URL);
  await click(/^Animals$/);
  await click(/^16 cards/);
  await click(/vs Computer/);
  await click(new RegExp(`Computer level: ${level}`));
  await click(/Start match/);
  await page.clock.runFor(2500);
  const labels = await page.$$eval('.memory-card-wrapper', (els) => els.map((e) => e.getAttribute('aria-label')));
  await page.clock.runFor(4000);
  const state = () =>
    page.evaluate(() => ({
      over: !!document.querySelector('.victory-modal'),
      active: document.querySelector('.score-card.active')?.textContent || '',
      flipped: document.querySelectorAll('.memory-card-wrapper.flipped').length,
      open: [...document.querySelectorAll('.memory-card-wrapper')].map((e, i) => (e.classList.contains('matched') ? -1 : i)).filter((i) => i >= 0),
    }));
  let blocked = null;
  let computerMoved = false;
  let steps = 0;
  while (steps++ < 600) {
    const st = await state();
    if (st.over) break;
    if (st.active.includes('Your turn') && st.flipped === 0) {
      // The person misses on purpose: two open cards with different names
      const a = st.open[0];
      const b = st.open.find((i) => labels[i] !== labels[a]) ?? st.open[1];
      await cards.nth(a).click();
      await cards.nth(b).click();
      await page.clock.runFor(1300);
    } else if (st.active.includes('Thinking') && st.flipped === 0 && blocked === null) {
      await cards.nth(st.open[0]).click({ force: true });
      blocked = (await state()).flipped === 0;
      await page.clock.runFor(300);
    } else {
      if (st.active.includes('Thinking') && st.flipped > 0) computerMoved = true;
      await page.clock.runFor(300);
    }
  }
  check(`${level}: the game finishes`, (await state()).over, steps);
  check(`${level}: the computer turns cards itself`, computerMoved);
  check(`${level}: a tap on the computer's turn does nothing`, blocked === true, blocked);
  check(`${level}: the computer wins against deliberate misses`, (await page.textContent('.victory-title').catch(() => null)) === 'Computer wins the match!');
  await page.close();
}
await finish(browser, errors);
