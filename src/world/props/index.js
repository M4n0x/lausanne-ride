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
import { SHADOW_NEAR_LAYER } from '../sky/math.js';

const CHUNK = 125;
const RADIUS = CHUNK * 0.75;
// big things cast into every shadow cascade; everything else only into the near ones
const BIG = new Set(['lampTall', 'mast', 'shelter', 'fountain', 'bigBasin', 'trough', 'recycling', 'flagWhite', 'flagRed', 'table1', 'table2', 'table3']);
const NEAR = 38; // m, detailed geometry inside this distance
const FAR = { mast: 700, lampTall: 420, lampStreet: 340, lampHeritage: 300, lanternWall: 140, bench: 170, bin: 90, bollard: 90, planter: 150, trough: 200, fountain: 320, bigBasin: 600, shelter: 420, signal: 220, signCrossing: 180, signGiveWay: 180, stopPole: 220, pedHead: 180, postbox: 110, recycling: 180, ticketMachine: 140, meter: 90, hydrant: 90, signOnly: 180, graniteBlock: 120, flagWhite: 600, flagRed: 600, table: 220, rack: 130 };

/** [model, x, y, z, heading, scaleXZ] for every instance. */
const square = (r) => [[-r, -r], [r, -r], [-r, r], [r, r]];
// benches and shelters stand at their centre with posts reaching 0.35-0.4 m below (level seat / floor on a gentle
// slope; the pipeline drops steeper spots), which is also where the people layer seats its sitters
const FEET = { bin: square(0.2), planter: square(0.35), table: square(0.4), recycling: square(0.6), trough: square(0.5) };

function placements(data, ground) {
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
  data.lamps.forEach((l, i) => put(['lampTall', 'lampStreet', 'lampHeritage', 'mast'][data.lampStyle[i]], l));
  for (const k of ['bench', 'bin', 'planter', 'shelter', 'signal']) for (const it of data[{ bench: 'benches', bin: 'bins' }[k] ?? `${k}s`]) put(k, it);
  for (const it of data.bollards) put(it.x < -250 && it.z > 650 ? 'graniteBlock' : 'bollard', it);
  for (const it of data.lanterns) put('lanternWall', it, 0);
  for (const it of data.signs) put(it.kind ? 'signGiveWay' : 'signCrossing', it);
  for (const [model, list] of [['stopPole', data.stops], ['pedHead', data.peds], ['postbox', data.postboxes], ['recycling', data.recycling],
    ['ticketMachine', data.ticketm], ['meter', data.meters], ['hydrant', data.hydrants], ['signOnly', data.roadsigns]]) for (const it of list) put(model, it);
  for (const it of data.flags) put(it.red ? 'flagRed' : 'flagWhite', it);
  for (const it of data.tables) put(`table${it.umbrella}`, it, -0.01);
  for (const it of data.racks) put(`rack${it.variant}`, it, -0.01);
  for (const f of data.fountains) {
    if (f.style === 2) continue; // Fontaine de la Justice: drawn by the landmarks layer, collider stays here
    if (f.style === 0 && f.r < 0.9) { put('trough', f, -0.02); continue; }
    let y = ground(f.x, f.z);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) y = Math.max(y, Math.min(y + 0.3, ground(f.x + dx * f.r, f.z + dz * f.r)));
    out.push([['fountain', 'bigBasin'][f.style], f.x, y, f.z, 0, f.r]);
  }
  return out;
}

function createBatch(name, items, material) {
  const geos = new Map(); // model -> [near, far]
  for (const [model] of items) if (!geos.has(model)) geos.set(model, [G.buildModel(model, true), G.buildModel(model, false)]);
  let verts = 0;
  for (const pair of geos.values()) for (const g of pair) verts += g.attributes.position.count;
  const mesh = new THREE.BatchedMesh(items.length, verts, verts * 2, material);
  mesh.name = `props:${name}`;
  mesh.sortObjects = false;
  mesh.perObjectFrustumCulled = true;
  const ids = new Map([...geos].map(([model, pair]) => [model, pair.map((g) => { const id = mesh.addGeometry(g); g.dispose(); return id; })]));
  const o = new THREE.Object3D(), colour = new THREE.Color();
  const list = items.map(([model, x, y, z, heading, scale], i) => {
    const id = mesh.addInstance(ids.get(model)[1]);
    o.position.set(x, y, z);
    o.rotation.y = -heading;
    o.scale.set(scale, 1, scale);
    o.updateMatrix();
    mesh.setMatrixAt(id, o.matrix);
    mesh.setColorAt(id, colour.setScalar(0.9 + (((i * 2654435761) >>> 8) % 1000) / 5000)); // weathering
    mesh.setVisibleAt(id, false);
    return { id, x, y, z, far: FAR[model] ?? FAR[model.replace(/\d$/, '')], geo: ids.get(model), lod: 1, on: false };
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

export default {
  name: 'props',
  async load(ctx) {
    const data = parseProps(await ctx.assets.loadJSON(PROPS_FILE));
    const ground = (x, z) => ctx.heightfield.getHeight(x, z);
    const { material, loadTextures, dispose: disposeMaterial } = createMaterial();
    const glass = new THREE.MeshPhysicalMaterial({ color: 0xbfd6d8, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.22, depthWrite: false, envMapIntensity: 2 });

    const items = placements(data, ground);
    const batch = createBatch('batch', items.filter(([m]) => BIG.has(m)), material);
    const small = createBatch('batch-small', items.filter(([m]) => !BIG.has(m)), material);
    const walls = merged('walls', buildWalls(data.walls, ground), material, 450, 150000);
    const fences = merged('fences', buildFences(data.fences, ground), material, 200, 120000);

    // shelter glass: a small InstancedMesh, hidden with distance
    const pane = new THREE.InstancedMesh(G.shelterGlassGeometry(), glass, Math.max(1, data.shelters.length));
    pane.name = 'props:glass';
    const o = new THREE.Object3D();
    data.shelters.forEach((s, i) => {
      o.position.set(s.x, ground(s.x, s.z) - 0.03, s.z);
      o.rotation.y = -s.heading;
      o.updateMatrix();
      pane.setMatrixAt(i, o.matrix);
    });
    pane.computeBoundingSphere();

    const signals = createSignals(data, ground);
    const lettering = createText(data, ground);

    const root = new THREE.Group();
    root.name = 'layer:props';
    const shadows = !!ctx.quality?.shadows;
    for (const mesh of [batch.mesh, small.mesh, walls.mesh, fences.mesh]) {
      mesh.castShadow = shadows;
      mesh.receiveShadow = shadows;
      root.add(mesh);
    }
    root.add(pane, signals.mesh, lettering.mesh);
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
      if (moved) { batch.update(cp); small.update(cp); }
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
        if (c.camera.layers.isEnabled(SHADOW_NEAR_LAYER)) small.mesh.layers.set(SHADOW_NEAR_LAYER);
        if (!textures && c.state !== 'loading') textures = loadTextures().catch((e) => console.warn('[props] textures', e));
        pane.visible = c.camera.position.y - c.focus.y < 250;
        refresh(c.camera);
        signals.update(c.time);
        lettering.mesh.visible = pane.visible;
      },
      dispose() {
        ctx.scene.remove(root);
        batch.mesh.dispose();
        small.mesh.dispose();
        for (const m of [walls.mesh, fences.mesh, pane]) m.geometry.dispose();
        glass.dispose();
        signals.mesh.geometry.dispose();
        signals.mesh.material.dispose();
        lettering.dispose();
        disposeMaterial();
      },
    };
  },
};
