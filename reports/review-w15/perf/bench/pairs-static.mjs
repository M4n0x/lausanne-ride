// Picture pairs with a fixed camera and a frozen clock: node pairs-static.mjs <dpr> <outdir> <query or -> <views> <build1> <build2>… (crowd and traffic hidden)
import { launch, open, go, VIEWS } from './lib.mjs'; import fs from 'node:fs';
const [,, dprS, dir, query, views, ...builds] = process.argv; const dpr = Number(dprS); fs.mkdirSync(dir, { recursive: true });
const EXTRA = { garecam: { cam: [-264.39, 450.89, -355.11, -281.57, 448.93, -345.06] }, floncam: { cam: [-507, 505, -806, -480, 497, -780] }, oldtown: { teleport: [-50, -842, 0.3] }, stfrancois: { teleport: [-50, -608, 0.4] }, lakeshore: { cam: [-520, 380, 900, -300, 374, 1300] } };
const b = await launch();
for (const n of builds) { const p = await open(b, `http://127.0.0.1:4314/${n}/?skipIntro&nohud&metroTime=36000&railAt=33000` + (query === '-' ? '' : query), { w: 1200, h: 700, dpr });
  await p.waitForTimeout(10000);
  for (const v of views.split(',')) { await go(p, VIEWS[v] || EXTRA[v]); await p.waitForTimeout(2200);
    await p.evaluate(() => { const s = window.__game.ctx.scene; for (const k of ['layer:people', 'layer:traffic']) { const o = s.getObjectByName(k); if (o) o.visible = false; } Object.defineProperty(window.__game.ctx, 'time', { get: () => 100, set() {}, configurable: true }); }); await p.waitForTimeout(500);
    await p.screenshot({ path: `${dir}/${v}-${n}.png` }); }
  if (p.errs.length) console.log(n, p.errs.slice(0, 3)); await p.close(); }
await b.close();
