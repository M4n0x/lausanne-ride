// GPU ms per frame against drawing-buffer size, five views, interleaved. Also cascades on/off at each size.
import { launch, open, go, VIEWS, PAGE, withLock } from './lib.mjs';
import fs from 'node:fs';
const url = process.argv[2] || 'http://127.0.0.1:4300/?skipIntro&nohud';
const b = await launch(); const p = await open(b, url, { w: 1728, h: 1117, dpr: 2 });
await p.waitForTimeout(8000); await p.evaluate(PAGE);
const out = {};
for (const [n, v] of Object.entries(VIEWS)) {
  await go(p, v); await p.waitForTimeout(2500);
  out[n] = await withLock(() => p.evaluate(async () => {
    const B = window.__B, r = window.__game.ctx.renderer; await B.freeze();
    const S = [[2, 1728, 1117], [1.5, 1728, 1117], [1, 1728, 1117], [0.5, 1728, 1117], [0.05, 1728, 1117], [1, 1920, 1080]];
    const acc = S.map(() => ({ g: [], c: [], w: [], g0: [] }));
    for (let k = 0; k < 6; k++) for (let i = 0; i < S.length; i++) {
      r.setPixelRatio(S[i][0]); r.setSize(S[i][1], S[i][2], false); B.frame(); B.frame();
      B.shadowMode = 'ride'; const a = await B.sample(6); B.shadowMode = 'none'; const z = await B.sample(4); B.shadowMode = 'ride';
      if (k) { acc[i].g.push(a.gpu); acc[i].c.push(a.cpu); acc[i].w.push(a.wall); acc[i].g0.push(z.gpu); }
    }
    r.setPixelRatio(2); r.setSize(1728, 1117); B.thaw();
    return S.map((s, i) => ({ pr: s[0], w: s[1], h: s[2], mpx: +(s[0] * s[0] * s[1] * s[2] / 1e6).toFixed(2), gpu: +B.med(acc[i].g).toFixed(2), noShadow: +B.med(acc[i].g0).toFixed(2), cpu: +B.med(acc[i].c).toFixed(2), wall: +B.med(acc[i].w).toFixed(2) }));
  }));
}
fs.writeFileSync(process.argv[3] || 'sizes.json', JSON.stringify(out, null, 1));
for (const n in out) { console.log(n); console.table(out[n]); }
if (p.errs.length) console.log(p.errs);
await b.close();
