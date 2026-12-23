// Walkers standing inside a solid footprint (buildings) near a spot, sampled 10 × 1 s.
//   PORT=4309 node reports/people/insideprobe.mjs x z
import { chromium } from 'playwright';
const [X, Z] = process.argv.slice(2).map(Number);
const browser = await chromium.launch({ headless: true, args: ['--use-angle=metal'] });
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
await page.goto(`http://127.0.0.1:${process.env.PORT || 5284}/?skipIntro&nohud`);
await page.waitForFunction(() => window.__game?.ready === true && typeof window.__game.setCamera === 'function', null, { timeout: 240000 });
await page.evaluate(([x, z]) => { const g = window.__game, h = g.ctx.heightfield.getHeight(x, z); g.setCamera(x + 30, h + 25, z + 30, x, h, z); }, [X, Z]);
await page.waitForFunction(() => window.__game.ctx.layers.people?.crowd, null, { timeout: 60000 });
let n = 0, inside = 0; const where = [];
for (let k = 0; k < 10; k++) {
  await page.waitForTimeout(1000);
  const r = await page.evaluate(([x0, z0]) => {
    const g = window.__game.ctx, c = g.layers.people.crowd, o = { n: 0, in: [] };
    for (let i = 0; i < c.n; i++) {
      if (!c.active[i] || Math.hypot(c.x[i] - x0, c.z[i] - z0) > 120) continue;
      o.n++;
      if (g.collision.insideSolid(c.x[i], c.z[i], c.y[i])) o.in.push([Math.round(c.x[i]), Math.round(c.z[i]), c.mode[i]]);
    }
    return o;
  }, [X, Z]);
  n += r.n; inside += r.in.length; if (where.length < 6) where.push(...r.in.slice(0, 2));
}
console.log(JSON.stringify({ samples: n, insideSolid: inside, examples: where.slice(0, 6) }));
await browser.close();
