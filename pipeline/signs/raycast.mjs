// Raycast the rendered buildings (+ heroes) in the running game (GAME_URL, default the dev server on :5283).
//
//   node pipeline/signs/raycast.mjs '[[x,y,z,dx,dy,dz], ...]'     -> [{hit, normal, heading, dist, object} | null]
//   node pipeline/signs/raycast.mjs --probe                        -> data-raw/signs/probe-res.json
//
// --probe reads data-raw/signs/probe-req.json ([key, x, y, z, nx, nz] per sign, written by build.py) and casts from
// 4 m in front of each sign back along -n at the sign's height. Result per key: where the rendered wall is along n
// relative to the sign origin (+ = in front of it), or absent when nothing is hit within 8 m. build.py then moves
// the signs onto the walls players actually see (upper floors over arcades, cornices, stone plinths...).
// Also used to anchor hotel names on walls the footprint file lacks (Beau-Rivage, Royal Savoy).
// Casts against the buildings and every hero layer (Wave 8 building replacement), with the camera over each 120 m
// cell so the heroes show their near models; hidden meshes (other LOD, shadow proxies) are ignored.
import fs from 'node:fs';
import { chromium } from 'playwright';

const probe = process.argv[2] === '--probe';
const REQ = 'data-raw/signs/probe-req.json';
const RES = 'data-raw/signs/probe-res.json';
let rays;
let keys = null, prev = {};
if (probe) {
  const req = JSON.parse(fs.readFileSync(REQ, 'utf8'));
  // incremental: only the rays without an answer yet (--all: every ray, after a change of the buildings / heroes)
  prev = !process.argv.includes('--all') && fs.existsSync(RES) ? JSON.parse(fs.readFileSync(RES, 'utf8')) : {};
  const todo = req.filter((r) => !(r[0] in prev));
  if (!todo.length) { console.log('probe: nothing new'); process.exit(0); }
  keys = todo.map((r) => r[0]);
  rays = todo.map(([, x, y, z, nx, nz]) => [x + 4 * nx, y, z + 4 * nz, -nx, 0, -nz]);
} else rays = JSON.parse(process.argv[2]);

const LAYERS = 'sky,terrain,buildings,heroes,hero-ouchy,hero-gare,hero-stfrancois,hero-palud,hero-flon,hero-lakeside';
const b = await chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal'] });
const open = async () => {
  const p = await b.newPage({ viewport: { width: 640, height: 360 } });
  // other agents edit files while this runs: keep Vite's HMR socket mocked so the page never reloads under us
  await p.routeWebSocket(/.*/, () => {});
  await p.goto(`${process.env.GAME_URL || 'http://127.0.0.1:5283'}/?skipIntro&nohud&keep&layers=${LAYERS}`); // keep: the geometry stays in memory
  await p.waitForFunction(() => window.__game?.ready && typeof window.__game.setCamera === "function", null, { timeout: 180000 });
  await p.evaluate(() => window.__game.setCamera(-350, 420, 600, -300, 390, 690));
  // wait until the building + hero meshes stop arriving
  const count = () => p.evaluate(() => {
    let c = 0;
    window.__game.ctx.scene.children.forEach((g) => { if (/^layer:(buildings|hero)/.test(g.name)) g.traverse((o) => { if (o.isMesh) c++; }); });
    return c;
  });
  let last = -1;
  for (let k = 0; k < 40; k++) {
    await new Promise((r) => setTimeout(r, 1500));
    const n = await count();
    if (n === last && n > 0) break;
    last = n;
  }
  return p;
};
// The hero layers switch between a near and a far model by camera distance: cast per 120 m cell with the camera
// above that cell, against the meshes visible then (no hidden LODs, no shadow-only proxies).
const cells = new Map();
rays.forEach((r, i) => {
  const k = `${Math.floor(r[0] / 120)},${Math.floor(r[2] / 120)}`;
  if (!cells.has(k)) cells.set(k, []);
  cells.get(k).push(i);
});
const out = new Array(rays.length).fill(null);
let late = 0;         // rays that hit something only in a later round
const queue = [...cells.values()];
const work = async () => { const p = await open(); for (let idx = queue.shift(); idx; idx = queue.shift()) {
  const cx = idx.reduce((a, i) => a + rays[i][0], 0) / idx.length, cz = idx.reduce((a, i) => a + rays[i][2], 0) / idx.length;
  const cy = idx.reduce((a, i) => a + rays[i][1], 0) / idx.length;
  await p.evaluate(([x, y, z]) => window.__game.setCamera(x + 8, y + 25, z + 8, x, y, z), [cx, cy, cz]);
  // The layers show and hide their pieces once per frame. On a busy computer no frame was drawn in the 450 ms this used to wait: a cell was then
  // cast against the last cell's houses, and 220 signs lost their wall (w19). So: four frames, and what hits nothing is cast again later.
  const frames = (n, ms) => p.evaluate(([k, t]) => new Promise((done) => { const t0 = performance.now(), f = () => (--k > 0 || performance.now() - t0 < t ? requestAnimationFrame(f) : done()); requestAnimationFrame(f); }), [n, ms]);
  await frames(4, 300);
  const cast = (some) => p.evaluate(({ sub, far }) => {
    const { THREE, scene } = window.__game.ctx;
    const shown = (o) => { for (let q = o; q; q = q.parent) if (!q.visible) return false; return true; };
    const meshes = [];
    for (const g of scene.children) {
      // the walls only (buildings:<chunk>): not the shopfront boxes / awnings / balconies drawn in front of them,
      // so the signs sit on the real wall plane even where those stick out (QA w9 oldtown-05)
      if (g.name === 'layer:buildings') g.traverse((o) => { if (o.isMesh && /^buildings:/.test(o.name) && !o.isInstancedMesh && o.geometry?.index && shown(o)) meshes.push(o); });
      else if (/^layer:hero/.test(g.name)) g.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && !/shadow|proxy|caster/.test(o.name) && shown(o)) meshes.push(o); });
    }
    const gone = meshes.find((m) => !m.geometry.attributes.position.array.length);
    if (gone) throw new Error(`${gone.name}: its geometry was freed, no ray can hit it (core/release.js, ?keep)`);
    // bounds can be stale when a layer fills its geometry after creating the mesh: recompute once per geometry
    const fresh = (window.__signsFresh ??= new WeakSet());
    for (const m of meshes) if (!fresh.has(m.geometry)) { m.geometry.computeBoundingSphere(); m.geometry.computeBoundingBox(); fresh.add(m.geometry); }
    const rc = new THREE.Raycaster();
    rc.far = far;
    // near hero models live on the camera's extra render layers (SHADOW_NEAR_LAYER), not layer 0: test what the camera draws
    rc.layers.mask = window.__game.ctx.camera?.layers.mask ?? 0xffffffff;
    const o = new THREE.Vector3(), d = new THREE.Vector3();
    return sub.map(([x, y, z, dx, dy, dz]) => {
      rc.set(o.set(x, y, z), d.set(dx, dy, dz).normalize());
      const h = rc.intersectObjects(meshes, false)[0];
      if (!h) return null;
      const n = h.face ? h.face.normal.clone().transformDirection(h.object.matrixWorld) : new THREE.Vector3();
      if (n.dot(rc.ray.direction) > 0) n.negate();
      let lay = h.object; while (lay.parent && !/^layer:/.test(lay.name)) lay = lay.parent;
      return { hit: h.point.toArray().map((v) => +v.toFixed(2)), normal: n.toArray().map((v) => +v.toFixed(3)),
        heading: +Math.atan2(n.x, -n.z).toFixed(3), dist: +h.distance.toFixed(3), object: h.object.name, layer: lay.name };
    });
  }, { sub: some.map((i) => rays[i]), far: probe ? 8 : 200 });
  let open_ = idx;
  for (let round = 0; round < 3 && open_.length; round++) {
    if (round) await frames(8, 600);
    const res = await cast(open_);
    open_.forEach((i, k) => { if (res[k]) { out[i] = res[k]; if (round) late++; } });
    open_ = open_.filter((i) => !out[i]);
  }
} };
await Promise.all(Array.from({ length: Math.min(4, Math.ceil(cells.size / 8)) }, work));
await b.close();
if (probe) {
  const res = { ...prev };
  let hits = 0;
  out.forEach((h, i) => {
    // only walls (near-vertical faces) count
    if (h && Math.abs(h.normal[1]) < 0.3) { res[keys[i]] = +(4 - h.dist).toFixed(3); hits++; }
    else res[keys[i]] = null;                    // probed, nothing there: build.py drops what would float
  });
  // (w16) most signs hang on a wall: a run without hits measured something else, and build.py would drop the signs
  const found = Object.values(res).filter(Number.isFinite).length / Object.keys(res).length;
  if (!(found > 0.6)) throw new Error(`probe: a wall behind only ${(100 * found).toFixed(0)} % of the points, nothing written`);
  // (w19) one ray per sign, at its middle: about 2 of 100 find nothing, signs over a gap between two houses
  const mid = Object.keys(res).filter((k) => !/[@#]/.test(k)), none = mid.filter((k) => res[k] === null).length / Math.max(mid.length, 1);
  if (none > 0.05) throw new Error(`probe: no wall behind ${(100 * none).toFixed(1)} % of the signs, nothing written`);
  fs.writeFileSync(RES, JSON.stringify(res));
  console.log(`probe: ${hits} / ${rays.length} hits (${late} of them in a later round), no wall behind ${(100 * none).toFixed(1)} % of the signs -> ${RES}`);
} else console.log(JSON.stringify(out));
