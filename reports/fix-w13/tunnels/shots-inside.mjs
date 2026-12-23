// Ride into each tunnel mouth, stop part-way, shoot chase + first person; also a mid-tunnel stop and the far mouth.
//   node reports/fix-w13/tunnels/shots-inside.mjs http://127.0.0.1:4318/ reports/fix-w13/tunnels/inside
import { chromium } from 'playwright';
import fs from 'node:fs';
const base = process.argv[2], out = process.argv[3];
fs.mkdirSync(out, { recursive: true });
const mouths = [
  ['barre-east', [178.3, -1261.7], [123.7, -1264.6]], ['barre-west', [123.7, -1264.6], [178.3, -1261.7]],
  ['fraisse-north', [-571.6, -305.5], [-543.0, -350.6]], ['fraisse-south', [-543.0, -350.6], [-571.6, -305.5]],
  ['ouchy-north', [-69.7, -151.9], [-83.6, -117.0]], ['ouchy-south', [-83.6, -117.0], [-69.7, -151.9]],
];
const browser = await chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal', '--enable-webgl'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
await page.goto(`${base}?skipIntro&nohud`);
await page.waitForFunction(() => window.__game?.state === 'ride', null, { timeout: 60000 });
await page.waitForTimeout(4000);
const log = [];
for (const [name, m, o] of mouths) {
  const dx = o[0] - m[0], dz = o[1] - m[1], L = Math.hypot(dx, dz), tx = dx / L, tz = dz / L;
  for (const [tag, stopAt] of [['entry', 6], ['mid', L / 2]]) {
    const r = await page.evaluate(async ([sx, sz, h, m, tx, tz, stopAt]) => {
      const g = window.__game, P = g.ctx.player;
      P.cameraRig.setMode('chase');
      g.teleport(sx, sz, h);
      await new Promise((r) => setTimeout(r, 1500));
      P.inputOverride = { throttle: 1, steer: 0, brake: false, boost: true };
      const t0 = performance.now();
      while (performance.now() - t0 < 30000) {
        await new Promise((r) => setTimeout(r, 50));
        const s = P.state; if ((s.x - m[0]) * tx + (s.z - m[1]) * tz > stopAt) break;
      }
      P.inputOverride = { throttle: 0, steer: 0, brake: true, boost: false };
      await new Promise((r) => setTimeout(r, 2500));
      const s = P.state, c = g.ctx.camera.position;
      return { prog: +(((s.x - m[0]) * tx + (s.z - m[1]) * tz)).toFixed(1), y: +s.y.toFixed(2), cam: [c.x, c.y, c.z].map((v) => +v.toFixed(2)) };
    }, [m[0] - tx * 12, m[1] - tz * 12, Math.atan2(tx, -tz), m, tx, tz, stopAt]);
    await page.screenshot({ path: `${out}/${name}-${tag}-chase.png` });
    const c2 = await page.evaluate(async () => {
      const P = window.__game.ctx.player; P.cameraRig.setMode('first');
      await new Promise((r) => setTimeout(r, 1500));
      const c = window.__game.ctx.camera.position; return [c.x, c.y, c.z].map((v) => +v.toFixed(2));
    });
    await page.screenshot({ path: `${out}/${name}-${tag}-first.png` });
    log.push({ name, tag, ...r, camFirst: c2 });
    console.log(name, tag, JSON.stringify(r), 'first cam', JSON.stringify(c2));
  }
}
fs.writeFileSync(`${out}/log.json`, JSON.stringify(log, null, 1));
await browser.close();
