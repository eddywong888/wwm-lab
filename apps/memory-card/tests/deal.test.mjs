// Dealing: pictures load before the peek, the peek length, restarting mid-turn, photo rotation.
import { URL, check, equal, finish, launch, png, sleep, tools, watch } from './lib.mjs';

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
watch(page, errors);
const { click, cards, deal, peekLabels, untilPlay } = tools(page);

// Slow flag pictures: the board says "Dealing" and the peek waits for them
let delay = 1500;
await page.route('**/flagcdn.com/**', async (route) => {
  await sleep(delay);
  route.continue().catch(() => undefined);
});
await page.goto(URL);
await click(/^Flags$/);
await click(/^12 cards/);
await click(/Start match/);
await sleep(600);
const loading = await page.evaluate(() => ({
  banner: document.querySelector('.peek-banner')?.textContent,
  flipped: document.querySelectorAll('.memory-card-wrapper.flipped').length,
}));
equal('slow pictures: the board says it is dealing, cards face down', loading, { banner: 'Dealing…', flipped: 0 });
await page.waitForSelector('.peek-countdown', { timeout: 8000 });
const peek = await page.evaluate(() => ({
  flipped: document.querySelectorAll('.memory-card-wrapper.flipped').length,
  loaded: [...document.querySelectorAll('.card-image')].filter((i) => i.complete && i.naturalWidth > 0).length,
  total: document.querySelectorAll('.card-image').length,
}));
check('the peek shows all 12 cards with every picture loaded', peek.flipped === 12 && peek.loaded === peek.total && peek.total === 12, peek);
delay = 0;

// Bigger boards get a longer look
const seconds = {};
for (const n of [12, 16, 24, 32, 40, 48]) {
  await click(/New game/);
  await click(/^Animals$/);
  await click(new RegExp(`^${n} cards`));
  await click(/Start match/);
  await page.waitForSelector('.peek-countdown');
  seconds[n] = await page.textContent('.peek-countdown');
}
equal('peek seconds by board size', seconds, { 12: '3', 16: '3', 24: '4', 32: '5', 40: '6', 48: '7' });

// Restart while a miss is still showing, two players: the old turn must not land on the new board
await click(/New game/);
await click(/2 players/);
await click(/^12 cards/);
await click(/Start match/);
const labels = await deal();
const other = labels.findIndex((l) => l !== labels[0]);
await cards.nth(0).click();
await cards.nth(other).click();
await sleep(300);
await page.getByRole('button', { name: /^Restart$/ }).click();
await sleep(200);
const drawn = await page.textContent('.first-player-text strong');
await sleep(2300); // past the miss timer and the who-goes-first draw
equal('after a restart the drawn player still has the turn', await page.textContent('.score-card.active .player-name'), drawn);
equal('and the new peek is showing', await page.locator('.peek-countdown').count(), 1);
await untilPlay();
await cards.nth(0).click();
equal('and the new board can be played', await page.locator('.memory-card-wrapper.flipped').count(), 1);

// Your photos: a library bigger than the board rotates its pictures
await click(/New game/);
await click(/Solo/);
await click(/Your photos/);
await click(/^12 cards/);
await page.setInputFiles(
  'input[type=file]',
  Array.from({ length: 10 }, (_, i) => ({ name: `pic${i}.png`, mimeType: 'image/png', buffer: png(i * 25, 255 - i * 25, (i * 70) % 256) })),
);
await sleep(1500);
const seen = new Set();
const perGame = [];
for (let i = 0; i < 4; i++) {
  if (i === 0) await click(/Start match/);
  else await page.getByRole('button', { name: /^Restart$/ }).click();
  const names = [...new Set(await peekLabels())];
  names.forEach((n) => seen.add(n));
  perGame.push(names.length);
  await untilPlay();
}
equal('each game uses 6 of the 10 photos', perGame, [6, 6, 6, 6]);
check('across four games more than 6 different photos appear', seen.size > 6, seen.size);

await finish(browser, errors);
