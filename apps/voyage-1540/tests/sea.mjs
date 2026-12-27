// Replays, in a real browser, every fault the 3D code review found. Usage: VOYAGE_URL=... node tests/sea.mjs [view|ui]
// Needs a development build, which exposes window.__sea and window.__voyage.
import { createRequire } from 'node:module';
import { PORTS } from '../src/data/ports.ts';
import { newGame } from '../src/sim/newGame.ts';
import { findRoute, followHour, gateOf } from '../src/sim/route.ts';
import { isLand } from '../src/world3d/coast.ts';
const { chromium } = createRequire(new URL('../../memory-card/tests/lib.mjs', import.meta.url))('playwright-core');
const part = process.argv[2] ?? 'all'; let failed = 0; const errors = [], warnings = [];
const check = (n, ok, got = '') => { console.log(`  ${ok ? 'ok   ' : 'FAIL '} ${n} ${got === '' ? '' : JSON.stringify(got)}`); if (!ok) failed++; };
const b = await chromium.launch();
try {
  const page = await b.newPage({ viewport: { width: 390, height: 844 } }); page.setDefaultTimeout(40_000);
  page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => (m.type() === 'error' ? errors : m.type() === 'warning' ? warnings : []).push(m.text()));
  const click = (re) => page.getByRole('button', { name: re }).first().click();
  const talk = async () => { for (let i = 0; i < 400 && (await page.locator('.story').count()); i++) { const c = page.locator('.choices button'); if (await c.count()) await c.first().click(); else await page.locator('.story button').last().click(); await page.waitForTimeout(12); } };
  await page.goto(process.env.VOYAGE_URL); await click(/新的航程/); await page.locator('.heroes li button', { hasText: '林海月' }).click(); await click(/^平浪/); await page.waitForSelector('.story'); await talk();
  await click(/码头/); await click(/^泉州/); await click(/备足/); await talk(); await click(/^起航$/);
  await page.waitForFunction(() => window.__sea); await click(/^停船$/); await page.waitForTimeout(500);

  if (part !== 'ui') {
    await page.evaluate(() => window.__sea.stop());
    const ports = PORTS.map(({ id, name, lon, lat }) => ({ id, name, lon, lat, gate: gateOf(id) }));
    const sky = await page.evaluate(() => { // the game clock at its fastest: 3 hours every 120 ms, for 4 seconds
      const v = window.__sea; let hour = 0, last = v.skyHour, most = 0, total = 0;
      for (let f = 0; f < 240; f++) { if (f % 7 === 0) v.setState({ hour: (hour += 3) }); v.update(1 / 60, 0); const d = Math.abs(((v.skyHour - last + 36) % 24) - 12); last = v.skyHour; most = Math.max(most, d); total += d; }
      for (let f = 0; f < 60 * 5; f++) v.update(1 / 60, 0);
      return { total, most, off: Math.abs(((v.skyHour - (hour % 24) + 36) % 24) - 12) };
    });
    check('4 s of fast sailing moves the sky 4 hours, not 100, in small steps', sky.total < 5 && sky.most < 0.1, sky); check('the sky settles on the true hour after stopping', sky.off < 0.01, sky.off);
    const taps = await page.evaluate((ports) => { const v = window.__sea, bad = [], small = [], far = [];
      for (const p of ports) {
        v.setState({ pos: p.gate, windForce: 3, hour: 10 }); v.settle();
        const w = v.canvas.clientWidth, h = v.canvas.clientHeight, t = v.towns.get(p.id), g = t.group.position;
        const foot = v.toScreen(g.x, g.y + 14, g.z, w, h), roofs = v.toScreen(g.x, g.y + 3, g.z, w, h);
        for (const [what, x, y] of [['tag', foot.x, foot.y - v.tagPx / 2], ['town', roofs.x, roofs.y]]) { const hit = v.pick(x, y); if (hit?.id !== p.id) bad.push(`${p.name} ${what} -> ${hit?.name ?? hit?.kind}`); }
        if (v.tagPx / 2 < 14) small.push(p.name);
        const off = Math.hypot(g.x - v.frame.x(p.lon), g.z - v.frame.z(p.lat)); if (off > 30) far.push(`${p.name} ${off.toFixed(0)}`);
      } return { bad, small, far, px: v.tagPx / 2 }; }, ports);
    check('every port answers a tap on its tag and its town', taps.bad.length === 0, taps.bad); check('port names are at least 14 px tall on a phone', taps.small.length === 0, taps.px); check('no town is drawn far from its port', taps.far.length === 0, taps.far);
    const ghosts = await page.evaluate((ports) => { const v = window.__sea, bad = []; v.setCamera({ pitch: 8 });
      for (const p of ports.slice(0, 8)) { v.setState({ pos: p.gate }); v.settle(); for (let x = 5; x < v.canvas.clientWidth; x += 25) for (let y = 5; y < v.canvas.clientHeight; y += 25) { const hit = v.pick(x, y); if (hit?.kind === 'port' && !v.towns.has(hit.id)) bad.push(hit.name); } }
      v.setCamera({ pitch: 36 }); return bad; }, ports);
    check('no tap picks a port that is not drawn', ghosts.length === 0, ghosts);
    const lift = await page.evaluate((ports) => { const v = window.__sea; let worst = 0, where = ''; // a hull must not rise clear of the water it is drawn on
      for (const p of ports) { v.setState({ pos: p.gate, windForce: 5 }); v.settle();
        for (let f = 0; f < 240; f++) { v.update(1 / 30, 0); if (f < 60) continue; const gap = v.fleet[0].mesh.position.y - v.water.heightAt(0, 0, v.land.calmAt(0, 0)); if (gap > worst) { worst = gap; where = p.name; } } }
      return { worst, where, scale: v.fleet[0].scale }; }, ports);
    check('hulls stay in the water at every port in a force 5 wind', lift.worst < 0.75, lift);
    for (const [from, to] of [['johor', 'patani'], ['yuegang', 'guangzhou'], ['banten', 'gresik']]) {
      const st = newGame('haiyue', 2), hours = []; st.at = { kind: 'sea', pos: gateOf(from), heading: 0, anchored: false }; const route = findRoute(gateOf(from), gateOf(to));
      while (route.length && hours.length < 2000) { st.fleet[0].water = st.fleet[0].food = 200; st.fleet[0].crew = 20; followHour(st, route); hours.push({ ...st.at.pos }); }
      const drawn = await page.evaluate(({ start, hours }) => { const v = window.__sea, out = []; v.setState({ pos: start }); v.settle();
        for (let i = 0; i < hours.length; i += 3) { const leg = hours.slice(i, i + 3); v.setState({ pos: leg.at(-1) }, leg); for (let f = 0; f < 7; f++) { v.update(1 / 60, 0); out.push([v.shown.lon, v.shown.lat]); } } return out; }, { start: gateOf(from), hours });
      const ashore = drawn.filter(([lon, lat]) => isLand(lon, lat)).length, simAshore = hours.filter((p) => isLand(p.lon, p.lat)).length;
      check(`the drawn ship stays at sea, ${from} to ${to}`, ashore === 0 && hours.length > 5, { drawn: drawn.length, ashore, simAshore });
    }
    const sails = await page.evaluate(() => { const v = window.__sea; v.setState({ pos: { lon: 118, lat: 20 }, heading: 220, windFrom: 44, windForce: 4 }); v.settle(); let last = v.fleet[0].material.uniforms.uTrim.value.y, most = 0;
      for (let f = 0; f < 600; f++) { v.setState({ windFrom: f % 120 < 60 ? 36 : 44 }); v.update(1 / 60, 0); const y = v.fleet[0].material.uniforms.uTrim.value.y; most = Math.max(most, Math.abs(y - last)); last = y; }
      for (let f = 0; f < 300; f++) { v.setState({ windFrom: f < 150 ? 80 : 0 }); v.update(1 / 60, 0); const y = v.fleet[0].material.uniforms.uTrim.value.y; most = Math.max(most, Math.abs(y - last)); last = y; }
      return (most * 180) / Math.PI; });
    check('sails swing over smoothly, under 10 degrees a frame', sails < 10, sails);
    const field = await page.evaluate(() => { const v = window.__sea, cost = []; v.setState({ pos: { lon: 104, lat: 1.2 } }); v.settle(); const real = v.land.updateField.bind(v.land); let swaps = 0, was = v.land.sdfLon;
      v.land.updateField = (f, n) => { const t = performance.now(), r = real(f, n); cost.push(performance.now() - t); if (v.land.sdfLon !== was) { swaps++; was = v.land.sdfLon; } return r; };
      for (let f = 0; f < 600; f++) { if (f % 7 === 0) v.setState({ pos: { lon: 104 + f * 0.012, lat: 1.2 + f * 0.008 } }); v.update(1 / 60, 0); } v.land.updateField = real; cost.sort((a, b) => a - b);
      return { worst: +cost.at(-1).toFixed(1), p99: +cost[Math.floor(cost.length * 0.99)].toFixed(1), swaps }; });
    check('rebuilding the coast field never takes a long frame', field.p99 < 12 && field.swaps >= 3, field);
    const isles = await page.evaluate(() => { const v = window.__sea, L = v.land, missing = []; let near = 0; // small islands missed by the coarse grid must appear on arrival
      for (const [lon, lat] of [[96, 10], [93, 12], [120, 12], [127, 3], [131, 30], [124, -8]]) {
        L.clearChunks(); v.setState({ pos: { lon: lon - 5, lat } }); v.settle(); v.setState({ pos: { lon: lon + 0.75, lat: lat + 0.75 } }); v.settle();
        const seen = new Map([...L.chunks].map(([k, c]) => [k, !!c.mesh])); L.clearChunks(); v.settle();
        for (const [k, c] of L.chunks) { if (c.lod !== 0 || !c.mesh) continue; near++; if (!seen.get(k)) missing.push(`${lon},${lat} ${k}`); }
      } return { missing, near }; });
    check('islands missed from afar appear on arrival', isles.missing.length === 0 && isles.near > 10, isles);
    const skirts = await page.evaluate(() => { const v = window.__sea; let inward = 0, n = 0; v.setState({ pos: { lon: 102, lat: 2.2 } }); v.settle();
      for (const c of v.land.chunks.values()) { if (!c.mesh) continue; const g = c.mesh.geometry, p = g.attributes.position.array, ix = g.index.array; g.computeBoundingBox(); const bb = g.boundingBox, G = Math.max(6, v.land.grid >> c.lod), top = (G + 1) ** 2, step = (bb.max.x - bb.min.x) / G;
        for (let i = 0; i < ix.length; i += 3) { const t = [ix[i], ix[i + 1], ix[i + 2]]; if (Math.max(...t) < top) continue; const [a, b2, d] = t.map((k) => [p[k * 3], p[k * 3 + 1], p[k * 3 + 2]]), e = b2.map((q, k) => q - a[k]), f = d.map((q, k) => q - a[k]);
          const nx = e[1] * f[2] - e[2] * f[1], nz = e[0] * f[1] - e[1] * f[0], side = Math.floor((Math.max(...t) - top) / (G + 1)); n++; if ([nz <= 0, nz >= 0, nx >= 0, nx <= 0][side]) inward++; } void step; }
      return { inward, n }; });
    check('every chunk skirt faces outwards', skirts.inward === 0 && skirts.n > 100, skirts);
  }

  if (part !== 'view') {
    const goal = () => page.locator('.sea .panel h2').first().innerText(), before = await goal();
    const tagAt = await page.evaluate(() => { const v = window.__sea, t = [...v.towns.values()].find((x) => x.name !== '泉州') ?? [...v.towns.values()][0], g = t.group.position, r = v.canvas.getBoundingClientRect(), s = v.toScreen(g.x, g.y + 14, g.z, r.width, r.height); return { x: r.left + s.x, y: r.top + s.y - 14, name: t.name }; });
    const fire = (type, id, x, y) => page.evaluate(({ type, id, x, y }) => window.__sea.canvas.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: id, clientX: x, clientY: y })), { type, id, x, y });
    await page.evaluate(() => { window.__sea.canvas.setPointerCapture = () => {}; });
    await fire('pointerdown', 1, 60, 300); await fire('pointerdown', 2, tagAt.x, tagAt.y); await fire('pointermove', 1, 60, 340); await fire('pointerup', 2, tagAt.x, tagAt.y); await fire('pointerup', 1, 60, 340); await page.waitForTimeout(100);
    check('a two-finger zoom does not change course', (await goal()) === before, [before, await goal()]);
    await fire('pointerdown', 3, tagAt.x, tagAt.y); await fire('pointerup', 3, tagAt.x, tagAt.y); await page.waitForFunction(() => !document.querySelector('.sea .panel h2').textContent.includes('正在')); check('a single tap on a tag still sets course', (await goal()).includes(tagAt.name), [tagAt.name, await goal()]);
    await page.evaluate(() => window.__voyage.scene('hy_109_patani')); await page.waitForSelector('.story'); await page.waitForTimeout(150);
    check('nothing is drawn behind a scene', (await page.evaluate(() => window.__sea.running)) === false); await talk(); await page.waitForTimeout(150);
    if (await page.locator('.sea').count()) check('drawing resumes after the scene', (await page.evaluate(() => window.__sea.running)) === true);
    for (let i = 0; i < 20; i++) { await click(/看海图/); await page.waitForSelector('.chart'); await click(/^看海$/); await page.waitForSelector('.sea3d canvas'); await page.waitForTimeout(60); }
    await page.waitForTimeout(400); check('20 switches between chart and sea leak no graphics contexts', !warnings.some((w) => /too many active webgl/i.test(w)) && (await page.locator('.sea3d canvas').count()) === 1, warnings.slice(0, 2));
    await page.evaluate(() => window.__sea.canvas.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext()); await page.waitForSelector('.chart', { timeout: 5000 }).catch(() => {});
    check('a lost graphics context falls back to the chart', (await page.locator('.chart').count()) === 1);
  }
  check('no page errors', errors.length === 0, errors.slice(0, 3));
} catch (e) { console.log(`  FAIL  ${e.message.split('\n')[0]}`, errors.slice(0, 2)); failed++; } finally { await b.close(); }
process.exit(failed ? 1 : 0);
