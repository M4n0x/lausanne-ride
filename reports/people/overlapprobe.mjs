// Walker overlap in game: share of walkers with someone else's body centre within 0.4 m, sampled 15 × 1 s.
//   node reports/people/overlapprobe.mjs x z
import { chromium } from 'playwright';
const [X, Z] = process.argv.slice(2).map(Number);
const browser = await chromium.launch({ headless: true, args: ['--use-angle=metal'] });
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
await page.goto(`http://127.0.0.1:${process.env.PORT || 5284}/?skipIntro`);
await page.waitForFunction(() => window.__game?.ready === true && typeof window.__game.setCamera === 'function', null, { timeout: 240000 });
await page.evaluate(([x, z]) => { const g = window.__game, h = g.ctx.heightfield.getHeight(x, z); g.setCamera(x + 20, h + 15, z + 20, x, h, z); }, [X, Z]);
await page.waitForFunction(() => window.__game.ctx.layers.people?.crowd, null, { timeout: 60000 });
await page.waitForTimeout(5000);
let w = 0, o = 0, stillPairs = 0;
for (let k = 0; k < 15; k++) {
  await page.waitForTimeout(1000);
  const r = await page.evaluate(() => {
    const c = window.__game?.ctx?.layers?.people?.crowd; if (!c?.mode) return [0, 0];
    let w = 0, o = 0;
    for (let i = 0; i < c.n; i++) {
      if (!c.active[i] || c.mode[i] !== 1) continue;
      w++;
      for (let j = 0; j < c.n; j++) if (j !== i && c.active[j] && Math.abs(c.x[i] - c.x[j]) < 0.4 && Math.hypot(c.x[i] - c.x[j], c.z[i] - c.z[j]) < 0.4 && Math.abs(c.y[i] - c.y[j]) < 1) { o++; break; }
    }
    let still = 0; // seated / standing people sharing a spot (two-headed figures)
    for (let i = 0; i < c.n; i++) {
      if (!c.active[i] || c.mode[i] === 1) continue;
      for (let j = i + 1; j < c.n; j++) if (c.active[j] && c.mode[j] !== 1 && Math.hypot(c.x[i] - c.x[j], c.z[i] - c.z[j]) < 0.45) still++;
    }
    return [w, o, still];
  });
  w += r[0]; o += r[1]; stillPairs = Math.max(stillPairs, r[2] || 0);
}
const ms = await page.evaluate(() => window.__game.ctx.layers.people?.stats).catch(() => null);
console.log(JSON.stringify({ walkerSamples: w, overlapping: o, pct: +(100 * o / Math.max(1, w)).toFixed(2), stillPairs, stats: ms && { live: ms.live, cpuMs: +ms.cpuMs.toFixed(2), calls: ms.calls, tris: ms.triangles } }));
await browser.close();
