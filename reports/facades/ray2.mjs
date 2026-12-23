import { chromium } from 'playwright';
const [x, z, h, ...pts] = process.argv.slice(2).map(Number);
const b = await chromium.launch({ args: ['--use-angle=metal', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
await p.goto('http://127.0.0.1:4303/?skipIntro&nohud' + (process.env.RAY_ALL ? '' : '&layers=sky,terrain,buildings'));
await p.waitForFunction(() => window.__game?.ready === true, null, { timeout: 240000 });
await p.evaluate(([x, z, h]) => window.__game.teleport(x, z, h), [x, z, h]);
if (process.env.RAY_CAM) { const c = process.env.RAY_CAM.split(',').map(Number); await p.evaluate((c) => window.__game.setCamera(...c), c); }
await p.waitForTimeout(4000);
const res = await p.evaluate(([pts, cam]) => {
  const g = window.__game, ctx = g.ctx, T = ctx.THREE;
  if (cam) { ctx.camera.position.set(cam[0], cam[1], cam[2]); ctx.camera.lookAt(cam[3], cam[4], cam[5]); ctx.camera.updateMatrixWorld(); }
  const rc = new T.Raycaster(); const out = [];
  for (let k = 0; k < pts.length; k += 2) {
    rc.setFromCamera(new T.Vector2(pts[k] / 640 - 1, 1 - pts[k + 1] / 360), ctx.camera);
    const hit = rc.intersectObjects(ctx.scene.children, true).find((i) => i.object.visible && i.face && i.distance > 1.5);
    if (!hit) { out.push(null); continue; }
    const pos = hit.object.geometry.attributes.position, a = hit.face;
    const v = [a.a, a.b, a.c].map((i) => new T.Vector3().fromBufferAttribute(pos, i).applyMatrix4(hit.object.matrixWorld).toArray().map((q) => +q.toFixed(2)));
    const at = {}; for (const [k, A] of Object.entries(hit.object.geometry.attributes)) at[k] = [a.a, a.b, a.c].map((i) => Array.from({ length: A.itemSize }, (_, j) => +A.getComponent(i, j).toFixed(3))); out.push({ at, name: hit.object.name, faceIndex: hit.faceIndex, point: hit.point.toArray().map((q) => +q.toFixed(2)), v });
  }
  return out;
}, [pts, process.env.RAY_CAM ? process.env.RAY_CAM.split(',').map(Number) : null]);
const cam = await p.evaluate(() => window.__game.ctx.camera.position.toArray()); console.error("cam", cam); await p.screenshot({ path: "/tmp/ray2.png" });
console.log(JSON.stringify(res, null, 1));
await b.close();
