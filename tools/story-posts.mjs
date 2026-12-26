#!/usr/bin/env node
// The 19 story posts in the real game. For each: standing anywhere in its ring and looking at the sight, nothing hides it; looking away, no story starts
// and the arrow comes; riding in, the story starts by itself and the post stays lit until it was told; its ring is really drawn over the street.
// The last one is listened to until the end: the light goes out, and E tells it again.
//   node tools/story-posts.mjs --base http://127.0.0.1:4390 [--lang fr] [--part 0/2] [--shots <dir>] [--only palud,gare]
import { chromium } from 'playwright';
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1]; };
const base = arg('base', 'http://127.0.0.1:4173'), lang = arg('lang', 'fr'), [part, parts] = arg('part', '0/1').split('/').map(Number), shots = arg('shots', ''), only = arg('only', '')?.split(',').filter(Boolean);
const browser = await chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal', '--enable-webgl', '--autoplay-policy=no-user-gesture-required'] });
const errors = [], check = (what, ok, more = '') => { console.log(what, ok ? 'ok' : 'WRONG', more); if (!ok) process.exitCode = 1; };
async function open(query) {
  const p = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(`${base}/?skipIntro&${query}`, { waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => window.__game?.ready, null, { timeout: 120000, polling: 200 });
  await p.evaluate(() => { // the rider stands `back` m before the post on the line to its sight, turned by `turn`
    window.__stand = (l, back, side = 0, turn = 0) => { const h = Math.atan2(l.look[0] - l.post[0], -(l.look[2] - l.post[2])), s = Math.sin(h), c = -Math.cos(h); window.__game.teleport(l.post[0] - s * back - c * side, l.post[2] - c * back + s * side, h + turn); };
  });
  return p;
}
const [quiet, p] = await Promise.all([open('noelie=off&nohud'), open(`noelie=${lang}`)]);
const ids = (await p.evaluate(() => window.__game.ctx.landmarks.map((l) => l.id))).filter((id, i) => i % parts === part && (!only.length || only.includes(id)));

/** How many of the 8 pieces of the ring reach the picture, asked from the graphics card. */
const pieces = (p) => p.evaluate(async () => {
  const { ctx } = window.__game, gl = ctx.renderer.getContext(), lights = ctx.scene.getObjectByName('story-posts:lights'), i = ctx.landmarks.indexOf(window.__l), each = 96 * 6 + 6, frame = () => new Promise(requestAnimationFrame);
  let seen = 0;
  for (let k = 0; k < 8; k++) {
    let q = null, open = false; lights.geometry.setDrawRange(i * each + k * 72, 72);
    lights.onBeforeRender = (r, s, camera) => { if (camera === ctx.camera && !q) { q = gl.createQuery(); gl.beginQuery(gl.ANY_SAMPLES_PASSED, q); open = true; } };
    lights.onAfterRender = () => { if (open) { gl.endQuery(gl.ANY_SAMPLES_PASSED); open = false; } };
    await frame(); await frame(); for (let n = 0; q && n < 60 && !gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE); n++) await frame();
    if (q && gl.getQueryParameter(q, gl.QUERY_RESULT)) seen++; if (q) gl.deleteQuery(q);
  }
  delete lights.onBeforeRender; delete lights.onAfterRender; lights.geometry.setDrawRange(0, Infinity); return seen;
});
async function around() {
  for (const id of ids) {
    const r = await quiet.evaluate(async (id) => {
      const { ctx } = window.__game, l = ctx.landmarks.find((k) => k.id === id), lm = ctx.layers.landmarks, bad = [], frame = () => new Promise(requestAnimationFrame); let n = 0;
      ctx.player.inputOverride = { brake: true };
      for (const [back, side] of [[1, 1], [1, -1], [3, 0], [2, 2], [2, -2], [-1.5, 2], [-1.5, -2]]) {
        window.__stand(l, back, side); await frame(); await frame(); await frame();
        const { x, z } = ctx.player.state, h = Math.atan2(l.look[0] - x, -(l.look[2] - z)); if (ctx.collision.insideSolid(x, z, l.post[1] + 1)) continue;
        window.__game.teleport(x, z, h); await frame(); await frame(); await frame(); n++;
        if (!lm.sees(l)) bad.push([back, side]);
      }
      return { n, bad };
    }, id);
    check(`${id}: seen from everywhere in the ring`, r.n >= 5 && !r.bad.length, `${r.n - r.bad.length}/${r.n} ${JSON.stringify(r.bad)}`);
  }
}
async function ride() {
  await p.waitForFunction(() => document.querySelector('.noelie').matches('.is-in.has-bell'), null, { timeout: 30000, polling: 100 }); await p.keyboard.press('KeyB'); // a first ride begins with the bell; no key yet, so no sound: the bar comes all the same
  await p.waitForFunction(() => { const s = window.__game.ctx.layers.noelie.stats(); return s.phase === 'ride' && !s.playing; }, null, { timeout: 25000, polling: 100 });
  const look = () => p.evaluate(() => { const { ctx } = window.__game, n = ctx.layers.noelie, b = document.querySelector('.noelie'); return { playing: n.stats().playing, here: ctx.layers.landmarks.here?.id ?? null, blind: ctx.layers.landmarks.blind?.id ?? null, arrow: b.matches('.is-in.has-look.has-way') && getComputedStyle(b.querySelector('.noelie-way')).display !== 'none', prompt: document.querySelector('.hud-prompt').classList.contains('is-in') }; });
  for (const id of ids) {
    await p.evaluate(async (id) => { // quiet, then in the ring with the back to the sight
      const { ctx } = window.__game, n = ctx.layers.noelie; window.__l = ctx.landmarks.find((k) => k.id === id); n.set({ voice: false }); n.set({ voice: true });
      ctx.player.inputOverride = { brake: true }; window.__stand(window.__l, 2, 1.2, Math.PI);
    }, id);
    await p.waitForTimeout(1500); let v = await look(); check(`${id}: not without seeing it`, v.here === id && v.playing !== id && v.blind === id && v.arrow, JSON.stringify(v)); if (shots) await p.screenshot({ path: `${shots}/${id}-back.jpg`, type: 'jpeg', quality: 80 });
    const from = await p.evaluate(() => { const { ctx } = window.__game, l = window.__l, C = ctx.collision; // as far back as there is room, at most 9 m
      let back = 4.2, side = 0; for (const s of [1.2, -1.2]) { let b = 4.2; for (let k = 4.5; k <= 9; k += 0.5) { const h = Math.atan2(l.look[0] - l.post[0], -(l.look[2] - l.post[2])), x = l.post[0] - Math.sin(h) * k + Math.cos(h) * s, z = l.post[2] + Math.cos(h) * k + Math.sin(h) * s; if (C.collide(x, z, 0.6, l.post[1], {}).hit) break; b = k; } if (b > back || !side) { back = b; side = s; } }
      window.__stand(l, back, side); return { back, side }; });
    await p.waitForTimeout(700); v = await look(); check(`${id}: lit, and silent before the ring`, v.here === null && v.playing !== id && (await p.evaluate(() => window.__game.ctx.layers.landmarks.lit(window.__l))), JSON.stringify(from)); if (shots) await p.screenshot({ path: `${shots}/${id}.jpg`, type: 'jpeg', quality: 85 });
    const drawn = await pieces(p); check(`${id}: its ring is drawn`, drawn >= 5, `${drawn}/8`); // the rider and people hide some
    await p.evaluate(() => { window.__game.ctx.player.inputOverride = { throttle: 1 }; });
    const started = await p.waitForFunction((id) => window.__game.ctx.layers.noelie.stats().playing === id, id, { timeout: 6000, polling: 50 }).then(() => true, () => false);
    await p.evaluate(() => { window.__game.ctx.player.inputOverride = { brake: true }; }); check(`${id}: starts by itself in the ring`, started && (await p.evaluate(() => { const l = window.__l, s = window.__game.ctx.player.state; return Math.hypot(s.x - l.post[0], s.z - l.post[2]) < 6 && window.__game.ctx.layers.landmarks.lit(l); })), JSON.stringify(await look()));
  }
  const id = ids.at(-1); await p.evaluate(() => window.__stand(window.__l, 1.5, 1.2)); // to the end
  const told = await p.waitForFunction(() => { const { ctx } = window.__game; return !ctx.layers.landmarks.lit(window.__l) && !ctx.layers.noelie.stats().playing; }, null, { timeout: 90000, polling: 200 }).then(() => true, () => false);
  await p.waitForTimeout(2200); const quietly = await p.evaluate(() => ({ prompt: document.querySelector('.hud-prompt.is-in')?.innerText.replace(/\s+/g, ' ') ?? '' })); check(`${id}: told, quiet, and E is offered`, told && quietly.prompt.includes(await p.evaluate(() => window.__l.name)), JSON.stringify(quietly));
  await p.evaluate(() => window.__stand(window.__l, 6, 1.2)); await p.waitForTimeout(700); if (shots) await p.screenshot({ path: `${shots}/told-far.jpg`, type: 'jpeg', quality: 85 });
  await p.evaluate(() => window.__stand(window.__l, 1.5, 1.2)); await p.waitForTimeout(500); if (shots) await p.screenshot({ path: `${shots}/told.jpg`, type: 'jpeg', quality: 85 });
  await p.keyboard.press('KeyE'); const again = await p.waitForFunction((id) => window.__game.ctx.layers.noelie.stats().playing === id, id, { timeout: 5000, polling: 50 }).then(() => true, () => false);
  await p.waitForTimeout(500); check(`${id}: E tells it again`, again && !(await p.evaluate(() => window.__game.ctx.layers.landmarks.lit(window.__l))) && !(await look()).prompt, JSON.stringify(await look()));
}
await Promise.all([around(), ride()]);
check('no errors', !errors.length, errors.join(' | ').slice(0, 300));
await browser.close();
