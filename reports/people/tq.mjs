// What is drawn under a spot: raycasts every visible mesh straight down (no three import: duck-typed raycaster).
//   node reports/people/tq.mjs <port> x z
import { chromium } from 'playwright';
const [PORT, X, Z] = process.argv.slice(2).map(Number);
const browser = await chromium.launch({ headless: true, args: ['--use-angle=metal'] });
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
await page.goto(`http://127.0.0.1:${PORT}/?skipIntro&nohud`);
await page.waitForFunction(() => window.__game?.ready === true && typeof window.__game.setCamera === 'function', null, { timeout: 240000 });
await page.evaluate(([x, z]) => { const g = window.__game, h = g.ctx.heightfield.getHeight(x, z); g.setCamera(x + 10, h + 8, z + 10, x, h, z); }, [X, Z]);
await page.waitForTimeout(6000);
console.log(await page.evaluate(([X, Z]) => {
  const g = window.__game.ctx, V = g.camera.position.constructor, o = [];
  for (const [dx, dz] of [[0, 0], [-3, -8], [-5, -10], [-6, -12]]) {
    const x = X + dx, z = Z + dz, t = g.heightfield.getHeight(x, z);
    const rc = { ray: { origin: new V(x, t + 6, z), direction: new V(0, -1, 0) }, near: 0, far: 12, layers: { test: () => true }, params: { Mesh: {}, Line: { threshold: 0 }, Points: { threshold: 0 } }, camera: g.camera };
    const hits = [];
    g.scene.traverse((m) => { if (m.isMesh && m.visible && !/people/.test(m.name)) { try { m.raycast(rc, hits); } catch {} } });
    hits.sort((a, b) => a.distance - b.distance);
    o.push(`${dx},${dz}: ` + hits.slice(0, 4).map((h) => `${h.object.name || h.object.parent?.name}@${(h.point.y - t).toFixed(2)}`).join(' '));
  }
  return o.join('\n');
}, [X, Z]));
await browser.close();
