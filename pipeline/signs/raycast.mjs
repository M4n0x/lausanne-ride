// Raycast the rendered buildings (+ heroes) in the running game (dev server on :5283).
//
//   node pipeline/signs/raycast.mjs '[[x,y,z,dx,dy,dz], ...]'     -> [{hit, normal, heading, dist, object} | null]
//   node pipeline/signs/raycast.mjs --probe                        -> data-raw/signs/probe-res.json
//
// --probe reads data-raw/signs/probe-req.json ([key, x, y, z, nx, nz] per sign, written by build.py) and casts from
// 4 m in front of each sign back along -n at the sign's height. Result per key: where the rendered wall is along n
// relative to the sign origin (+ = in front of it), or absent when nothing is hit within 8 m. build.py then moves
// the signs onto the walls players actually see (upper floors over arcades, cornices, stone plinths...).
// Also used to anchor hotel names on walls the footprint file lacks (Beau-Rivage, Royal Savoy).
import fs from 'node:fs';
import { chromium } from 'playwright';

const probe = process.argv[2] === '--probe';
const REQ = 'data-raw/signs/probe-req.json';
const RES = 'data-raw/signs/probe-res.json';
let rays;
let keys = null;
if (probe) {
  const req = JSON.parse(fs.readFileSync(REQ, 'utf8'));
  keys = req.map((r) => r[0]);
  rays = req.map(([, x, y, z, nx, nz]) => [x + 4 * nx, y, z + 4 * nz, -nx, 0, -nz]);
} else rays = JSON.parse(process.argv[2]);

const b = await chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal'] });
const p = await b.newPage({ viewport: { width: 640, height: 360 } });
await p.goto('http://127.0.0.1:5283/?skipIntro&nohud&layers=sky,terrain,buildings,heroes');
await p.waitForFunction(() => window.__game?.ready, null, { timeout: 120000 });
await p.evaluate(() => window.__game.setCamera(-350, 420, 600, -300, 390, 690));
// wait until the building meshes stop arriving
let last = -1;
for (let k = 0; k < 30; k++) {
  await new Promise((r) => setTimeout(r, 1000));
  const n = await p.evaluate(() => { let c = 0; window.__game.ctx.scene.getObjectByName('layer:buildings')?.traverse((o) => { if (o.isMesh) c++; }); return c; });
  if (n === last && n > 0) break;
  last = n;
}
const out = await p.evaluate(async ({ rays, far }) => {
  const { THREE, scene } = window.__game.ctx;
  const meshes = [];
  scene.getObjectByName('layer:buildings')?.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && o.geometry?.index) meshes.push(o); });
  scene.getObjectByName('layer:heroes')?.traverse((o) => { if (o.isMesh && !o.isInstancedMesh) meshes.push(o); });
  const rc = new THREE.Raycaster();
  rc.far = far;
  const o = new THREE.Vector3(), d = new THREE.Vector3();
  return rays.map(([x, y, z, dx, dy, dz]) => {
    rc.set(o.set(x, y, z), d.set(dx, dy, dz).normalize());
    const h = rc.intersectObjects(meshes, false)[0];
    if (!h) return null;
    const n = h.face ? h.face.normal.clone().transformDirection(h.object.matrixWorld) : new THREE.Vector3();
    if (n.dot(rc.ray.direction) > 0) n.negate();
    return { hit: h.point.toArray().map((v) => +v.toFixed(2)), normal: n.toArray().map((v) => +v.toFixed(3)),
      heading: +Math.atan2(n.x, -n.z).toFixed(3), dist: +h.distance.toFixed(3), object: h.object.name };
  });
}, { rays, far: probe ? 8 : 200 });
await b.close();
if (probe) {
  const res = {};
  let hits = 0;
  out.forEach((h, i) => {
    // only walls (near-vertical faces) count
    if (h && Math.abs(h.normal[1]) < 0.3) { res[keys[i]] = +(4 - h.dist).toFixed(3); hits++; }
  });
  fs.writeFileSync(RES, JSON.stringify(res));
  console.log(`probe: ${hits} / ${rays.length} hits -> ${RES}`);
} else console.log(JSON.stringify(out));
