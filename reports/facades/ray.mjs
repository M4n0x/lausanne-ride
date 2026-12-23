import { chromium } from 'playwright';
const [x, z, h, ...pts] = process.argv.slice(2).map(Number);
const b = await chromium.launch({ args: ['--use-angle=metal', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
await p.goto('http://127.0.0.1:4303/?skipIntro&nohud&layers=sky,terrain,buildings');
await p.waitForFunction(() => window.__game?.ready === true, null, { timeout: 240000 });
await p.evaluate(([x, z, h]) => window.__game.teleport(x, z, h), [x, z, h]);
await p.waitForTimeout(4000);
const res = await p.evaluate((pts) => {
  const g = window.__game, ctx = g.ctx, T = ctx.THREE;
  const rc = new T.Raycaster(); const out = [];
  for (let k = 0; k < pts.length; k += 2) {
    rc.setFromCamera(new T.Vector2(pts[k] / 640 - 1, 1 - pts[k + 1] / 360), ctx.camera);
    const hit = rc.intersectObjects(ctx.scene.children, true).find((i) => i.object.visible && i.face);
    if (!hit) { out.push(null); continue; }
    const pos = hit.object.geometry.attributes.position, a = hit.face;
    const v = [a.a, a.b, a.c].map((i) => new T.Vector3().fromBufferAttribute(pos, i).applyMatrix4(hit.object.matrixWorld).toArray().map((q) => +q.toFixed(2)));
    out.push({ name: hit.object.name, faceIndex: hit.faceIndex, point: hit.point.toArray().map((q) => +q.toFixed(2)), v });
  }
  return out;
}, pts);
console.log(JSON.stringify(res, null, 1));
await b.close();
