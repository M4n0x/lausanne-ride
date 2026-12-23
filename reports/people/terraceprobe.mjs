// Feet vs collision surfaces for walkers near a spot (raised terraces): counts walkers below the top deck under them.
//   node reports/people/terraceprobe.mjs <port> x z [radius]
import { chromium } from 'playwright';
const [PORT, X, Z, R] = process.argv.slice(2).map(Number);
const browser = await chromium.launch({ headless: true, args: ['--use-angle=metal'] });
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
await page.goto(`http://127.0.0.1:${PORT}/?skipIntro&nohud`);
await page.waitForFunction(() => window.__game?.ready === true && typeof window.__game.setCamera === 'function', null, { timeout: 240000 });
await page.evaluate(([x, z]) => { const g = window.__game, h = g.ctx.heightfield.getHeight(x, z); g.setCamera(x + 15, h + 12, z + 15, x, h, z); }, [X, Z]);
await page.waitForFunction(() => window.__game.ctx.layers.people?.crowd, null, { timeout: 60000 });
let n = 0, sunk = 0, worst = 0;
for (let k = 0; k < 20; k++) {
  await page.waitForTimeout(1000);
  const r = await page.evaluate(([x0, z0, R]) => {
    const g = window.__game.ctx, c = g.layers.people.crowd, out = [];
    for (let i = 0; i < c.n; i++) {
      if (!c.active[i] || c.mode[i] === 3 || Math.hypot(c.x[i] - x0, c.z[i] - z0) > R) continue;
      const t = g.heightfield.getHeight(c.x[i], c.z[i]);
      const d = g.collision.groundAt(c.x[i], c.z[i], t + 1.2, {});
      out.push(d.onDeck ? c.y[i] - d.y : 0);
    }
    return out;
  }, [X, Z, R || 20]);
  n += r.length; for (const d of r) { if (d < -0.15) sunk++; worst = Math.min(worst, d); }
}
console.log(JSON.stringify({ samples: n, sunkBelowDeck: sunk, worst: +worst.toFixed(2) }));
await browser.close();
