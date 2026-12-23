// Boarding shot: camera at a busy stop, wait for a tl bus to halt with doors open, frame the doors, shoot.
//   node reports/people/boardshot.mjs <x> <z> <name> [maxSeconds]
import { chromium } from 'playwright';
const [X, Z, NAME, MAXS] = process.argv.slice(2);
const x0 = Number(X), z0 = Number(Z), maxS = Number(MAXS || 420);
const browser = await chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.goto('http://127.0.0.1:5284/?skipIntro&nohud');
await page.waitForFunction(() => window.__game?.ready === true && typeof window.__game.setCamera === 'function', null, { timeout: 180000 });
const look = async () => page.evaluate(([x, z]) => { const h = window.__game.ctx.heightfield.getHeight(x, z); window.__game.setCamera(x + 25, h + 9, z + 25, x, h + 1, z); }, [x0, z0]);
await look();
await page.waitForTimeout(5000);
let shots = 0, t0 = Date.now(), framed = null;
while ((Date.now() - t0) / 1000 < maxS && shots < 14) {
  try {
  const r = await page.evaluate(([x, z]) => {
    const g = window.__game?.ctx; if (!g || typeof window.__game.setCamera !== 'function') return null;
    if (Math.hypot(g.focus.x - x, g.focus.z - z) > 120) return { lost: true }; // page reloaded (dev server HMR)
    const P = g.layers.people?.crowd;
    const near = g.layers.traffic?.busesNear?.(x, z, 90) || [];
    const st = near.filter((b) => b.stopped && b.doorsOpen && b.doors?.length);
    return { n: near.length, st: st.map((b) => ({ x: b.x, z: b.z, h: b.heading, line: b.line, to: b.to, doors: b.doors })), counts: P?.counts && { ...P.counts } };
  }, [x0, z0]);
  if (!r) { await page.waitForTimeout(3000); continue; }
  if (r.lost) { framed = null; await look(); await page.waitForTimeout(4000); continue; }
  const s = Math.round((Date.now() - t0) / 1000);
  if (r.st.length) {
    const b = r.st[0], d = b.doors[0], d0 = b.doors[0];
    // kerb side: from the bus centre line toward the doors
    const fx = Math.sin(b.h), fz = -Math.cos(b.h);
    const sx = d.x - b.x, sz = d.z - b.z, side = sx * -fz + sz * fx >= 0 ? 1 : -1;
    const nx = -fz * side, nz = fx * side;
    if (!framed) {
      framed = b;
      // frame from ahead of the bus on the kerb side, looking back along it at the doors and the pavement
      console.log('bus at', Math.round(b.x), Math.round(b.z), 'heading', b.h.toFixed(2), 'doors', JSON.stringify(b.doors.map((q) => [Math.round(q.x), Math.round(q.z)])));
      await page.evaluate(([cx, cz, tx, tz]) => { const g = window.__game, h = g.ctx.heightfield.getHeight(tx, tz); g.setCamera(cx, h + 3.6, cz, tx, h + 0.9, tz); const cam = g.ctx.camera; cam.fov = 48; cam.updateProjectionMatrix(); },
        [d0.x + fx * 7.5 + nx * 0.4, d0.z + fz * 7.5 + nz * 0.4, d0.x - fx * 4 + nx * 1.3, d0.z - fz * 4 + nz * 1.3]);
    }
    await page.waitForTimeout(900);
    if (shots % 2 === 1) { // second framing: on the pavement behind the rear door, eye level, looking along the bus
      const dr = b.doors[b.doors.length - 1];
      await page.evaluate(([cx, cz, tx, tz]) => { const g = window.__game, h = g.ctx.heightfield.getHeight(cx, cz); g.setCamera(cx, h + 1.9, cz, tx, h + 1.2, tz); const cam = g.ctx.camera; cam.fov = 55; cam.updateProjectionMatrix(); },
        [dr.x + nx * 2.4 - fx * 6, dr.z + nz * 2.4 - fz * 6, d0.x + nx * 1.0, d0.z + nz * 1.0]);
      await page.waitForTimeout(300);
    } else if (shots > 0) {
      await page.evaluate(([cx, cz, tx, tz]) => { const g = window.__game, h = g.ctx.heightfield.getHeight(tx, tz); g.setCamera(cx, h + 3.6, cz, tx, h + 0.9, tz); const cam = g.ctx.camera; cam.fov = 48; cam.updateProjectionMatrix(); },
        [d0.x + fx * 7.5 + nx * 0.4, d0.z + fz * 7.5 + nz * 0.4, d0.x - fx * 4 + nx * 1.3, d0.z - fz * 4 + nz * 1.3]);
      await page.waitForTimeout(300);
    }
    const c2 = await page.evaluate(() => ({ ...window.__game.ctx.layers.people.crowd.counts, spots: window.__game.ctx.layers.people.crowd.net.anchors.n }));
    const bp = await page.evaluate(() => { const c = window.__game.ctx.layers.people.crowd, o = []; for (let i = 0; i < c.n; i++) if (c.active[i] && c.mode[i] === 4) o.push([Math.round(c.x[i]), Math.round(c.z[i])]); return o; });
    console.log('boarders abs', JSON.stringify(bp).slice(0, 400), 'door rel', Math.round(d.x - (d.x + nx * 3.4 - fx * 12)), Math.round(d.z - (d.z + nz * 3.4 - fz * 12)));
    await page.screenshot({ path: `reports/people/board-${NAME}-${shots++}.png` });
    console.log(s, 'bus', b.line, '→', b.to, 'doors', b.doors.length, JSON.stringify({ boarding: c2.boarding, boarded: c2.boarded, alighted: c2.alighted, learned: c2.learnedSpots, standing: c2.standing }));
  } else {
    if (framed) { // bus gone: look away so the learned waiting spots can fill out of view, then come back
      framed = null;
      await page.evaluate(([x, z]) => { const h = window.__game.ctx.heightfield.getHeight(x, z); window.__game.setCamera(x + 25, h + 9, z + 25, x + 60, h + 6, z + 60); }, [x0, z0]);
      await page.waitForTimeout(20000);
      await look();
    }
    if (s % 20 < 3) console.log(s, 'buses near', r.n, JSON.stringify({ boarding: r.counts?.boarding, boarded: r.counts?.boarded, alighted: r.counts?.alighted, standing: r.counts?.standing }));
    await page.waitForTimeout(2000);
  }
  } catch (err) { framed = null; console.log('reload?', String(err).slice(0, 80)); await page.waitForTimeout(4000); }
}
await browser.close();
