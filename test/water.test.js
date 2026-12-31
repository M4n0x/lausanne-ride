// Water mask: real shoreline of the open lake; inland hollows at/below lake level stay dry.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadBinary, loadJSON } from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { loadWaterMask } from '../src/world/water/mask.js';
import { CONFIG } from '../src/core/config.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { registerColliders as registerQuays } from '../src/world/water/colliders.js';
import { registerColliders as registerRoads } from '../src/world/roads/colliders.js';
import { LIP, quayShape } from '../src/world/water/quay-shape.js';
import { quayEdges } from '../src/world/shore/layout.js';
import { registerColliders as registerShore } from '../src/world/shore/colliders.js';
import * as THREE from 'three';
import { nearPlaneAt } from '../src/world/water/reflection.js';
import { poolMaterial } from '../src/world/water/pool.js';

const assets = { loadBinary, loadJSON };
const mask = await loadWaterMask(assets);
const hf = await Heightfield.load();

/** Cells ≤ lakeLevel + 0.05 that are NOT 4-connected to the open lake (south grid edge). */
function findHollows() {
  const { cols, rows, data } = hf;
  const low = new Uint8Array(cols * rows);
  for (let k = 0; k < low.length; k++) low[k] = data[k] <= hf.lakeLevel + 0.05 ? 1 : 0;
  const seen = new Uint8Array(cols * rows);
  const stack = [];
  for (let i = 0; i < cols; i++) { const k = (rows - 1) * cols + i; if (low[k]) { seen[k] = 1; stack.push(k); } }
  while (stack.length) {
    const k = stack.pop(); const i = k % cols, j = (k - i) / cols;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = i + di, b = j + dj;
      if (a < 0 || b < 0 || a >= cols || b >= rows) continue;
      const n = b * cols + a;
      if (low[n] && !seen[n]) { seen[n] = 1; stack.push(n); }
    }
  }
  const out = [];
  for (let k = 0; k < low.length; k++) if (low[k] && !seen[k]) out.push({ x: hf.x0 + (k % cols) * hf.res, z: hf.z0 + Math.floor(k / cols) * hf.res });
  return out;
}

test('mask loads and matches the terrain grid', () => {
  assert.equal(mask.meta.lakeLevel.toFixed(2), CONFIG.lakeLevel.toFixed(2));
  assert.ok(mask.cols > 100 && mask.rows > 100);
  assert.equal(mask.data.length, mask.cols * mask.rows);
});

test('open lake is water, the city is not', () => {
  assert.ok(mask.isWater(0, 1400), 'open lake (0, 1400)');
  assert.ok(mask.isWater(0, 5000), 'far out in the lake (outside the grid, south)');
  assert.ok(mask.signedDistance(0, 1400) > 50);
  assert.ok(!mask.isWater(CONFIG.places.cathedral?.x ?? 61, CONFIG.places.cathedral?.z ?? -911), 'cathedral');
  assert.ok(!mask.isWater(0, 0), 'city centre');
});

test('inland hollows at/below lake level are not water', () => {
  const hollows = findHollows();
  assert.ok(hollows.length > 0, 'expected at least one inland hollow (Ouchy)');
  const ouchy = hollows.filter((p) => Math.hypot(p.x + 505, p.z - 818) < 40);
  assert.ok(ouchy.length > 20, 'the Ouchy hollow near the château');
  for (const p of hollows) assert.ok(!mask.isWater(p.x, p.z), `hollow cell (${p.x}, ${p.z}) must stay dry`);
});

test('every open-lake cell is water', () => {
  const hollow = new Set(findHollows().map((p) => `${p.x},${p.z}`));
  let bad = 0, n = 0;
  for (let j = 0; j < hf.rows; j += 3) for (let i = 0; i < hf.cols; i += 3) {
    const x = hf.x0 + i * hf.res, z = hf.z0 + j * hf.res;
    if (hf.heightAt(i, j) > hf.lakeLevel + 0.05) continue;
    if (hollow.has(`${x},${z}`)) continue; // checked above
    n++; if (!mask.isWater(x, z)) bad++;
  }
  assert.ok(n > 30000);
  assert.equal(bad, 0);
});

test('beyond the core: horizon-ring lake, continuous with the core shoreline', () => {
  assert.ok(mask.ring, 'ring mask loaded');
  assert.ok(mask.isWater(0, 4000), 'ring lake south of Ouchy');
  assert.ok(mask.isWater(-2000, 1500) && mask.isWater(2000, 1500), 'lake beside the core (Vidy / Pully)');
  assert.ok(!mask.isWater(-3000, -2000) && !mask.isWater(3000, -2000), 'land north of the lake in the ring');
  assert.ok(mask.isWater(0, 20000), 'beyond the ring: open water (far land covers it)');
  // the shoreline does not jump where the core grid meets the ring
  for (const [xa, xb] of [[-1245, -1255], [1245, 1255]]) {
    const shore = (x) => { let z = -1400; while (!mask.isWater(x, z)) z += 1; return z; };
    assert.ok(Math.abs(shore(xa) - shore(xb)) < 40, `shore continuity at x=${xa}/${xb}: ${shore(xa)} vs ${shore(xb)}`);
  }
});

test('quay walls: urban shore (Ouchy quays) is walled, tops sane', async () => {
  const q = mask.meta.quays;
  assert.ok(q && q.count > 500, 'quay segments');
  const rec = new Int16Array(await loadBinary(`water/${q.file}`));
  assert.equal(rec.length, q.count * 5);
  const near = (x, z, r) => {
    let n = 0;
    for (let k = 0; k < rec.length; k += 5) {
      const mx = (rec[k] + rec[k + 2]) * 0.025, mz = (rec[k + 1] + rec[k + 3]) * 0.025;
      if (Math.hypot(mx - x, mz - z) < r) n++;
    }
    return n;
  };
  assert.ok(near(-700, 830, 20) > 5, 'Quai d\'Ouchy, harbour side');   // (w19: its lake side, once asked for at -300,822, is stones: test/shore.test.js)
  assert.ok(near(-440, 838, 20) > 5, 'Vieux-Port');
  for (let k = 0; k < rec.length; k += 5) {
    const top = rec[k + 4] / 100;
    assert.ok(top >= 0.4 && top <= 6, `wall top ${top}`);
  }
});

test('wind fetch: harbour basins are sheltered, the open lake is not (Wave 6 calm harbours)', async () => {
  const f = mask.meta.fetch;
  assert.ok(f, 'meta.fetch');
  const data = new Uint8Array(await loadBinary(`water/${f.file}`));
  assert.equal(data.length, f.cols * f.rows);
  const at = (x, z) => data[Math.round((z - f.z0) / f.res) * f.cols + Math.round((x - f.x0) / f.res)] * f.unit;
  assert.ok(at(0, 1400) > 900, `open lake fetch ${at(0, 1400)}`);
  // Ouchy marina (behind the jetties west of the Château)
  assert.ok(at(-840, 820) > 0 && at(-840, 820) < 250, `marina fetch ${at(-840, 820)}`);
  // land is 0
  assert.equal(at(0, 0), 0);
});

test('reflection stand-in parses (CMR1: terrain grid + building blocks)', async () => {
  const THREE = await import('three');
  const { buildProxyGeometry } = await import('../src/world/water/reflection.js');
  const g = buildProxyGeometry(THREE, await loadBinary('water/reflect.bin.gz'), CONFIG.lakeLevel);
  const pos = g.getAttribute('position');
  assert.ok(pos.count > 100000, `vertices ${pos.count}`);
  assert.ok(g.index.count % 3 === 0 && g.index.count > pos.count);
  g.computeBoundingBox();
  assert.ok(g.boundingBox.min.y >= CONFIG.lakeLevel, 'nothing below the lake');
});

test('quays: isolated fragments shorter than 14 m are dropped, chains kept', async () => {
  const { dropFragments } = await import('../src/world/water/quays.js');
  // a 20 m chain (10 × 2 m) and a separate 4 m fragment, 0.05 m units
  const segs = [];
  for (let i = 0; i < 10; i++) segs.push(i * 40, 0, (i + 1) * 40, 0, 100);
  segs.push(1000, 1000, 1040, 1000, 100, 1040, 1000, 1080, 1000, 100);
  const { rec, n } = dropFragments(new Int16Array(segs));
  assert.equal(n, 10);
  assert.equal(rec[0], 0);
});

test('ripples: tileable field, rms slope 1 per axis, travelling downwind with short crests', async () => {
  const { buildRipples } = await import('../src/world/water/ripples.js');
  const n = 64, S = buildRipples(n);
  let uu = 0, vv = 0, mean = 0, inner = 0, wrap = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const o = (j * n + i) * 4;
    uu += S[o] ** 2; vv += S[o + 1] ** 2; mean += S[o];
    assert.ok(Math.abs(S[o + 2] - S[o] ** 2 - S[o + 1] ** 2) < 1e-3);
    const d = Math.abs(S[(j * n + ((i + 1) % n)) * 4] - S[o]);
    if (i === n - 1) wrap += d / n; else inner += d / (n * (n - 1));
  }
  uu /= n * n; vv /= n * n;
  assert.ok(Math.abs((uu + vv) / 2 - 1) < 1e-3);
  assert.ok(uu > vv && vv > 0.15 * uu, `along ${uu}, across ${vv}`);
  assert.ok(Math.abs(mean / (n * n)) < 1e-3);
  assert.ok(wrap < 2 * inner, 'no seam at the tile edge');
});

test('sea state: calm basins, open lake 1, shared by shader and boats', async () => {
  const { seaState, SEA } = await import('../src/world/water/ripples.js');
  assert.equal(seaState(0), SEA.calm);
  assert.equal(seaState(5000), 1);
  assert.ok(seaState(600) > seaState(300));
});

test('water and quay shaders: uniforms declared, one stone set that exists', async () => {
  const fs = await import('node:fs');
  const W = await import('../src/world/water/shader.js');
  const all = W.WATER_PARS + W.WATER_MAIN + W.WATER_COLOR + W.WATER_ROUGHNESS + W.WATER_LIGHT;
  for (const u of new Set(all.match(/\bu[A-Z]\w+/g))) assert.match(W.WATER_PARS, new RegExp(`uniform [^;]*\\b${u}\\b`), u);
  assert.ok(!/NaN|undefined/.test(all));
  const src = fs.readFileSync(new URL('../src/world/water/index.js', import.meta.url), 'utf8');
  for (const u of new Set(all.match(/\bu[A-Z]\w+/g))) assert.match(src, new RegExp(`\\b${u}:`), `${u} has a value`);
  const quays = fs.readFileSync(new URL('../src/world/water/quays.js', import.meta.url), 'utf8');
  const set = /loadPbrSet\(ctx, '([^']+)'/.exec(quays)[1];
  assert.equal(JSON.parse(fs.readFileSync(new URL(`../public/data/materials/${set}/source.json`, import.meta.url), 'utf8')).license, 'CC0-1.0');
});

test('mirror image: landmarks of Ouchy have no block in the stand-in and are drawn themselves', async () => {
  const THREE = await import('three');
  const { buildProxyGeometry, INCLUDE } = await import('../src/world/water/reflection.js');
  assert.ok(INCLUDE.includes('layer:hero-ouchy') && INCLUDE.includes('layer:clouds'));
  const g = buildProxyGeometry(THREE, await loadBinary('water/reflect.bin.gz'), CONFIG.lakeLevel);
  const p = g.attributes.position.array, n = g.attributes.normal.array;
  let walls = 0;
  for (let i = 0; i < p.length; i += 3) if (n[i + 1] === 0 && Math.hypot(p[i] + 515.6, p[i + 2] - 824.6) < 10) walls++;
  assert.equal(walls, 0, 'no wall inside the château');
});

test('quays: the bike rides on the drawn coping, not in it (w17, 9,900 m² were 5–100 cm under it)', async () => {
  const world = new CollisionWorld(hf);
  const { decks } = await registerQuays(world, { assets, heightfield: hf });
  const { rec, n, topAt, inlandAt } = quayShape(await loadBinary(`water/${mask.meta.quays.file}`), { lake: hf.lakeLevel, heightfield: hf, measured: mask.meta.quays.measured });
  const edges = quayEdges(await loadJSON('shore/shore.json'));                    // (w19: the harbours' edges as measured, in long straight pieces)
  assert.ok(decks > n + edges.length);
  let sunk = 0, tried = 0, own = 0;
  for (const { pts: P, stone } of edges) for (let i = 0; i + 1 < P.length; i++) {
    const a = P[i], b = P[i + 1], L = Math.hypot(b.x - a.x, b.z - a.z), nx = -(b.z - a.z) / L, nz = (b.x - a.x) / L;
    for (let s = 0.3; s < L - 0.3; s += 0.5) for (const d of [0.1, stone / 2, stone - 0.1]) {
      const y = a.y + ((b.y - a.y) * s) / L;
      own++;
      if (Math.abs(world.groundAt(a.x + ((b.x - a.x) * s) / L + nx * d, a.z + ((b.z - a.z) * s) / L + nz * d, y + 0.3).y - y) > 0.03) sunk++;
    }
  }
  assert.ok(own > 6000, `${own} places on edge stones`);
  for (let k = 0; k < n; k++) for (const inland of [0.3, 1.0, 1.6]) {   // m from the face, over the slab's 1.7
    const o = k * 5, a = [rec[o], rec[o + 1]], b = [rec[o + 2], rec[o + 3]], ia = inlandAt(...a), ib = inlandAt(...b);
    const x = (a[0] + b[0]) * 0.025 + ((ia[0] + ib[0]) / 2) * inland, z = (a[1] + b[1]) * 0.025 + ((ia[1] + ib[1]) / 2) * inland;
    if (Math.abs(topAt(...a) - topAt(...b)) > 0.3) continue;   // a coping that climbs a bank: its slab is twisted, up to 0.1 m
    const top = hf.lakeLevel + (topAt(...a) + topAt(...b)) / 2 + LIP;
    tried++;
    if (world.groundAt(x, z, top + 0.3).y < top - 0.05) sunk++;
  }
  assert.equal(sunk, 0);
  assert.ok(tried > n * 2.7, `${tried} places`);
});

test('landing stage 2 of Ouchy: a level deck over the lake along the whole footway 68906789 (w17)', async () => {
  const world = new CollisionWorld(hf);
  await registerRoads(world, { assets, heightfield: hf });
  const way = (await loadJSON('roads/roads.json')).ways.find((w) => w.id === 68906789);
  assert.ok(way, 'the footway is in the data');
  let over = 0;
  for (let i = 0; i + 3 < way.pts.length; i += 2) {
    const [ax, az, bx, bz] = way.pts.slice(i, i + 4), m = Math.ceil(Math.hypot(bx - ax, bz - az));
    for (let k = 0; k <= m; k++) {
      const x = ax + ((bx - ax) * k) / m, z = az + ((bz - az) * k) / m, y = world.groundAt(x, z, 374).y;
      assert.ok(Math.abs(y - 373.6) < 0.25, `${x.toFixed(1)}, ${z.toFixed(1)}: ${y.toFixed(2)}`);
      if (hf.getHeight(x, z) < hf.lakeLevel + 0.05) over++;
    }
  }
  assert.ok(over > 30, 'most of it stands in the lake');
});

test('quays: on a narrow mole the stone reaches from wall to wall, without notches beside the path (w19, Quai de la Nautique)', async () => {
  const world = new CollisionWorld(hf);
  await registerQuays(world, { assets, heightfield: hf });
  await registerShore(world, { assets, heightfield: hf });              // (w19: its concrete walk is measured and belongs to the shore)
  const p = (await loadJSON('roads/roads.json')).ways.find((w) => w.id === 32851947).pts;
  const ys = [];
  let bare = 0;
  for (let i = 8; i + 9 < p.length; i += 2) {                          // (its two ends join wider ground)
    const [ax, az, bx, bz] = p.slice(i, i + 4), L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L;
    for (let s = 0.5; s < L; s += 0.8) for (let t = -1; t <= 1; t += 0.5) {     // (laser of 2025: 2.5 m between the stone's edge and the wall; test/harbour.test.js looks at all of it)
      const x = ax + ux * s - uz * t, z = az + uz * s + ux * t, y = world.groundAt(x, z, 374).y;
      ys.push(y);
      if (y < hf.getHeight(x, z) + 0.01) bare++;                       // the 2 m ground, not the slab
    }
  }
  const all = ys.length, mid = ys.sort((a, b) => a - b)[all >> 1], off = ys.filter((y) => Math.abs(y - mid) > 0.1).length;
  assert.ok(Math.abs(mid - 373.3) < 0.2, `at ${mid.toFixed(2)}, the laser has 373.2`);
  assert.ok(all > 1000 && bare < 0.01 * all && off < 0.01 * all, `${bare} without stone, ${off} off its level, of ${all} places`);
});

test('mirror: the near plane lies on the water, for both directions of depth (w19: no second set of shaders)', () => {
  const lake = 372.13, surface = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(lake - 0.15));
  let seed = 7;
  const rnd = (a, b) => { seed = (seed * 16807) % 2147483647; return a + (seed / 2147483647) * (b - a); };
  for (const back of [true, false]) {
    let above = 0, below = 0;
    for (let k = 0; k < 40; k++) {
      const cam = new THREE.PerspectiveCamera(rnd(30, 80), rnd(0.6, 2.4), rnd(0.25, 40), 12000);
      cam._reversedDepth = back; cam.updateProjectionMatrix();
      const eye = new THREE.Vector3(rnd(-900, 900), lake - rnd(1, 300), rnd(900, 1400)); // under the water, looking up through it
      cam.position.copy(eye); cam.lookAt(eye.x + rnd(-1, 1), eye.y + rnd(0.05, 1.2), eye.z - 1); cam.updateMatrixWorld();
      const plain = cam.projectionMatrix.clone();
      nearPlaneAt(cam, surface);
      for (let i = 0; i < 300; i++) {
        const v = new THREE.Vector3(rnd(-1, 1), rnd(-1, 1), 0.5).unproject(Object.assign(cam.clone(), { projectionMatrixInverse: plain.clone().invert() }));
        const p = v.sub(eye).normalize().multiplyScalar(10 ** rnd(0, 3.9)).add(eye), q = new THREE.Vector4(p.x, p.y, p.z, 1).applyMatrix4(cam.matrixWorldInverse);
        const a = q.clone().applyMatrix4(plain), b = q.clone().applyMatrix4(cam.projectionMatrix), z = b.z / b.w;
        if (-q.z < cam.near || -q.z > cam.far) continue;
        assert.ok(Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs(a.w - b.w) < 1e-6 * (1 + Math.abs(a.w)), 'the picture itself does not move');
        const near = back ? 1 - z : z + 1, far = back ? z : 1 - z, h = surface.distanceToPoint(p); // both ≥ 0: drawn
        if (h > 0.01) { above++; assert.ok(near > 0 && far > -1e-5, `${h.toFixed(2)} m above the water is lost`); }
        if (h < -0.01) { below++; assert.ok(near < 0, `${(-h).toFixed(2)} m under the water is drawn`); }
        const further = q.clone().multiplyScalar(1.2); further.w = 1; // the same pixel, farther away
        const c = further.applyMatrix4(cam.projectionMatrix);
        if (h > 0.01) assert.ok(back ? c.z / c.w < z : c.z / c.w > z, 'farther is deeper');
      }
    }
    assert.ok(above > 2000 && below > 500, `${above} above, ${below} below`);
  }
});

test('basins: the sun lights the floor as the level floor it is, the ripples above it tilt only the mirror (w28: with the low sun a film of water looked like gravel)', () => {
  const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
  poolMaterial({ THREE }, { depth: 0.05 }).onBeforeCompile(sh);
  const level = /reflectedLight\.directDiffuse \*= ([^;]+);[^\n]*level/.exec(sh.fragmentShader)?.[1]; assert.ok(level, 'nothing evens the light on the floor out');
  // three has multiplied the light by nl = normal of the ripple · sun; up = the same for the floor
  const even = new Function('nl', 'up', 'clamp', 'max', 'min', `return ${level}`), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), sun = 13 * Math.PI / 180, up = Math.sin(sun);
  for (const slope of [-0.17, -0.1, -0.034, 0, 0.034, 0.1, 0.17]) {
    const nl = (up + slope * Math.cos(sun)) / Math.hypot(1, slope), lit = nl * even(nl, up, clamp, Math.max, Math.min); assert.ok(Math.abs(lit / up - 1) < 0.02, `a ripple of slope ${slope}: ${(lit / up).toFixed(2)} times the light of the level floor`);
  }
});
