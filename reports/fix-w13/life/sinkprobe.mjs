// Walkers whose feet are below a drawn walkable surface (stairs, decks) near a spot, sampled 8 × 1 s.
// Raycasts down from feet + 1.9 m against the drawn layers (roads, walls, heroes, landmarks, quays, metro).
//   PORT=4309 node reports/fix-w13/life/sinkprobe.mjs x z [radius]
import { chromium } from 'playwright';
const [X, Z, RAD = 120] = process.argv.slice(2).map(Number);
const browser = await chromium.launch({ headless: true, args: ['--use-angle=metal'] });
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
await page.goto(`http://127.0.0.1:${process.env.PORT || 4309}/?skipIntro&nohud`);
await page.waitForFunction(() => window.__game?.ready === true && typeof window.__game.setCamera === 'function', null, { timeout: 240000 });
await page.evaluate(([x, z]) => { const g = window.__game, h = g.ctx.heightfield.getHeight(x, z); g.setCamera(x + 30, h + 25, z + 30, x, h, z); }, [X, Z]);
await page.waitForFunction(() => window.__game.ctx.layers.people?.crowd, null, { timeout: 60000 });
await page.waitForTimeout(3000);
let n = 0, sunk = 0, deep = 0; const where = [];
for (let k = 0; k < 8; k++) {
  await page.waitForTimeout(1000);
  const r = await page.evaluate(([x0, z0, rad]) => {
    const g = window.__game.ctx, T = g.THREE, c = g.layers.people.crowd, o = { n: 0, s: [] };
    const keep = /roads|walls|hero|landmark|quay|water|metro|rail|dock/;
    const targets = [];
    g.scene.traverse((m) => { if (m.isMesh && m.visible && !/proxy|reflect/.test(m.name || "") && !m.isInstancedMesh && !m.isBatchedMesh) { let p = m, ok = false; while (p) { if (keep.test(p.name || '')) { ok = true; break; } if (/people|tree|traffic|grass|sky/.test(p.name || '')) break; p = p.parent; } if (ok) targets.push(m); } });
    const rc = new T.Raycaster(); rc.far = 1.9;
    const dn = new T.Vector3(0, -1, 0), org = new T.Vector3();
    for (let i = 0; i < c.n; i++) {
      if (!c.active[i] || c.mode[i] !== 1 || Math.hypot(c.x[i] - x0, c.z[i] - z0) > rad) continue;
      o.n++;
      org.set(c.x[i], c.y[i] + 1.9, c.z[i]); rc.set(org, dn);
      const h = rc.intersectObjects(targets, false).find((q) => q.face && Math.abs(q.face.normal.clone().transformDirection(q.object.matrixWorld).y) > 0.7);
      if (h && h.point.y > c.y[i] + 0.15) o.s.push([Math.round(c.x[i] * 10) / 10, Math.round(c.z[i] * 10) / 10, Math.round((h.point.y - c.y[i]) * 100) / 100, h.object.name || h.object.parent?.name]);
    }
    return o;
  }, [X, Z, RAD]);
  n += r.n; sunk += r.s.length; deep += r.s.filter((s) => s[2] > 0.4).length; where.push(...r.s);
}
where.sort((a, b) => b[2] - a[2]);
console.log(JSON.stringify({ samples: n, sunk15cm: sunk, sunk40cm: deep, worst: where.slice(0, 12) }));
await browser.close();
