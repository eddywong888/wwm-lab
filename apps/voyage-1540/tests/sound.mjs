// Renders every tune and effect without speakers and checks the signal. Usage: VOYAGE_URL=... node tests/sound.mjs [wavDir]
// Proves the arithmetic is sound (nothing silent, clipped or endless). It cannot say whether the music is good.
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const { chromium } = createRequire(new URL('../../memory-card/tests/lib.mjs', import.meta.url))('playwright-core');
const dir = process.argv[2], b = await chromium.launch(); let failed = 0;
const check = (n, ok, got) => { console.log(`  ${ok ? 'ok   ' : 'FAIL '} ${n} ${JSON.stringify(got)}`); if (!ok) failed++; };
try {
  const page = await b.newPage(); page.setDefaultTimeout(60_000); await page.goto(process.env.VOYAGE_URL); await page.waitForFunction(() => window.__sound);
  const ids = await page.evaluate(() => Object.keys(window.__sound.TUNES));
  const tuned = await page.evaluate(async () => { const S = window.__sound, out = {}; for (const [v, hz, up] of [['zheng', 220, 2], ['oud', 196, 1], ['lute', 247, 1], ['xiao', 262, 2], ['viol', 131, 1]]) { // pitch by the lag at which the wave best matches itself
    const rate = 44100, ac = new OfflineAudioContext(1, rate, rate); S.sound(ac, ac.destination, v, 0.02, hz, 0.9, 1); const d = (await ac.startRendering()).getChannelData(0).slice(8000, 24000), want = rate / (hz * up); let best = -1, at = 0; const c = (lag) => { let e = 0; for (let i = 0; i < 12000; i++) e += d[i] * d[i + lag]; return e; };
    const many = 8, from = Math.floor(want * many * 0.97), to = Math.ceil(want * many * 1.03); for (let lag = from; lag <= to; lag++) { const e = c(lag); if (e > best) { best = e; at = lag; } } const [x, y, z] = [c(at - 1), c(at), c(at + 1)]; out[v] = +(1200 * Math.log2((want * many) / (at + (x - z) / (2 * (x - 2 * y + z))))).toFixed(1); } return out; });
  check('instruments are in tune, cents off', Object.values(tuned).every((x) => Math.abs(x) < 6), tuned);
  for (const id of [...ids, 'tap', 'coin', 'gun', 'crash', 'bell', 'wave']) {
    const r = await page.evaluate(async ([id, wav]) => {
      const S = window.__sound, t = S.TUNES[id], rate = 32000;
      const secs = t ? Math.min(40, [...t.order].reduce((n, p) => n + t.bass[p].split(',').length * 0 + t.parts[p].split('|').length * t.meter * 60 / t.bpm, 0)) : 3;
      const ac = new OfflineAudioContext(1, rate * secs, rate), out = ac.createDynamicsCompressor(), hall = S.room(ac), wet = ac.createGain(); out.threshold.value = -16; out.ratio.value = 4; out.connect(ac.destination); wet.gain.value = 0.22; hall.connect(wet).connect(out);
      const g = ac.createGain(); g.gain.value = 0.7; g.connect(out); g.connect(hall);
      if (t) { let at = 0.1; for (let k = 0; at < secs; k++) at = S.lay(ac, g, t, t.order[k % t.order.length], at, k); } else S.strike(ac, g, id, 0.05);
      const t0 = performance.now(), d = (await ac.startRendering()).getChannelData(0), ms = performance.now() - t0; let top = 0, sum = 0, quiet = 0, bad = 0; const step = rate / 4;
      for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (!Number.isFinite(a)) bad++; top = Math.max(top, a); sum += a * a; }
      const loud = []; for (let i = 0; i + step <= d.length; i += step) { let e = 0; for (let j = i; j < i + step; j++) e += d[j] * d[j]; loud.push(Math.sqrt(e / step)); } quiet = loud.filter((x) => x < 0.002).length / loud.length;
      let text = ''; if (wav) { const v = new DataView(new ArrayBuffer(44 + d.length * 2)), w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0))); w(0, 'RIFF'); v.setUint32(4, 36 + d.length * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, d.length * 2, true); d.forEach((x, i) => v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x)) * 32767, true)); const u = new Uint8Array(v.buffer); for (let i = 0; i < u.length; i += 32768) text += String.fromCharCode(...u.subarray(i, i + 32768)); text = btoa(text); }
      return { peak: +top.toFixed(3), rms: +Math.sqrt(sum / d.length).toFixed(4), quiet: +quiet.toFixed(2), bad, ms: Math.round(ms), secs: Math.round(secs), text };
    }, [id, !!dir]);
    if (dir && r.text) writeFileSync(`${dir}/${id}.wav`, Buffer.from(r.text, 'base64')); delete r.text;
    check(id, r.bad === 0 && r.peak > 0.02 && r.peak < 0.99 && (!ids.includes(id) || (r.rms > 0.045 && r.rms < 0.095 && r.quiet < 0.12)), r);
  }
} finally { await b.close(); }
process.exit(failed ? 1 : 0);
