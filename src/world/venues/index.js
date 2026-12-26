// The best-known bars, cafés and restaurants of Lausanne (pipeline/signs/venues.json): parasols, tables, chairs, canopies
// on their terraces, and the fronts, awnings and lamps that tell them apart. Their signs are in the signs layer.
// Draw calls: 2 batches (parasols cast into every shadow cascade, the rest into the near ones) + 2 merged meshes.
import * as THREE from 'three';
import { parseVenues, place, VENUES_FILE } from './format.js';
import { buildModel, buildFixed } from './geometry.js';
import { SHADOW_NEAR_LAYER } from '../sky/math.js';

const NEAR = 30;                         // m: detailed chairs and tables inside this distance
const FAR = { big: 420, small: 130 };
const STEP2 = 9;                         // m² the camera moves before the lists are gone through again

function items(v, ground) {
  const big = [], small = [], col = (i) => (i < 0 ? '#ffffff' : v.colours[i]);
  const foot = (x, z) => Math.min(ground(x, z), ground(x + 0.4, z), ground(x - 0.4, z), ground(x, z + 0.4), ground(x, z - 0.4)) + 0.01;
  const put = (list, model, it, colour = '#ffffff', sx = 1, sz = sx, sy = 1) => list.push({ model, x: it.x, y: it.y ?? foot(it.x, it.z), z: it.z, h: it.h ?? 0, colour, sx, sy, sz });
  for (const s of v.seats) { put(small, `table-${s.kind}`, s, col(s.table)); put(small, `chairs-${s.kind}`, s, col(s.chair)); }
  for (const p of v.parasols) {
    const m = p.round ? 'round' : 'parasol';
    if (p.c2 < 0) put(big, m, p, col(p.c), p.size); else { put(big, `${m}A`, p, col(p.c), p.size); put(big, `${m}B`, p, col(p.c2), p.size); }
    put(small, 'pole', p);
  }
  for (const t of v.tents) {
    if (t.c2 < 0) put(big, 'tent', t, col(t.c), t.w, t.d); else { put(big, 'tentA', t, col(t.c), t.w, t.d); put(big, 'tentB', t, col(t.c2), t.w, t.d); }
    for (const u of [-1, 1]) for (const f of [-1, 1]) { const [x, z] = place(t, (u * t.w) / 2, (f * t.d) / 2); put(small, 'post', { x, z, h: t.h, y: t.y }); }
  }
  for (const s of v.sails) { put(big, 'sail', s, col(s.c), s.size); put(big, 'mast', s); }
  for (const p of v.planters) put(small, 'planter', p);
  for (const p of v.palms) put(small, 'palm', p);
  for (const [x0, z0, x1, z1] of v.hedges) {
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 1.5)), h = Math.atan2(x1 - x0, -(z1 - z0)) - Math.PI / 2;
    for (let i = 0; i < n; i++) put(small, 'hedge', { x: x0 + ((x1 - x0) * (i + 0.5)) / n, z: z0 + ((z1 - z0) * (i + 0.5)) / n, h }, '#ffffff', L / n + 0.02, 1);
  }
  return { big, small };
}

function batch(name, list, material, far) {
  const geos = new Map();
  for (const { model } of list) if (!geos.has(model)) geos.set(model, [buildModel(model, true), buildModel(model, false)]);
  let verts = 0;
  for (const pair of geos.values()) for (const g of pair) verts += g.attributes.position.count;
  const mesh = new THREE.BatchedMesh(Math.max(1, list.length), Math.max(3, verts), 0, material);
  mesh.name = `venues:${name}`;
  mesh.sortObjects = false;
  mesh.castShadow = mesh.receiveShadow = true;
  const ids = new Map([...geos].map(([m, pair]) => [m, pair.map((g) => { const id = mesh.addGeometry(g); g.dispose(); return id; })]));
  const o = new THREE.Object3D(), c = new THREE.Color();
  for (const it of list) {
    it.geo = ids.get(it.model);
    it.id = mesh.addInstance(it.geo[1]);
    o.position.set(it.x, it.y, it.z); o.rotation.y = -it.h; o.scale.set(it.sx, it.sy, it.sz); o.updateMatrix();
    mesh.setMatrixAt(it.id, o.matrix);
    mesh.setColorAt(it.id, c.set(it.colour));
    mesh.setVisibleAt(it.id, (it.on = false));
    it.lod = 1;
  }
  return {
    mesh,
    update(cp) {
      let any = false;
      for (const it of list) {
        const d = Math.hypot(it.x - cp.x, it.y - cp.y, it.z - cp.z), on = d < far, lod = d < NEAR ? 0 : 1;
        if (on !== it.on) mesh.setVisibleAt(it.id, (it.on = on));
        if (on && lod !== it.lod) mesh.setGeometryIdAt(it.id, it.geo[(it.lod = lod)]);
        any ||= on;
      }
      mesh.visible = any;
    },
  };
}

export default {
  name: 'venues',
  async load(ctx) {
    const v = parseVenues(await ctx.assets.loadJSON(VENUES_FILE));
    const root = new THREE.Group();
    root.name = 'layer:venues';
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0, side: THREE.DoubleSide });
    const { big, small } = items(v, (x, z) => ctx.heightfield.getHeight(x, z));
    const batches = [batch('cloth', big, material, FAR.big), batch('tables', small, material, FAR.small)];
    for (const b of batches) root.add(b.mesh);
    const { solid, glow } = buildFixed(v, 0, 0), lit = new THREE.MeshBasicMaterial({ vertexColors: true });
    for (const [name, g, m] of [['fronts', solid, material], ['bulbs', glow, lit]]) {
      if (!g) continue;
      const mesh = new THREE.Mesh(g, m);
      mesh.name = `venues:${name}`;
      mesh.castShadow = false; mesh.receiveShadow = m === material;
      mesh.matrixAutoUpdate = false;
      root.add(mesh);
    }
    ctx.scene.add(root);
    const last = new THREE.Vector3(Infinity, 0, 0);
    return {
      seats: v.seats,   // for the sound of cups (audio/street.js)
      update() {
        if (ctx.camera.layers.isEnabled(SHADOW_NEAR_LAYER)) batches[1].mesh.layers.set(SHADOW_NEAR_LAYER);
        const cp = ctx.camera.position;
        if (last.distanceToSquared(cp) < STEP2) return;
        last.copy(cp);
        for (const b of batches) b.update(cp);
      },
      dispose() {
        ctx.scene.remove(root);
        root.traverse((o) => { o.geometry?.dispose(); if (o.isBatchedMesh) o.dispose(); });
        material.dispose(); lit.dispose();
      },
    };
  },
};
