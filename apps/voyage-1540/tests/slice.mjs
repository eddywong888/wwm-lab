// Plays the opening in a real browser: story, officer, trade, voyage, docking, saving, and the duel screen.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../memory-card/tests/lib.mjs', import.meta.url))('playwright-core');
const { STORIES } = await import('../src/story/index.ts');
const fightScene = STORIES[0].scenes.find((s) => s.nodes.some((n) => (n.effects ?? []).some((e) => e.k === 'battle'))).id;
// Third argument: 'open' plays the opening voyage, 'fight' the duel and battle, nothing plays both.
const part = process.argv[3] ?? 'all';
const out = process.argv[2] ?? '.', app = new URL('..', import.meta.url).pathname, port = 5291;
// Vite allows one dev server per project, so VOYAGE_URL can point the test at one that is already running.
const base = process.env.VOYAGE_URL ?? `http://localhost:${port}/apps/voyage-1540/`;
const srv = process.env.VOYAGE_URL ? null : spawn('npx', ['vite', '--port', String(port), '--strictPort'], { cwd: app, stdio: 'pipe', detached: true });
const errors = []; let failed = 0, stuck = null;
const check = (n, ok, got) => { console.log(ok ? `  ok    ${n}` : `  FAIL  ${n} ${JSON.stringify(got)}`); if (!ok) failed++; };
try {
  if (srv) await new Promise((ok, no) => { srv.stdout.on('data', (d) => String(d).includes('Local') && ok()); srv.on('exit', () => no(new Error('dev server stopped'))); setTimeout(() => no(new Error('dev server slow')), 20000); });
  const b = await chromium.launch(), page = await b.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(8000);
  stuck = page;
  page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const shot = (n, fullPage = false) => page.screenshot({ path: `${out}/${n}.png`, fullPage });
  const click = (re, i = 0) => page.getByRole('button', { name: re }).nth(i).click();
  const gold = async () => Number((await page.locator('.bar .num').innerText()).replace(/[^\d]/g, ''));
  const talk = async () => { // read on to the end of whatever scene is open
    let lines = 0;
    for (let i = 0; i < 400; i++) {
      if (!(await page.locator('.story').count())) { await page.waitForTimeout(60); if (!(await page.locator('.story').count())) return lines; }
      const pick = page.locator('.choices button'); lines++;
      if (await pick.count()) await pick.first().click(); else if (await page.locator('.hand button').count()) await page.locator('.hand button').first().click(); else await page.locator('.story button').last().click();
    }
    throw new Error('scene never ended');
  };
  const open = async (re) => { await click(re); await page.waitForTimeout(80); await talk(); const wait = page.getByRole('button', { name: /去客栈等到/ }); if (await wait.count()) { await wait.click(); await page.waitForTimeout(80); await talk(); } };
  await page.goto(base);
  await click(/新的航程/); await click(/^平浪/); await page.waitForSelector('.story'); await shot('s1-story');
  while (!(await page.locator('.choices').count())) await click(/^继续$/);
  await page.evaluate(() => document.querySelector('.choices button:last-child').click()); check('a choice ignores the tap that revealed it', (await page.locator('.choices').count()) === 1); check('the port behind a scene is out of reach', await page.evaluate(() => document.querySelector('.under').inert)); await shot('s2-choice');
  check('opening scene plays', (await talk()) > 5);
  if (part !== 'fight' && part !== 'life') {
  check('an objective is shown', (await page.locator('.todo li').count()) > 0); await shot('s3-port', true);
  await open(/集市/); const g0 = await gold(); await click(/^买$/); check('buying costs silver', (await gold()) < g0, [g0, await gold()]); await talk();
  await open(/船厂/); check('the shipyard sells guns', (await page.getByText(/^炮位 /).count()) === 1); await shot('s14-yard', true);
  await open(/酒馆/); await open(/庙宇/); await open(/船长室/); await open(/码头/);
  check('an officer joined through the story or tavern', (await page.getByRole('button', { name: /船长室/ }).click(), await page.locator('select').count()) > 0); await shot('s4-crew', true);
  await open(/码头/); await click(/^泉州/); await click(/备足/); await talk(); await click(/^起航$/);
  await page.waitForSelector('.sea3d, .chart'); await page.waitForTimeout(3500); await shot('s11-sea3d');
  check('3D sea is running', (await page.locator('.sea3d canvas').count()) === 1 && (await page.getByText('海雾正在散开').count()) === 0);
  if (await page.getByRole('button', { name: '看海图' }).count()) await click(/看海图/);
  await page.waitForSelector('.chart');
  await click(/^存档$/); await page.getByText('已存档').waitFor(); await page.waitForTimeout(700);
  check('a message stays up while sailing', (await page.getByText('已存档').count()) === 1);
  await talk(); await page.evaluate(() => { const c = document.querySelector('.chart'), m = c.getScreenCTM(), p = new DOMPoint((122.5 - 92) * 14, (37 - 25.9) * 14).matrixTransform(m); c.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: p.x, clientY: p.y })); });
  await page.waitForTimeout(150); check('a tap on open water sets a course', (await page.locator('.sea .panel h2').first().innerText()).includes('那片海'), await page.locator('.sea .panel h2').first().innerText());
  await page.locator('.chart .dot', { hasText: '泉州' }).first().dispatchEvent('click');
  for (let i = 0; i < 200 && !(await page.getByRole('button', { name: /进泉州港/ }).count()); i++) { await talk(); await page.waitForTimeout(100); }
  await click(/进泉州港/); await page.waitForTimeout(100); await talk();
  check('docked at 泉州', (await page.locator('.bar b').innerText()) === '泉州'); await open(/集市/); await shot('s5-quanzhou', true);
  await click(/^存档$/); await page.getByText('已存档').waitFor(); const g2 = await gold(); await page.reload(); await page.getByRole('button', { name: /^继续$/ }).waitFor(); await click(/新的航程/);
  check('a new game asks before replacing a save', await page.getByRole('button', { name: '开新局' }).waitFor({ timeout: 3000 }).then(() => true, () => false)); await shot('s13-ask'); await click(/^算了$/); await click(/^继续$/); await page.waitForSelector('.bar'); await page.waitForTimeout(100); await talk();
  check('save survives a reload', (await gold()) === g2, [g2, await gold()]);
  check('no sideways scroll on a phone', await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  if (part !== 'open' && part !== 'life') {
  // Jump to the plank duel through the development handle, then play it out by hand.
  await page.evaluate(() => window.__voyage.scene('hy_109_patani')); await page.waitForSelector('.story');
  for (let i = 0; i < 60 && !(await page.locator('.hand').count()); i++) { const c = page.locator('.choices button'); if (await c.count()) await c.first().click(); else await page.locator('.story button').last().click(); }
  await shot('s6-duel'); let rounds = 0; while (await page.locator('.hand button').count()) { await page.locator('.hand button').first().click(); rounds++; if (rounds > 20) break; }
  check('duel reaches a result', rounds > 0 && rounds <= 12, rounds); await shot('s7-duel-end'); await talk();
  check('story carries on after the duel', (await page.locator('.story').count()) === 0);
  await page.evaluate((id) => window.__voyage.scene(id), fightScene);
  for (let i = 0; i < 60 && !(await page.locator('.battle').count()); i++) { const c = page.locator('.choices button'); if (await c.count()) await c.first().click(); else await page.locator('.story button').last().click(); }
  await page.waitForTimeout(700); await shot('s8-battle');
  const end = Date.now() + 25000; let orders = 0, shown = false;
  while (Date.now() < end && !(await page.getByRole('button', { name: '清点战损' }).count())) {
    if (await page.locator('.hand button').count()) { await page.locator('.hand button').first().click(); continue; }
    if (await page.locator('.duel button').count()) { await page.locator('.duel button').last().click(); continue; }
    if (await page.getByRole('button', { name: '不理他' }).count()) { await click(/不理他/); continue; }
    const board = page.getByRole('button', { name: '接舷', exact: true });
    if (!(await board.count())) { await page.waitForTimeout(60); continue; }
    await board.click(); const cmd = page.getByRole('button', { name: '下令' });
    if (await cmd.isEnabled()) { if (!shown) { await shot('s9-odds'); shown = true; } await cmd.click(); }
    else { await page.getByRole('button', { name: '航行', exact: true }).click(); const cells = page.locator('.hex.can'), k = await cells.count(); if (k) await cells.nth(k - 1).dispatchEvent('click'); if (await cmd.isEnabled()) await cmd.click(); else await click(/原地修整/); }
    orders++;
  }
  check('battle can be fought to an end', (await page.getByRole('button', { name: '清点战损' }).count()) === 1, orders); await shot('s10-battle-end');
  await click(/清点战损/); await page.locator('.battle').getByRole('button', { name: '继续' }).click(); await talk();
  check('story carries on after the battle', (await page.locator('.story, .battle').count()) === 0);
  }
  if (part === 'all' || part === 'life') {
  // Port life and strangers at sea. The clock and place are set through the development handle, everything else by hand.
  const put = (port, hour, gold = 9000) => page.evaluate(([port, hour, gold]) => { const s = window.__voyage.state(); s.at = { kind: 'port', port }; s.hour = Math.ceil(s.hour / 24) * 24 + 24 + hour; s.gold = gold; s.chapter = 1; window.__voyage.redraw(); }, [port, hour, gold]);
  const tab = async (re) => { await page.waitForTimeout(80); await talk(); await click(re); await page.waitForTimeout(120); await talk(); }, text = () => page.locator('.panel').innerText();
  await put('quanzhou', 10); await tab(/^行会/); await shot('l1-guild', true); await page.locator('.panel .goods').first().getByRole('button', { name: '接' }).first().click(); check('a guild job is taken', (await text()).includes('手上的差事 1/3'), (await text()).slice(0, 200));
  await tab(/^集市/); await page.getByRole('button', { name: /跟牙人磨价/ }).click(); check('bargaining gives an answer', /让你百分之四|多吃百分之三/.test(await text())); await shot('l2-market', true);
  await tab(/船长室/); check('the cabin shows the job, prices and log', /差事[\s\S]*物价簿[\s\S]*航海日志[\s\S]*风浪/.test(await text())); await shot('l3-cabin', true);
  await tab(/^官署/); check('the court shows rank and papers', /身份：[\s\S]*文引/.test(await text())); await shot('l4-court', true);
  await tab(/^船厂/); await page.locator('.panel li', { hasText: '虎头' }).getByRole('button').click(); check('a figurehead goes on', (await text()).includes('船首：虎头'));
  const covered = []; for (const id of await page.evaluate(() => Object.keys(window.__voyage.state().ports))) { await put(id, 10); await page.waitForTimeout(60); await talk(); covered.push(...await page.evaluate(() => { scrollTo(0, 0); return [...document.querySelectorAll('.a2-place')].flatMap((b) => { const r = b.querySelector('.a2-tag').getBoundingClientRect(), hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('.a2-place'); return hit === b ? [] : [`${document.querySelector('.a2-port').ariaLabel} ${b.dataset.place}→${hit?.dataset.place}`]; }); })); }
  check('a tap on any name opens that place, at every port', covered.length === 0, covered.slice(0, 8));
  await put('quanzhou', 13); await tab(/^酒馆/); const g0 = await gold(); await click(/^押20两/); check('dice cost the stake', (await gold()) === g0 - 20); for (let i = 0; i < 8 && (await page.getByRole('button', { name: '停手' }).count()); i++) await click(/停手/); check('a round of dice ends', /赢了|输了|打平/.test(await text())); await shot('l5-dice', true);
  await put('shuangyu', 23); await tab(/^夜铺/); await shot('l6-night', true); await page.locator('.panel li', { hasText: '借来的文引' }).getByRole('button').click(); check('the night shop sells a pass', (await text()).includes('已有'));
  await put('shuangyu', 18); await tab(/^卦摊/); await click(/问一卦/); check('the fortune teller answers', /“.+”/.test(await text()), await text()); await shot('l7-fortune', true);
  await put('yuegang', 10); await page.evaluate(() => { window.__voyage.state().fleet[0].cargo = [{ good: 'silk', qty: 10, paid: 100 }]; window.__voyage.redraw(); }); await tab(/^码头/); await tab(/^泉州/); check('the search risk is shown before leaving', /12%会被关上搜到|不许出口/.test(await text()) || (await page.evaluate(() => !!window.__voyage.state().flags['false-pass'])));
  await tab(/备足/); await click(/^起航$/); await page.waitForSelector('.sea3d, .chart', { timeout: 30000 }); await page.evaluate(() => { for (const t of ['停船', '看海图']) [...document.querySelectorAll('.sea button')].find((b) => b.textContent === t)?.click(); }); await page.waitForSelector('.chart', { timeout: 30000 }); await talk();
  for (const [name, m] of [['pirate', { k: 'pirate', name: '黑帆一伙', ships: ['sampan'], k2: 0.4, toll: 100 }], ['merchant', { k: 'merchant', name: '挂着旧帆的商船', port: 'naha' }], ['patrol', { k: 'patrol', name: '巡海哨船', bribe: 90 }], ['adrift', { k: 'adrift', name: '一块船板，上头趴着人', hands: 2 }]]) {
    await page.evaluate((m) => window.__voyage.hail(m), m); await page.waitForSelector('.story .choices button'); await page.waitForTimeout(450); await shot(`l8-${name}`); const n = await page.locator('.story .choices button').count(); await page.locator('.story .choices button').nth(name === 'pirate' ? 3 : 0).click(); await page.waitForTimeout(100);
    check(`${name}: ${n} answers, and one settles it`, n >= 2 && (await page.locator('.story').count()) === 0 && (await page.locator('.notice').count()) === 1);
  }
  await page.evaluate(() => window.__voyage.hail({ k: 'pirate', name: '夜潮一伙', ships: ['sampan'], k2: 0.3, toll: 100 })); await page.waitForTimeout(450); await click(/迎上去打/); await page.waitForSelector('.battle'); check('a pirate fight opens the battle board', true); await shot('l9-clash');
  }
  check('no page errors', errors.length === 0, errors.slice(0, 3)); await b.close();
} catch (e) { await stuck?.screenshot({ path: `${out}/stuck-${part}.png` }).catch(() => {}); console.log(`  FAIL  ${e.message.split('\n').slice(0, 4).join(' | ')}`, errors.slice(0, 2)); failed++; } finally { try { if (srv) process.kill(-srv.pid); } catch { /* already gone */ } }
process.exit(failed ? 1 : 0);
