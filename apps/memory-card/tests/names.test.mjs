// Capitals, baby animals, names in Malay and Chinese, and saying names aloud, on desktop and phone widths.
import { URL, check, equal, finish, launch, sleep, tools, watch } from './lib.mjs';

const browser = await launch();
const errors = [];
const hasChinese = (text) => /[\u4e00-\u9fff]/.test(text ?? '');

async function run(width) {
  const page = await browser.newPage({ viewport: { width, height: 800 } });
  watch(page, errors);
  // A stand-in for the browser's speech: English and Chinese voices, no Malay one
  await page.addInitScript(() => {
    window.__said = [];
    const fake = {
      getVoices: () => [{ lang: 'en-GB' }, { lang: 'zh-CN' }],
      cancel() {},
      speak(u) {
        window.__said.push([u.text, u.lang]);
      },
      addEventListener() {},
      removeEventListener() {},
    };
    Object.defineProperty(window, 'speechSynthesis', { value: fake, configurable: true });
    window.SpeechSynthesisUtterance = function (t) {
      this.text = t;
    };
  });
  const { click, cards, untilPlay } = tools(page);
  const at = (name) => `${width}px: ${name}`;
  const said = () => page.evaluate(() => window.__said.splice(0));
  // For each card: its spoken label, the text of a name card, the caption under a picture, the language tag
  const deal = async () => {
    await page.waitForSelector('.peek-countdown', { timeout: 10000 });
    return page.$$eval('.memory-card-wrapper', (els) =>
      els.map((e) => ({
        label: e.getAttribute('aria-label').replace(/^Card: /, ''),
        nameCard: e.querySelector('.card-name-only')?.textContent ?? null,
        caption: e.querySelector('.card-label')?.textContent ?? null,
        lang: e.querySelector('[lang]')?.getAttribute('lang') ?? null,
      })),
    );
  };

  await page.goto(URL);
  // Flag to capital
  await click(/^Flags$/);
  await click(/^12 cards/);
  await click(/Flag to capital/);
  check(at('capitals are English only, so Malay is greyed out'), await page.getByRole('button', { name: 'Bahasa Melayu' }).isDisabled());
  await page.getByRole('switch', { name: /Say names aloud/ }).click();
  await click(/Start match/);
  let board = await deal();
  equal(at('six capital cards'), board.filter((c) => c.nameCard).length, 6);
  await untilPlay();
  await cards.nth(0).click();
  await sleep(150);
  await cards.nth(1).click();
  await sleep(200);
  equal(at('each turned card is said aloud in English'), await said(), [[board[0].label, 'en-GB'], [board[1].label, 'en-GB']]);
  await sleep(1400);
  await page.getByRole('button', { name: /Say names aloud/ }).click();
  await cards.nth(2).click();
  await sleep(150);
  equal(at('nothing is said once speech is switched off in the game'), await said(), []);
  await page.getByRole('button', { name: /Say names aloud/ }).click();
  await click(/New game/);

  // Animal to baby
  await click(/^Animals$/);
  await click(/^48 cards/);
  await click(/Animal to baby/);
  await click(/Start match/);
  board = await deal();
  const babies = board.filter((c) => c.nameCard).map((c) => c.nameCard);
  equal(at('24 baby names, all different'), [babies.length, new Set(babies).size], [24, 24]);
  await untilPlay();
  await click(/New game/);

  // A set without a third style falls back to picture to name; Chinese number words
  await click(/^123$/);
  equal(at('123 has no third style: picture to name is used'), await page.getByRole('button', { name: 'Picture to name' }).getAttribute('aria-pressed'), 'true');
  await page.getByRole('button', { name: '中文' }).click();
  await click(/^24 cards/);
  await click(/Start match/);
  board = await deal();
  check(at('number words are in Chinese'), board.every((c) => hasChinese(c.label)), board[0]);
  await untilPlay();
  await cards.nth(0).click();
  await sleep(150);
  equal(at('and said with a Chinese voice'), await said(), [[board[0].label, 'zh-CN']]);
  await click(/New game/);

  // Malay captions; with no Malay voice the game stays silent and says so beforehand
  await click(/^Food$/);
  await click(/Same picture/);
  await page.getByRole('button', { name: 'Bahasa Melayu' }).click();
  equal(at('a hint warns that there is no voice for Malay'), await page.locator('.setup-hint', { hasText: 'no voice' }).count(), 1);
  await click(/^12 cards/);
  await click(/Start match/);
  board = await deal();
  check(at('captions are tagged as Malay'), board.every((c) => c.lang === 'ms' && c.caption), board[0]);
  await untilPlay();
  await cards.nth(0).click();
  await sleep(150);
  equal(at('nothing is said without a fitting voice'), await said(), []);
  await click(/New game/);

  // Asian faces in Chinese: only the Chinese sitters change name
  await click(/^Asian faces$/);
  await page.getByRole('button', { name: '中文' }).click();
  await click(/^48 cards/);
  await click(/Start match/);
  board = await deal();
  const chinese = new Set(board.filter((c) => hasChinese(c.caption)).map((c) => c.caption));
  equal(at('four Asian faces have Chinese names'), [...chinese].sort(), ['乾隆帝', '孝贤皇后', '慈禧太后', '武则天'].sort());
  check(at('each caption is tagged with the language it is written in'), board.every((c) => hasChinese(c.caption) === (c.lang === 'zh')));
  await untilPlay();
  await click(/New game/);

  // Letters: English only, and the letter itself is said
  await click(/^ABC$/);
  check(at('ABC is English only'), await page.getByRole('button', { name: '中文' }).isDisabled());
  await click(/^12 cards/);
  await click(/Start match/);
  board = await deal();
  await untilPlay();
  await cards.nth(0).click();
  await sleep(150);
  equal(at('a letter card says the letter'), await said(), [[board[0].label[0], 'en-GB']]);

  await page.reload();
  equal(at('the speech switch is remembered'), await page.getByRole('switch', { name: /Say names aloud/ }).getAttribute('aria-checked'), 'true');
  equal(at('the page does not scroll sideways'), await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  await page.close();
}

await run(1280);
await run(340);
await finish(browser, errors);
