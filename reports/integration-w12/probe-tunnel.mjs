// Ride into each opened tunnel mouth (walls `barrel` pieces) and log where the bike goes.
//   node reports/integration-w12/probe-tunnel.mjs http://127.0.0.1:4196/ [--shots dir] [--secs 7] [--only ouchy-south,barre-east]
// For each mouth: teleport 12 m outside it, heading in, full throttle for --secs s (7); print x, y, z, speed every 0.5 s.
import { chromium } from 'playwright';
import fs from 'node:fs';

const base = process.argv[2] || 'http://127.0.0.1:4196/';
const si = process.argv.indexOf('--shots');
const shots = si > 0 ? process.argv[si + 1] : null;
if (shots) fs.mkdirSync(shots, { recursive: true });
const opt = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
const secs = +opt('--secs', 7);
const only = opt('--only', '').split(',').filter(Boolean);

// barrels: [name, mouth (x, z), other end (x, z)]
const mouths = [
  ['barre-east', [178.3, -1261.7], [123.7, -1264.6]],
  ['barre-west', [123.7, -1264.6], [178.3, -1261.7]],
  ['fraisse-north', [-571.6, -305.5], [-543.0, -350.6]],
  ['fraisse-south', [-543.0, -350.6], [-571.6, -305.5]],
  ['ouchy-north', [-69.7, -151.9], [-83.6, -117.0]],
  ['ouchy-south', [-83.6, -117.0], [-69.7, -151.9]],
];

const browser = await chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal', '--enable-webgl'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}?skipIntro&nohud`);
await page.waitForFunction(() => window.__game?.state === 'ride', null, { timeout: 60000 });
await page.waitForTimeout(4000);

for (const [name, m, o] of mouths.filter(([n]) => !only.length || only.includes(n))) {
  const dx = o[0] - m[0], dz = o[1] - m[1], L = Math.hypot(dx, dz), tx = dx / L, tz = dz / L;
  const sx = m[0] - tx * 12, sz = m[1] - tz * 12;
  const heading = Math.atan2(tx, -tz); // clockwise from north (north = -z)
  const log = await page.evaluate(async ([sx, sz, heading, secs]) => {
    const g = window.__game;
    g.teleport(sx, sz, heading);
    await new Promise((r) => setTimeout(r, 1500));
    g.ctx.player.inputOverride = { throttle: 1, steer: 0, brake: false, boost: false };
    const out = [];
    for (let i = 0; i < secs * 2; i++) {
      await new Promise((r) => setTimeout(r, 500));
      const p = g.ctx.player.state;
      out.push([+p.x.toFixed(1), +p.y.toFixed(2), +p.z.toFixed(1), +p.speed.toFixed(1)]);
    }
    g.ctx.player.inputOverride = { throttle: 0, steer: 0, brake: true, boost: false };
    return out;
  }, [sx, sz, heading, secs]);
  // progress along the barrel axis from the mouth (m), and height
  const prog = log.map(([x, y, z, v]) => [+(((x - m[0]) * tx + (z - m[1]) * tz)).toFixed(1), y, v]);
  console.log(name, JSON.stringify(prog));
  if (shots) await page.screenshot({ path: `${shots}/${name}.png` });
}
console.log(errors.length ? `errors: ${errors.join(' | ')}` : 'no page errors');
await browser.close();
