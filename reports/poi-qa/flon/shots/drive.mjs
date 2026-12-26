// QA driver: node drive.mjs plan.json   (plan: {name, url?, size?, steps:[...]})
// steps: {tp:[x,z,h]} {cam:[x,y,z,tx,ty,tz]} {wait:ms} {press:"KeyC"} {hold:["KeyW"],ms}
//        {ride:[[x,z],...], max:s, boost:bool, shot:"prefix", every:s} {shot:"name"} {eval:"expr"}
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const here = path.dirname(new URL(import.meta.url).pathname);
const plan = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const [w, h] = (plan.size || '1280x720').split('x').map(Number);
const browser = await chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal', '--enable-webgl'] });
const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
const msgs = [];
page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) msgs.push(`${m.type()}: ${m.text()}`.slice(0, 300)); });
page.on('pageerror', (e) => msgs.push(`pageerror: ${String(e.stack || e).slice(0, 500)}`));
const base = 'https://m4n0x.github.io/lausanne-ride/';
const log = (o) => console.log(JSON.stringify(o));
const info = () => page.evaluate(() => {
  const g = window.__game, s = g.ctx.player?.state, r = g.ctx.renderer.info.render, c = g.ctx.camera.position;
  const f = (v) => (typeof v === 'number' ? +v.toFixed(2) : v);
  return { st: g.state, p: s && [f(s.x), f(s.y), f(s.z), f(s.heading)], v: s && f(s.speed), surf: s?.surface, deck: s?.onDeck,
    push: s?.pushing, hit: s?.lastHit?.kind ?? s?.lastHit ?? null, rec: s?.recovered, cam: [f(c.x), f(c.y), f(c.z)], calls: r.calls, tris: r.triangles };
});
const shot = async (name) => {
  const f0 = await page.evaluate(() => [window.__game.frames, performance.now()]);
  await page.waitForTimeout(500);
  const f1 = await page.evaluate(() => [window.__game.frames, performance.now()]);
  await page.screenshot({ path: path.join(here, `${name}.png`) });
  log({ shot: name, fps: Math.round((f1[0] - f0[0]) / (f1[1] - f0[1]) * 1000), ...(await info()) });
};

async function ride(step) {
  const max = (step.max || 30) * 1000, every = (step.every || 1e9) * 1000;
  const t0 = Date.now(); let wp = 0, lastShot = t0, n = 0, lastLog = 0, stillSince = null, last = null;
  while (wp < step.ride.length && Date.now() - t0 < max) {
    const r = await page.evaluate(([tx, tz, boost]) => {
      const p = window.__game.ctx.player, s = p.state;
      const dx = tx - s.x, dz = tz - s.z, d = Math.hypot(dx, dz);
      let e = Math.atan2(dx, -dz) - s.heading;
      e = Math.atan2(Math.sin(e), Math.cos(e));
      const fast = Math.abs(e) > 0.7 && s.speed > 3;
      p.inputOverride = { throttle: fast ? 0 : 1, steer: Math.max(-1, Math.min(1, e * 2.5)), brake: fast || (d < 10 && s.speed > 5), boost };
      return { d, x: s.x, y: s.y, z: s.z, v: s.speed, surf: s.surface, deck: s.onDeck, push: s.pushing, hit: s.lastHit?.kind ?? s.lastHit ?? null, rec: s.recovered, spl: s.splashed };
    }, [...step.ride[wp], !!step.boost]);
    const now = Date.now();
    if (last && Math.abs(r.y - last.y) > 0.8) log({ jumpY: +(r.y - last.y).toFixed(2), at: [+r.x.toFixed(1), +r.y.toFixed(1), +r.z.toFixed(1)], deck: r.deck });
    if (last && r.rec !== last.rec) log({ recovered: r.rec, at: [+r.x.toFixed(1), +r.y.toFixed(1), +r.z.toFixed(1)] });
    last = r;
    if (now - lastLog > 1000) { lastLog = now; log({ t: Math.round((now - t0) / 1000), at: [+r.x.toFixed(1), +r.y.toFixed(2), +r.z.toFixed(1)], v: +r.v.toFixed(1), surf: r.surf, deck: r.deck, push: r.push || undefined, hit: r.hit || undefined }); }
    if (step.shot && now - lastShot > every) { lastShot = now; await shot(`${step.shot}-${++n}`); }
    if (r.d < (step.tol || 4)) wp++;
    if (Math.abs(r.v) < 0.4) { stillSince ??= now; if (now - stillSince > 3500) { log({ STUCK: [+r.x.toFixed(1), +r.y.toFixed(1), +r.z.toFixed(1)], wp, hit: r.hit, surf: r.surf }); break; } } else stillSince = null;
    await page.waitForTimeout(100);
  }
  await page.evaluate(() => { window.__game.ctx.player.inputOverride = null; });
  log({ rideDone: wp + '/' + step.ride.length, secs: Math.round((Date.now() - t0) / 1000) });
}

try {
  await page.goto(plan.url || `${base}?skipIntro`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__game?.ready === true, null, { timeout: 120000 });
  await page.waitForTimeout(2500);
  for (const s of plan.steps) {
    try {
      if (s.tp) { await page.evaluate((t) => window.__game.teleport(...t), s.tp); await page.waitForTimeout(s.after ?? 1800); }
      else if (s.cam) { await page.evaluate((c) => window.__game.setCamera(...c), s.cam); await page.waitForTimeout(s.after ?? 2500); if (s.name) await shot(s.name); }
      else if (s.ride) await ride(s);
      else if (s.hold) { for (const k of s.hold) await page.keyboard.down(k); await page.waitForTimeout(s.ms); for (const k of s.hold) await page.keyboard.up(k); }
      else if (s.press) { await page.keyboard.press(s.press); await page.waitForTimeout(s.after ?? 1500); }
      else if (s.wait) await page.waitForTimeout(s.wait);
      else if (s.eval) log({ eval: await page.evaluate(s.eval) });
      else if (s.shot) await shot(s.shot);
    } catch (e) { log({ stepError: e.message.slice(0, 300), s }); }
  }
  log({ errors: await page.evaluate(() => window.__game.errors), console: msgs.slice(0, 20) });
} finally { await browser.close(); }
