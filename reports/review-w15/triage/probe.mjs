// node probe.mjs '[{"n":"a","t":[x,z,h],"uv":[[0.5,0.8],...]}]'  -> what mesh is under these screen points (0..1, y down)
import { chromium } from 'playwright';
import fs from 'node:fs';
while (fs.existsSync('/tmp/gpu-bench.lock')) await new Promise((r) => setTimeout(r, 1000));
const Q = JSON.parse(process.argv[2]);
const b = await chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal', '--enable-webgl'] });
const p = await b.newPage({ viewport: { width: 1200, height: 675 } });
await p.goto('http://127.0.0.1:4300/?skipIntro&nohud');
await p.waitForFunction(() => window.__game?.ready === true, null, { timeout: 120000 });
await p.waitForTimeout(3000);
for (const q of Q) {
  if (q.t) await p.evaluate((t) => window.__game.teleport(...t), q.t);
  if (q.cam) await p.evaluate((t) => window.__game.setCamera(...t), q.cam);
  await p.waitForTimeout(1500);
  const r = await p.evaluate((uv) => {
    const { camera, scene } = window.__game.ctx;
    camera.updateMatrixWorld();
    // plain ray / triangle over visible meshes (no THREE in the page scope): use any mesh's own raycast
    const out = [];
    const V3 = camera.position.constructor;
    for (const [u, v] of uv) {
      const o = new V3().setFromMatrixPosition(camera.matrixWorld);
      const d = new V3(u * 2 - 1, 1 - v * 2, 0.5).unproject(camera).sub(o).normalize();
      const hits = [];
      const ray = { near: 0.5, far: 300, camera, params: { Mesh: {}, Line: { threshold: 0 }, LOD: {}, Points: { threshold: 0 }, Sprite: {} },
        ray: null };
      const R = window.__rayClass || (window.__rayClass = (() => { let c = null; scene.traverse((m) => { if (!c && m.isMesh && m.geometry?.boundingSphere) c = m; }); return null; })());
      scene.traverseVisible((m) => {
        if (!m.isMesh || m.isInstancedMesh || m.isSkinnedMesh || !m.geometry?.attributes?.position) return;
        const g = m.geometry, P = g.attributes.position, I = g.index;
        if (!g.boundingSphere) g.computeBoundingSphere();
        const c = g.boundingSphere.center.clone().applyMatrix4(m.matrixWorld), rr = g.boundingSphere.radius * 1.01;
        const oc = c.clone().sub(o), tca = oc.dot(d); if (oc.lengthSq() - tca * tca > rr * rr) return;
        const e = m.matrixWorld.clone().invert(), lo = o.clone().applyMatrix4(e), ld = o.clone().add(d).applyMatrix4(e).sub(lo);
        const n = I ? I.count : P.count; const dr = g.drawRange; const s = Math.max(0, dr.start), en = Math.min(n, dr.start + dr.count);
        let best = Infinity;
        for (let i = s; i + 2 < en; i += 3) {
          const a = I ? I.getX(i) : i, b2 = I ? I.getX(i + 1) : i + 1, c2 = I ? I.getX(i + 2) : i + 2;
          const ax = P.getX(a), ay = P.getY(a), az = P.getZ(a);
          const e1x = P.getX(b2) - ax, e1y = P.getY(b2) - ay, e1z = P.getZ(b2) - az, e2x = P.getX(c2) - ax, e2y = P.getY(c2) - ay, e2z = P.getZ(c2) - az;
          const px = ld.y * e2z - ld.z * e2y, py = ld.z * e2x - ld.x * e2z, pz = ld.x * e2y - ld.y * e2x;
          const det = e1x * px + e1y * py + e1z * pz; if (Math.abs(det) < 1e-9) continue;
          const tx = lo.x - ax, ty = lo.y - ay, tz = lo.z - az, uu = (tx * px + ty * py + tz * pz) / det; if (uu < 0 || uu > 1) continue;
          const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, vv = (ld.x * qx + ld.y * qy + ld.z * qz) / det; if (vv < 0 || uu + vv > 1) continue;
          const t = (e2x * qx + e2y * qy + e2z * qz) / det; if (t > 0.3 && t < best) best = t;
        }
        if (best < 400) hits.push([+best.toFixed(3), m.name || m.parent?.name || '?', m.material?.name || '', m.parent?.name || '']);
      });
      hits.sort((a, b) => a[0] - b[0]);
      const h = hits[0]; const pt = h && o.clone().add(d.multiplyScalar(h[0]));
      out.push({ uv: [u, v], at: pt && [pt.x, pt.y, pt.z].map((k) => +k.toFixed(2)), hits: hits.slice(0, 4) });
    }
    return out;
  }, q.uv).catch((e) => String(e));
  console.log(q.n); for (const l of [].concat(r)) console.log('  ', JSON.stringify(l));
}
await b.close();
