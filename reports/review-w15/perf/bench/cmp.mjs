// Interleaved A/B of builds: node cmp.mjs <dpr> <views> <query> <base> <b1> [b2…]  (all pages in one browser, taking turns)
import { launch, open, go, VIEWS, PAGE, withLock } from './lib.mjs';
import fs from 'node:fs';
const [,, dprS, views, query, ...builds] = process.argv; const dpr = Number(dprS);
const EXTRA = { oldtown: { teleport: [-50, -842, 0.3] }, stfrancois: { teleport: [-50, -608, 0.4] } };
const b = await launch(); const size = dpr === 1 ? { w: 1920, h: 1080, dpr } : { w: 1728, h: 1117, dpr };
const pages = await Promise.all(builds.map((n) => open(b, (n.startsWith('http') ? n : `http://127.0.0.1:4311/${n}/`) + '?skipIntro&nohud' + (query === '-' ? '' : query), size)));
await pages[0].waitForTimeout(9000); for (const p of pages) await p.evaluate(PAGE);
const out = {};
for (const n of views.split(',')) {
  for (const p of pages) { await go(p, VIEWS[n] || EXTRA[n]); } await pages[0].waitForTimeout(3000);
  for (const p of pages) await p.evaluate(() => window.__B.freeze());
  const acc = builds.map(() => ({ wall: [], cpu: [] })); let cnt = [];
  await withLock(async () => { for (let k = 0; k < 9; k++) for (let i = 0; i < pages.length; i++) { const s = await pages[i].evaluate(() => window.__B.sample(5)); if (k) { acc[i].wall.push(s.wall); acc[i].cpu.push(s.cpu); } } });
  for (const p of pages) cnt.push(await p.evaluate(() => { window.__B.shadowMode = 'all'; const c = window.__B.count(); window.__B.shadowMode = 'ride'; return { ...c, inView: window.__game.ctx.layers.water?.inView }; }));
  for (const p of pages) await p.evaluate(() => window.__B.thaw());
  const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
  // paired differences against build 0
  out[n] = builds.map((nm, i) => ({ build: nm, wall: med(acc[i].wall), saved: med(acc[i].wall.map((v, k) => acc[0].wall[k] - v)), cpu: med(acc[i].cpu), ...cnt[i] }));
  console.log(n.padEnd(11), out[n].map((r) => `${r.build}: ${r.wall.toFixed(1)} ms (−${r.saved.toFixed(2)}) cpu ${r.cpu.toFixed(1)} ${r.calls} calls ${(r.tris / 1e6).toFixed(1)}M${r.inView === false ? ' no-water' : ''}`).join(' | '));
}
pages.forEach((p, i) => p.errs.length && console.log('ERR', builds[i], p.errs.slice(0, 3)));
fs.writeFileSync(`cmp-${builds.slice(1).join('_')}-${dpr}.json`, JSON.stringify(out)); await b.close();
