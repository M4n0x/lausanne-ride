// Full opening run (no ?skipIntro): late swoop, landing, 10 s of riding with throttle 1. Dev server on 5213.
import { chromium } from 'playwright';
const OUT = 'reports/docks/';
const b = await chromium.launch({ args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal', '--enable-webgl'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
await p.goto('http://127.0.0.1:5213/');
await p.waitForFunction(() => window.__game?.ready && (window.__fly = window.__game.ctx.flyover), null, { timeout: 180000 });
await p.waitForTimeout(300);
const dur = await p.evaluate(() => __fly.duration);
const log = { duration: dur, shots: [] };
for (const dt of [6, 3, 1.5]) {
  await p.evaluate((t) => { const f = __fly; f.seek(t); f.hold = true; }, dur - dt);
  await p.waitForTimeout(700);
  await p.screenshot({ path: `${OUT}opening-swoop-${dt}s.png` });
  log.shots.push(`opening-swoop-${dt}s.png`);
}
await p.evaluate(() => { __fly.hold = false; });
await p.waitForFunction(() => __game.ctx.state === 'ride', null, { timeout: 20000 });
await p.waitForTimeout(800);
await p.screenshot({ path: `${OUT}opening-landing.png` });
log.landing = await p.evaluate(() => { const s = __game.ctx.player.state; return { x: s.x, z: s.z, h: s.heading }; });
await p.keyboard.down('KeyW');
for (const t of [5, 10]) {
  await p.waitForTimeout(5000);
  await p.screenshot({ path: `${OUT}opening-ride-${t}s.png` });
}
await p.keyboard.up('KeyW');
log.after10s = await p.evaluate(() => { const s = __game.ctx.player.state; return { x: s.x, z: s.z, speed: s.speed, splashed: s.splashed, surface: s.surface }; });
log.errors = await p.evaluate(() => __game.errors);
console.log(JSON.stringify(log, null, 1));
await b.close();
