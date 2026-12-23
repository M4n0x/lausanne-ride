// Terrain slope under walkers near a spot (QA: no walking on ground steeper than ~30°), sampled over 20 s.
//   node reports/people/slopeprobe.mjs x z
import { chromium } from 'playwright';
const [X, Z] = process.argv.slice(2).map(Number);
const browser = await chromium.launch({ headless: true, args: ['--use-angle=metal'] });
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
await page.goto('http://127.0.0.1:5284/?skipIntro');
await page.waitForFunction(() => window.__game?.ready === true && typeof window.__game.setCamera === 'function', null, { timeout: 240000 });
await page.evaluate(([x, z]) => { const g = window.__game, h = g.ctx.heightfield.getHeight(x, z); g.setCamera(x + 20, h + 15, z + 20, x, h, z); }, [X, Z]);
await page.waitForFunction(() => window.__game.ctx.layers.people?.crowd, null, { timeout: 60000 });
let n = 0, steep = 0, worst = 0;
for (let k = 0; k < 20; k++) {
  await page.waitForTimeout(1000);
  const r = await page.evaluate(([x0, z0]) => {
    const g = window.__game?.ctx, c = g?.layers?.people?.crowd, hf = g?.heightfield, o = []; if (!c || !hf) return o;
    for (let i = 0; i < c.n; i++) {
      if (!c.active[i] || c.mode[i] !== 1 || Math.hypot(c.x[i] - x0, c.z[i] - z0) > 25) continue;
      if (c.y[i] > hf.getHeight(c.x[i], c.z[i]) + 0.5) continue; // on a deck
      const x = c.x[i], z = c.z[i], d = 0.4;
      const gx = (hf.getHeight(x + d, z) - hf.getHeight(x - d, z)) / (2 * d), gz = (hf.getHeight(x, z + d) - hf.getHeight(x, z - d)) / (2 * d);
      const e = c.debug.edge[i], E = c.net.edges, N = c.net.nodes, gr = Math.hypot(gx, gz);
      o.push(gr > 0.62 ? { gr, x: Math.round(x), z: Math.round(z), kind: E.kind[e], hw: E.hw[e], lat: +c.debug.lat[i].toFixed(2), len: +E.len[e].toFixed(1), dy: +(hf.getHeight(N.x[E.a[e]], N.z[E.a[e]]) - hf.getHeight(N.x[E.b[e]], N.z[E.b[e]])).toFixed(1) } : gr);
    }
    return o;
  }, [X, Z]);
  n += r.length; const st = r.filter((s) => typeof s === 'object'); steep += st.length; for (const q of st) { worst = Math.max(worst, q.gr); if (steep < 6) console.log(JSON.stringify(q)); }
}
console.log(JSON.stringify({ samples: n, steeperThan32deg: steep, worstGrade: +worst.toFixed(2) }));
await browser.close();
