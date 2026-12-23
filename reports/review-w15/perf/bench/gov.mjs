// What the governor's steps look like at 1080p, dpr 1: node gov.mjs <outdir>. base at its floor (0.75) | p4 at tier 1 | p4 at tier 2 and lowest scale
import { launch, open, go, VIEWS } from './lib.mjs'; const dir = process.argv[2];
const b = await launch();
for (const [build, steps] of [['base', [['floor', 0, 0.75]]], ['p4-governor', [['tier1', 1, 0.75], ['tier2', 2, 0.515]]]]) {
  const p = await open(b, `http://127.0.0.1:4311/${build}/?skipIntro&nohud&metroTime=36000&railAt=33000`, { w: 1920, h: 1080, dpr: 1 });
  await p.waitForTimeout(6000); await go(p, VIEWS.flon); await p.waitForTimeout(1500);
  for (const [n, t, s] of steps) {
    console.log(build, n, await p.evaluate(([t, s]) => { const G = window.__game, d = G.dynres; d.enabled = true; if (t) d.setTier(t);
      if (d.set) d.set(s); else { G.ctx.quality.renderScale = s; d.apply(); } return [G.ctx.quality.renderScale, G.ctx.renderer.domElement.width]; }, [t, s]));
    await p.waitForTimeout(900); await p.screenshot({ path: `${dir}/gov-${n}.png` });
    console.log(await p.evaluate(() => [window.__game.ctx.renderer.domElement.width, window.__game.ctx.quality.tier])); }
  if (p.errs.length) console.log(p.errs.slice(0, 2)); await p.close(); }
await b.close();
