#!/usr/bin/env node
// Ride up the Escaliers du Marché with a pure-pursuit steering script and capture a sequence.
//   node reports/heroes/ride.mjs [--port 5237] [--out reports/heroes/ride] [--every 2500] [--max 90000] [--layers ...]
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(`--${n}`); return i < 0 ? d : args[i + 1]; };
const port = opt('port', '5237');
const out = opt('out', 'reports/heroes/ride');
const every = Number(opt('every', 2500));
const maxMs = Number(opt('max', 90000));
const layers = opt('layers', null);
fs.mkdirSync(out, { recursive: true });

const heroes = JSON.parse(fs.readFileSync('public/data/heroes/heroes.json', 'utf8'));
const pc = (id) => { const p = heroes.escaliers.pieces.find((q) => q.id === id).pts; const o = []; for (let i = 0; i < p.length; i += 2) o.push([p[i], p[i + 1]]); return o; };
// bottom approach from the Palud street, lower flights, the crossing of Rue Viret, upper flights, the terrace
const route = [[-14.5, -862.5], [-9.5, -872], ...pc('lower'), [22.9, -909.8], ...pc('upper'), [58.2, -936.7]];

const browser = await chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal', '--enable-webgl'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
// other agents edit files while we ride: keep Vite's HMR socket mocked so the page never reloads mid-ride
if (page.routeWebSocket) await page.routeWebSocket(/.*/, () => {});
await page.goto(`http://127.0.0.1:${port}/?skipIntro&nohud${layers ? `&layers=${layers}` : ''}`);
await page.waitForFunction(() => window.__game?.ready === true, null, { timeout: 180000 });
const h0 = Math.atan2(route[1][0] - route[0][0], -(route[1][1] - route[0][1]));
await page.evaluate(([x, z, h]) => window.__game.teleport(x, z, h), [route[0][0], route[0][1], h0]);
await page.waitForTimeout(800);

// the steering loop runs in the page (every frame)
await page.evaluate((route) => {
  const g = window.__game, p = g.ctx.player;
  let k = 1;
  window.__rideLog = [];
  window.__rideDone = false;
  const tick = () => {
    const s = p.state;
    while (k < route.length - 1 && Math.hypot(route[k][0] - s.x, route[k][1] - s.z) < 2.2) k++;
    // look-ahead point 2.5 m along the route from the closest point on segment k-1..k
    const [ax, az] = route[k - 1], [bx, bz] = route[k];
    let tx = bx, tz = bz;
    const L = Math.hypot(bx - ax, bz - az) || 1;
    const t = Math.max(0, Math.min(1, ((s.x - ax) * (bx - ax) + (s.z - az) * (bz - az)) / (L * L)));
    const along = t * L + 2.5;
    if (along < L) { tx = ax + ((bx - ax) * along) / L; tz = az + ((bz - az) * along) / L; }
    const want = Math.atan2(tx - s.x, -(tz - s.z));
    let d = want - s.heading;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    const end = k === route.length - 1 && Math.hypot(route[k][0] - s.x, route[k][1] - s.z) < 2;
    p.inputOverride = end ? { throttle: 0, steer: 0, brake: true } : { throttle: 1, steer: Math.max(-1, Math.min(1, d * 2.5)), brake: false, boost: false };
    if (end) window.__rideDone = true;
    window.__rideLog.push([+(performance.now() / 1000).toFixed(2), +s.x.toFixed(2), +s.y.toFixed(2), +s.z.toFixed(2), +s.speed.toFixed(2), s.onDeck ? 1 : 0, s.pushing ? 1 : 0, s.lastHit ? String(s.lastHit.kind ?? s.lastHit) : '', k]);
    if (!window.__rideDone) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}, route);

const t0 = Date.now();
let n = 0;
while (Date.now() - t0 < maxMs) {
  await page.waitForTimeout(every);
  await page.screenshot({ path: path.join(out, `ride-${String(n++).padStart(2, '0')}.png`) });
  if (await page.evaluate(() => window.__rideDone)) break;
}
const log = await page.evaluate(() => window.__rideLog);
fs.writeFileSync(path.join(out, 'log.json'), JSON.stringify(log));
await browser.close();
const last = log[log.length - 1];
const decks = log.filter((r) => r[5]).length;
const hits = {};
for (const r of log) if (r[7]) hits[r[7]] = (hits[r[7]] || 0) + 1;
console.log(JSON.stringify({ frames: log.length, done: !!last && last[8] === route.length - 1, last, onDeckFrames: decks, pushingFrames: log.filter((r) => r[6]).length, hits, errors, seconds: last ? +(last[0] - log[0][0]).toFixed(1) : 0, shots: n }, null, 1));
