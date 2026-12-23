// Collision surface vs walkers near a spot: deck heights (top, and the walkway rule terrain + 1.2) and pedestrians' feet.
//   node reports/people/tq2.mjs <port> x z
import { chromium } from 'playwright';
const [PORT, X, Z] = process.argv.slice(2).map(Number);
const browser = await chromium.launch({ headless: true, args: ['--use-angle=metal'] });
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
await page.goto(`http://127.0.0.1:${PORT}/?skipIntro&nohud`);
await page.waitForFunction(() => window.__game?.ready === true && typeof window.__game.setCamera === 'function', null, { timeout: 240000 });
await page.evaluate(([x, z]) => { const g = window.__game, h = g.ctx.heightfield.getHeight(x, z); g.setCamera(x + 10, h + 8, z + 10, x, h, z); }, [X, Z]);
await page.waitForFunction(() => window.__game.ctx.layers.people?.crowd, null, { timeout: 60000 });
await page.waitForTimeout(8000);
console.log(await page.evaluate(([X, Z]) => {
  const g = window.__game.ctx, o = [];
  for (const [dx, dz] of [[0, 0], [-1, -4], [1, 4]]) {
    const x = X + dx, z = Z + dz, t = g.heightfield.getHeight(x, z);
    const a = g.collision.groundAt(x, z, Infinity, {}), b = g.collision.groundAt(x, z, t + 1.2, {});
    o.push(`${dx},${dz}: top ${a.kind} +${(a.y - t).toFixed(2)} ${a.id} | walkway ${b.kind} +${(b.y - t).toFixed(2)}`);
  }
  const c = g.layers.people.crowd;
  for (let i = 0; i < c.n; i++) {
    if (!c.active[i] || Math.hypot(c.x[i] - X, c.z[i] - Z) > 8) continue;
    const t = g.heightfield.getHeight(c.x[i], c.z[i]), d = g.collision.groundAt(c.x[i], c.z[i], Infinity, {});
    o.push(`ped feet +${(c.y[i] - t).toFixed(2)} (top surface +${(d.y - t).toFixed(2)} ${d.kind})`);
  }
  return o.join('\n');
}, [X, Z]));
await browser.close();
