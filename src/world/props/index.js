// Props layer: street furniture, fountains, shelters, signs, terraces, walls and railings.
// 7 draw calls (incl. signal lenses and the lettering atlas): a BatchedMesh with every opaque model (near / far geometry per instance), the merged
// wall and railing strips (same material) and the shelter glass.
import * as THREE from 'three';
import { parseProps, PROPS_FILE } from './format.js';
import * as G from './geometry.js';
import { createMaterial } from './material.js';
import { buildWalls, buildFences } from './strips.js';
import { createSignals } from './signals.js';
import { createText } from './text.js';
import { PARK, parkPoint } from './parks.js';
import { FOUNTAIN_JETS } from './fountain-models.js';
import { CITY, shelterAt, shelterFloor, shelterGlass, shelterParts } from './shelter-plan.js';
import { SHELTER_MODELS } from './shelter-models.js';
import { createCountdown } from './countdown.js';
import { poolMaterial, jetMesh, poolTick } from '../water/pool.js';
import { FLAG_MODE } from '../flags/geometry.js';
import { createFlagClusters } from '../flags/cloth.js';
import { slice } from '../../core/slice.js';
import { SHADOW_NEAR_LAYER } from '../sky/math.js';

const CHUNK = 125;
const RADIUS = CHUNK * 0.75;
// big things cast into every shadow cascade; everything else only into the near ones
const BIG = new Set(['lampTall', 'mast', ...Object.keys(SHELTER_MODELS), 'lowPool', 'trough', 'recycling', 'flagWhite', 'flagRed', 'table1', 'table2', 'table3']);
for (const [k, m] of Object.entries(PARK)) if (m.big) BIG.add(k);
const NEAR = 38; // m, detailed geometry inside this distance
const FAR = { mast: 700, lampTall: 420, lampStreet: 340, lampHeritage: 300, lampBowl: 340, lanternWall: 140, bench: 170, bin: 90, bollard: 90, refugePost: 220, planter: 150, trough: 200, signal: 220, signCrossing: 180, signGiveWay: 180, stopPole: 220, pedHead: 180, postbox: 110, recycling: 180, ticketMachine: 140, meter: 90, hydrant: 90, signOnly: 180, graniteBlock: 120, flagWhite: 600, flagRed: 600, table: 220, rack: 130, poolTrough: 200, lowPool: 600, poolLow: 600 };
for (const [k, [water]] of Object.entries(G.POOLS)) FAR[water] ??= PARK[k].far;

/** [model, x, y, z, heading, scaleXZ or [x, y, z], normal of the ground for flat things] for every instance. */
const square = (r) => [[-r, -r], [r, -r], [-r, r], [r, r]];
// benches stand at their centre with posts reaching 0.35 m below (level seat on a gentle slope; the pipeline drops steeper spots), which is also where the people layer seats its sitters
const FEET = { bin: square(0.2), planter: square(0.35), table: square(0.4), recycling: square(0.6), trough: square(0.5) };

export function placements(data, ground) {
  const out = [];
  const put = (model, it, dy = -0.03, scale = 1) => out.push([model, it.x, seat(model, it) + dy, it.z, it.heading || 0, scale]);
  // on a slope, furniture sits on its lowest foot instead of hovering over it
  const seat = (model, it) => {
    let y = ground(it.x, it.z);
    const feet = FEET[model.startsWith('table') ? 'table' : model];
    if (!feet) return y;
    const c = Math.cos(it.heading || 0), s = Math.sin(it.heading || 0);
    for (const [u, v] of feet) y = Math.min(y, ground(it.x + u * c - v * s, it.z + u * s + v * c) + 0.02);
    return y;
  };
  data.lamps.forEach((l, i) => put(['lampTall', 'lampStreet', 'lampHeritage', 'mast', 'lampBowl'][data.lampStyle[i]], l));
  for (const k of ['bench', 'planter', 'signal']) for (const it of data[{ bench: 'benches' }[k] ?? `${k}s`]) put(k, it);
  for (const s of data.shelters) {      // (as high over its floor as the laser has its roof; the ticket machine on the ground of its own place)
    const y = shelterFloor(s, ground);
    for (const [model, u, v, su, sv, own] of shelterParts(s)) { const [x, z] = shelterAt(s, u, v); out.push([model, x, own ? ground(x, z) - 0.03 : y, z, s.heading, [su, own ? 1 : s.h / CITY.high, sv]]); }
  }
  for (const it of data.bins) put(it.x > -770 && it.x < -250 && it.z > 640 && it.z < 1000 ? 'steelBin' : 'bin', it); // Ouchy has its own
  for (const it of data.bollards) put(it.x < -250 && it.z > 650 ? 'graniteBlock' : 'bollard', it);
  for (const it of data.refugeposts) put('refugePost', it);
  for (const it of data.lanterns) put('lanternWall', it, 0);
  for (const it of data.signs) put(it.kind ? 'signGiveWay' : 'signCrossing', it);
  for (const [model, list] of [['stopPole', data.stops], ['pedHead', data.peds], ['postbox', data.postboxes], ['recycling', data.recycling],
    ['ticketMachine', data.ticketm], ['meter', data.meters], ['hydrant', data.hydrants], ['signOnly', data.roadsigns]]) for (const it of list) put(model, it);
  for (const it of data.flags) put(it.red ? 'flagRed' : 'flagWhite', it);
  for (const it of data.tables) put(`table${it.umbrella}`, it, -0.01);
  for (const it of data.racks) put(`rack${it.variant}`, it, -0.01);
  for (const it of data.park) {
    const { s: [w, , d], flat, base, c: [q, more] } = PARK[it.kind];
    if (base) { out.push([it.kind, it.x, base, it.z, it.heading, [it.sx, it.sy, it.sz]]); continue; }
    const post = q?.length === 4 && !more && !q[0] && !q[1] ? q[2] : 0; // one post: only its foot counts, not what it carries
    const u = post || (w / 2) * 0.85, v = post || (d / 2) * 0.85;
    const [r, l, b, f] = [[u, 0], [-u, 0], [0, v], [0, -v]].map(([a, c]) => ground(...parkPoint(it, a, c)));
    const scale = [it.sx, it.sy, it.sz];
    if (flat) { // it lies on the slope: rise to the right and to the back
      const y = Math.max(ground(it.x, it.z), (r + l + b + f) / 4);
      out.push([it.kind, it.x, y + 0.012, it.z, it.heading, scale, [(r - l) / (2 * u * it.sx), (b - f) / (2 * v * it.sz)]]);
    } else if (it.kind === 'chessSet') out.push([it.kind, it.x, Math.max(ground(it.x, it.z), (r + l + b + f) / 4), it.z, it.heading, scale]);
    else out.push([it.kind, it.x, Math.min(ground(it.x, it.z), Math.min(r, l, b, f) + 0.12), it.z, it.heading, scale]); // the plinths and posts run on below
  }
  for (const f of data.fountains) {
    if (!f.style) put('trough', f, -0.02);
    if (f.style !== 3) continue; // (2, Fontaine de la Justice: drawn by the landmarks layer; 4 and more: each has its own model among the things of the parks, fountains.js)
    let y = ground(f.x, f.z);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) y = Math.max(y, Math.min(y + 0.3, ground(f.x + dx * f.r, f.z + dz * f.r)));
    out.push(['lowPool', f.x, y, f.z, 0, f.r]);
  }
  return out;
}

/** The froth in the fountain that stands there (its places in the model: fountain-models.js), for jetMesh. */
export function jetsOf([model, x, y, z, heading]) {
  const c = Math.cos(heading), s = Math.sin(heading);
  return (FOUNTAIN_JETS[model] ?? []).map(({ at: [u, h, v], ring, ...jet }) => ({ ...jet, x: x + u * c - v * s, y: y + h, z: z + u * s + v * c, ...(ring === undefined ? {} : { ring: y + ring }) }));
}

/** One mesh of all upright panes of the shelters. */
export function glassGeometry(shelters, ground) {
  const pos = [], nor = [];
  for (const s of shelters) {
    const y = shelterFloor(s, ground);
    for (const [u0, v0, u1, v1, a, b] of shelterGlass(s)) {
      const [p, q] = [shelterAt(s, u0, v0), shelterAt(s, u1, v1)], l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = [(p[1] - q[1]) / l, 0, (q[0] - p[0]) / l];
      for (const [[x, z], h] of [[p, a], [q, a], [q, b], [p, a], [q, b], [p, b]]) { pos.push(x, y + h, z); nor.push(...n); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.computeBoundingSphere();
  return g;
}

async function createBatch(name, items, material) {
  const geos = new Map(); // model -> [near, far]
  let n = 0;
  for (const [model] of items) {
    if (geos.has(model)) continue;
    if (n++ % 24 === 23) await slice(); // (each wait stands in line behind every other layer)
    geos.set(model, [G.buildModel(model, true), G.buildModel(model, false)]);
  }
  let verts = 0;
  for (const pair of geos.values()) for (const g of pair) verts += g.attributes.position.count;
  const mesh = new THREE.BatchedMesh(items.length, verts, verts * 2, material);
  mesh.name = `props:${name}`;
  mesh.sortObjects = false;
  mesh.perObjectFrustumCulled = true;
  const ids = new Map([...geos].map(([model, pair]) => [model, pair.map((g) => { const id = mesh.addGeometry(g); g.dispose(); return id; })]));
  const o = new THREE.Object3D(), colour = new THREE.Color(), tilt = new THREE.Quaternion(), up = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  const list = items.map(([model, x, y, z, heading, scale, slope], i) => {
    const id = mesh.addInstance(ids.get(model)[1]);
    o.position.set(x, y, z);
    o.rotation.set(0, -heading, 0);
    if (slope) o.quaternion.multiply(tilt.setFromUnitVectors(UP, up.set(-slope[0], 1, -slope[1]).normalize()));
    if (Array.isArray(scale)) o.scale.set(...scale); else o.scale.set(scale, 1, scale);
    o.updateMatrix();
    mesh.setMatrixAt(id, o.matrix);
    mesh.setColorAt(id, colour.setScalar(0.9 + (((i * 2654435761) >>> 8) % 1000) / 5000)); // weathering
    mesh.setVisibleAt(id, false);
    return { id, x, y, z, far: PARK[model]?.far ?? FAR[model] ?? (SHELTER_MODELS[model] ? 460 : FAR[model.replace(/\d$/, '')]), geo: ids.get(model), lod: 1, on: false };
  });
  return {
    mesh,
    count: list.length,
    update(cp) {
      for (const it of list) {
        const d = Math.hypot(it.x - cp.x, it.y - cp.y, it.z - cp.z);
        const on = d < it.far, lod = d < NEAR ? 0 : 1;
        if (on !== it.on) mesh.setVisibleAt(it.id, (it.on = on));
        if (on && lod !== it.lod) mesh.setGeometryIdAt(it.id, it.geo[(it.lod = lod)]);
      }
    },
  };
}

function merged(name, chunks, material, maxDist, maxVerts) {
  let total = 0;
  for (const c of chunks.values()) total += c.pos.length / 3;
  const cap = Math.max(3, Math.min(total, maxVerts));
  const geo = new THREE.BufferGeometry();
  const ATTRS = [['position', 'pos', 3], ['normal', 'nor', 3], ['color', 'col', 3], ['uv', 'uv', 2], ['surf', 'surf', 4]];
  for (const [attr, key, size] of ATTRS) {
    const a = new THREE.BufferAttribute(new Float32Array(cap * size), size);
    a.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute(attr, a);
    for (const c of chunks.values()) if (Array.isArray(c[key])) c[key] = new Float32Array(c[key]);
  }
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = `props:${name}`;
  mesh.frustumCulled = false;
  return {
    mesh,
    gather(visible) {
      let n = 0;
      for (const c of visible(chunks, maxDist)) {
        const count = c.pos.length / 3;
        if (n + count > cap) break;
        for (const [attr, key, size] of ATTRS) geo.attributes[attr].array.set(c[key], n * size);
        n += count;
      }
      geo.setDrawRange(0, n);
      mesh.visible = n > 0;
      for (const a of Object.values(geo.attributes)) { // upload what is drawn, not the whole capacity
        a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = n > 0;
      }
    },
  };
}

/** Extract animated cloth-flag specs from prop placements (Ouchy banners, Place du Port cubes, Olympic flag masts). */
export function propFlagSpecs(items) {
  const out = [];
  for (const [model, x, y, z, heading, scale] of items) {
    const sx = Array.isArray(scale) ? scale[0] : scale;
    const sy = Array.isArray(scale) ? scale[1] : 1;
    const c = Math.cos(heading), s = Math.sin(heading);
    if (model === 'bannerRed' || model === 'bannerBlue') {
      out.push({
        anchor: [x + 0.08 * sx * c, y + 8.75 * sy, z + 0.08 * sx * s],
        fly: [c, 0, s], down: [0, -1, 0],
        width: 0.84 * sx, height: 5.2 * sy,
        mastGap: 0.08 * sx, poleRadius: 0.052 * sx,
        pattern: model, mode: FLAG_MODE.BANNER, far: 600,
      });
    } else if (model === 'flagCube') {
      out.push({
        anchor: [x + 0.06 * sx * c, y + 7.40 * sy, z + 0.06 * sx * s],
        fly: [c, 0, s], down: [0, -1, 0],
        width: 0.88 * sx, height: 4.0 * sy,
        mastGap: 0.06 * sx, poleRadius: 0.042 * sx,
        pattern: 'cubeBlue', mode: FLAG_MODE.BANNER, far: 420,
      });
    } else if (model === 'flagMast') {
      out.push({
        anchor: [x, y + 8.42 * sy, z],
        width: 1.86 * sx, height: 1.24 * sy, // official 3:2 Olympic flag ratio
        pattern: 'ioc', mode: FLAG_MODE.HOIST, offset: 0.055 * sx, far: 500,
      });
    } else if (model === 'flagWhite' || model === 'flagRed') {
      out.push({
        anchor: [x + 0.05 * sx * c, y + 8.34 * sy, z + 0.05 * sx * s],
        fly: [c, 0, s], down: [0, -1, 0],
        width: 0.78 * sx, height: 4.0 * sy,
        mastGap: 0.05 * sx, poleRadius: 0.036 * sx,
        pattern: model === 'flagRed' ? 'wine' : 'white', mode: FLAG_MODE.BANNER, far: 600,
      });
    }
  }
  return out;
}

export default {
  name: 'props',
  async load(ctx) {
    const data = parseProps(await ctx.assets.loadJSON(PROPS_FILE));
    const ground = (x, z) => ctx.heightfield.getHeight(x, z);
    const { material, loadTextures, dispose: disposeMaterial } = createMaterial();
    const glass = new THREE.MeshPhysicalMaterial({ color: 0x5d7072, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.2, depthWrite: false, envMapIntensity: 0.9, side: THREE.DoubleSide });

    const items = placements(data, ground);
    const batch = await createBatch('batch', items.filter(([m]) => BIG.has(m)), material);
    const small = await createBatch('batch-small', items.filter(([m]) => !BIG.has(m)), material);
    // the water of fountains and troughs, and the jets of the large ones
    const fountains = items.filter(([m]) => G.POOLS[m]), poolMat = poolMaterial(ctx, { name: 'props:pool', depth: 0.42 });
    const pools = await createBatch('pools', fountains.map(([m, ...at]) => [G.POOLS[m][0], ...at]), poolMat);
    const jets = jetMesh(ctx, fountains.flatMap(jetsOf));
    const walls = merged('walls', buildWalls(data.walls, ground), material, 450, 150000);
    const fences = merged('fences', buildFences(data.fences, ground), material, 200, 120000);

    const pane = new THREE.Mesh(glassGeometry(data.shelters, ground), glass);      // the clear glass of the shelters, seen from both sides, hidden with distance
    pane.name = 'props:glass';

    const signals = createSignals(data, ground);
    const lettering = createText(data, ground);
    const clocks = items.filter(([m]) => m === 'countdownClock').map(([, x, y, z, heading]) => createCountdown({ x, z, heading }, y));
    const flagSpecs = propFlagSpecs(items);
    const flags = flagSpecs.length ? createFlagClusters(THREE, flagSpecs, { name: 'props:flags', shadows: !!ctx.quality?.shadows }) : null;

    const root = new THREE.Group();
    root.name = 'layer:props';
    const shadows = !!ctx.quality?.shadows;
    for (const mesh of [batch.mesh, small.mesh, walls.mesh, fences.mesh]) {
      mesh.castShadow = shadows;
      mesh.receiveShadow = shadows;
      root.add(mesh);
    }
    pools.mesh.receiveShadow = shadows;
    root.add(pane, signals.mesh, lettering.mesh, pools.mesh, jets, ...clocks.map((q) => q.object3D));
    if (flags) root.add(flags.group);
    ctx.scene.add(root);

    const frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), sphere = new THREE.Sphere();
    const lastPos = new THREE.Vector3(Infinity, 0, 0), lastQuat = new THREE.Quaternion();
    let lastFov = 0, lastAspect = 0, textures = null;

    function refresh(camera) {
      // the chase camera eases its field of view with the speed: only a real change (> 1.5°, inside the 40 m margin
      // of the chunk test) rebuilds, or every riding frame re-uploads all walls and fences (8 MB)
      const proj = Math.abs(camera.fov - lastFov) < 1.5 && camera.aspect === lastAspect;
      const moved = camera.position.distanceToSquared(lastPos) > 9;
      if (!moved && Math.abs(camera.quaternion.dot(lastQuat)) > 0.9995 && proj) return;
      const cp = camera.position;
      if (moved) { batch.update(cp); small.update(cp); pools.update(cp); }
      lastQuat.copy(camera.quaternion);
      lastFov = camera.fov;
      lastAspect = camera.aspect;
      if (moved) lastPos.copy(cp);
      camera.updateMatrixWorld();
      pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(pv);
      // nearest chunks first, so the vertex caps drop the farthest strips
      const visible = (chunks, maxDist) => {
        const out = [];
        for (const c of chunks.values()) {
          c.d = Math.hypot(c.x - cp.x, c.z - cp.z);
          if (c.d > maxDist + RADIUS || cp.y - (c.y ?? 0) > maxDist + 60) continue;
          sphere.center.set(c.x, c.y, c.z);
          sphere.radius = RADIUS + 40;
          if (c.d < 100 || frustum.intersectsSphere(sphere)) out.push(c);
        }
        return out.sort((a, b) => a.d - b.d);
      };
      walls.gather(visible);
      fences.gather(visible);
    }
    refresh(ctx.camera);

    return {
      data,
      count: batch.count + small.count,
      update(dt, c) {
        // the sky layer enables this layer on the camera; until then the mesh stays on layer 0
        const nearLayer = c.camera.layers.isEnabled(SHADOW_NEAR_LAYER);
        if (nearLayer) small.mesh.layers.set(SHADOW_NEAR_LAYER);
        if (!textures && c.state !== 'loading') textures = loadTextures().catch((e) => console.warn('[props] textures', e));
        pane.visible = c.camera.position.y - c.focus.y < 250;
        refresh(c.camera);
        signals.update(c.time);
        poolTick(c.time);
        if (flags) flags.update(dt, c.camera, c.time, !!c.quality?.shadows, nearLayer);
        lettering.mesh.visible = pane.visible;
        for (const q of clocks) q.update(c.camera);
      },
      dispose() {
        ctx.scene.remove(root);
        batch.mesh.dispose();
        small.mesh.dispose();
        for (const m of [walls.mesh, fences.mesh, pane]) m.geometry.dispose();
        pools.mesh.dispose(); poolMat.dispose(); jets.geometry.dispose(); jets.material.dispose();
        if (flags) flags.dispose();
        glass.dispose();
        signals.mesh.geometry.dispose();
        signals.mesh.material.dispose();
        lettering.dispose();
        for (const q of clocks) q.dispose();
        disposeMaterial();
      },
    };
  },
};
