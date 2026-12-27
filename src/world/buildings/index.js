// Buildings layer — swissBUILDINGS3D 3.0 (LOD2) merged per 250 m chunk.
// Data: public/data/buildings/buildings.bin.gz (pipeline/buildings/, see README there):
//   meshopt-compressed, u16-quantized positions + u8 sRGB colour/info + u16 facade attributes (ext) per vertex,
//   all sharing ONE shader program (one material instance per group: only its orthophoto uniforms differ); merged at runtime into 2×2-chunk groups (see GROUP). Flat shading from screen-space derivatives,
//   so no normals are stored and back faces (roof overhangs seen from below) still light correctly.
// Per-vertex info byte = kind << 6 | seed:  kind 0 roof, 1 wall with windows, 2 plain wall, 3 sandstone
// (cathedral, Château Saint-Maire, other historic stone — no modern windows, masonry courses instead).
// Roof colours, chimneys and dormers: roofs.js, applied to every chunk right after decoding.
// The facade shader (windows snapped per wall, ground floor / shopfronts, shed roofs) lives in facade.js.
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { loadMaybeGz } from './load.js';
import { SHADOW_LAYER, SHADOW_PROXY_LAYER } from '../sky/math.js';
import { createBuildingMaterial, createSharedUniforms, loadFacadePbr } from './facade.js';
import { createDetails } from './details.js';
import { createShopfronts } from './shopfronts.js';
import { partsById, triangleInRings } from './hide.js';
import { loadPbrImages } from '../../core/pbr.js';
import { cutRooms } from '../subways/cut.js';
import { loadHouseRooms } from '../subways/openings.js';
import { orderBuildings, cellsWith } from './order.js';
import { ROOF_FILE, parseRoofs, dressRoofs, createRoofEdges } from './roofs.js';

const FILE = 'buildings/buildings.bin.gz';

function parseHeader(buf) {
  const dv = new DataView(buf);
  const magic = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
  if (magic !== 'CMB1') throw new Error(`buildings: bad magic ${magic}`);
  const len = dv.getUint32(4, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, len)));
  return { header, blobOffset: 8 + len };
}

// ------------------------------------------------------------------ render cost (perf)
// Chunks are merged into GROUP × GROUP super-chunks (100 → ~30 draw calls, same for the shadow pass).
// Positions stay u16 (re-quantised to the group origin; a chunk that doesn't fit keeps its own mesh).
// Each group has three index buffers over the same vertex buffers:
//   full    every triangle (near)
//   far     triangles ≥ FAR_AREA m² (beyond FAR_DIST the dropped ones are < 1 px at 1080p)
//   shadow  triangles ≥ SHADOW_AREA m² (SHADOW_FAR_AREA for far groups) — the shadow-only proxy used while the sun's shadow box is the
//           big aerial one (half-size > PROXY_MIN_HALF, texel ≥ 0.7 m). Proxies live on SHADOW_PROXY_LAYER (the sky's far
//           cascade draws only those) and, while aerial, also on SHADOW_LAYER (near cascades); the main camera never draws them.
// Building replacement (ARCHITECTURE §5.6): header chunk.bld = [[footprint id, triStart, triCount], ...] (one run per
// building, and a second one for the parts roofs.js adds to its roof); the triangles of ctx.hiddenBuildings are dropped from all four index buffers (and the details), at build
// time and again on the 'buildings:hidden' event. Colliders are a separate file and never change.
const GROUP = 2;
const FAR_DIST = 900;
const FAR_AREA = 1.0;
const SHADOW_AREA = 2.0;
const SHADOW_FAR_AREA = 16.0; // proxies of groups beyond SHADOW_FAR_DIST (shadow detail < 2 px there)
const SHADOW_FAR_DIST = 1600;
const PROXY_MIN_HALF = 700; // m, sun shadow box half-size from which the proxies replace the casters
const HYST = 1.08;

function triAreas(pos, idx, scale) {
  const n = idx.length / 3, out = new Float32Array(n), s2 = scale * scale;
  for (let t = 0; t < n; t++) {
    const a = idx[3 * t] * 4, b = idx[3 * t + 1] * 4, c = idx[3 * t + 2] * 4;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    out[t] = 0.5 * Math.sqrt(x * x + y * y + z * z) * s2;
  }
  return out;
}

function subsetIndex(idx, areas, minArea) {
  let n = 0;
  for (let t = 0; t < areas.length; t++) if (areas[t] >= minArea) n++;
  const out = new (idx.constructor)(n * 3);
  let k = 0;
  for (let t = 0; t < areas.length; t++) {
    if (areas[t] < minArea) continue;
    out[k++] = idx[3 * t]; out[k++] = idx[3 * t + 1]; out[k++] = idx[3 * t + 2];
  }
  return out;
}

/** Merge decoded chunks [{c, pos, col, ext, idx}] that share a scale into one set of buffers at `origin`. */
function mergeChunks(parts, origin, scale) {
  let verts = 0, tris = 0;
  for (const p of parts) { verts += p.c.verts; tris += p.c.tris; }
  const pos = new Uint16Array(verts * 4), col = new Uint8Array(verts * 4), ext = new Uint16Array(verts * 4);
  const idx = verts > 65535 ? new Uint32Array(tris * 3) : new Uint16Array(tris * 3);
  let v0 = 0, i0 = 0;
  const ranges = [];
  for (const p of parts) {
    ranges.push([i0, p.idx.length]);
    const o = p.c.origin;
    const dx = Math.round((o[0] - origin[0]) / scale), dy = Math.round((o[1] - origin[1]) / scale), dz = Math.round((o[2] - origin[2]) / scale);
    for (let v = 0; v < p.c.verts; v++) {
      const s = v * 4, d = (v0 + v) * 4;
      pos[d] = p.pos[s] + dx; pos[d + 1] = p.pos[s + 1] + dy; pos[d + 2] = p.pos[s + 2] + dz; pos[d + 3] = p.pos[s + 3];
    }
    col.set(p.col, v0 * 4);
    ext.set(p.ext, v0 * 4);
    for (let k = 0; k < p.idx.length; k++) idx[i0 + k] = p.idx[k] + v0;
    v0 += p.c.verts; i0 += p.idx.length;
  }
  return { pos, col, ext, idx, ranges };
}

/** Does chunk part p fit in u16 when re-quantised to `origin`? */
function fits(p, origin, scale) {
  const o = p.c.origin;
  if (p.c.scale !== scale) return false;
  for (let a = 0; a < 3; a++) {
    const d = (o[a] - origin[a]) / scale;
    if (Math.abs(d - Math.round(d)) > 1e-6 || d < 0) return false;
    let max = 0;
    for (let v = a; v < p.pos.length; v += 4) if (p.pos[v] > max) max = p.pos[v];
    if (max + Math.round(d) > 65535) return false;
  }
  return true;
}

export default {
  name: 'buildings',
  async load(ctx) {
    const { THREE, assets, scene } = ctx;
    const t0 = performance.now();
    ctx.progress('layer:buildings', 0.05, 'Bâtiments');
    const [buf, roofs] = await Promise.all([loadMaybeGz(assets, FILE),
      loadMaybeGz(assets, ROOF_FILE).then(parseRoofs).catch((e) => { console.warn('[buildings] roofs unavailable', e?.message || e); return null; }),
      MeshoptDecoder.ready]);
    const tLoad = performance.now();
    const { header, blobOffset } = parseHeader(buf);
    const bytes = new Uint8Array(buf);
    const root = new THREE.Group();
    root.name = 'layer:buildings';
    const grid = { xMin: ctx.config?.bounds?.xMin ?? -1250, zMin: ctx.config?.bounds?.zMin ?? -1500, chunk: 250 };
    const shared = createSharedUniforms(THREE, grid);
    const material = createBuildingMaterial(THREE, shared); // shadow casters / proxies (depth only)
    const materials = [material];
    const leanOf = header.lean || null; // optional per-chunk orthophoto lean {"cx,cz": [dx, dz]}
    const shadows = !!ctx.quality?.shadows;
    let tris = 0;
    let lastYield = performance.now();
    const yieldMaybe = async (f) => {
      if (performance.now() - lastYield > 30) {
        ctx.progress('layer:buildings', f, 'Bâtiments');
        await new Promise((r) => setTimeout(r, 0));
        lastYield = performance.now();
      }
    };

    // w19: the subways for people on foot stay free of the houses' foundations
    const rooms = await loadHouseRooms(ctx.assets);
    // ---- decode every chunk, bucket into groups
    const buckets = new Map();
    for (let i = 0; i < header.chunks.length; i++) {
      const c = header.chunks[i];
      const src = (r) => bytes.subarray(blobOffset + r[0], blobOffset + r[0] + r[1]);
      const pos = new Uint16Array(c.verts * 4);
      MeshoptDecoder.decodeVertexBuffer(new Uint8Array(pos.buffer), c.verts, 8, src(c.pos));
      const col = new Uint8Array(c.verts * 4);
      MeshoptDecoder.decodeVertexBuffer(col, c.verts, 4, src(c.col));
      const ext = new Uint16Array(c.verts * 4); // facade attributes (zeros = plain walls in older files)
      if (c.ext && header.extStride === 8) MeshoptDecoder.decodeVertexBuffer(new Uint8Array(ext.buffer), c.verts, 8, src(c.ext));
      else if (c.ext) {
        const e2 = new Uint16Array(c.verts * 2);
        MeshoptDecoder.decodeVertexBuffer(new Uint8Array(e2.buffer), c.verts, 4, src(c.ext));
        for (let v = 0; v < c.verts; v++) { ext[4 * v] = e2[2 * v]; ext[4 * v + 1] = e2[2 * v + 1]; }
      }
      const idx = c.indexSize === 2 ? new Uint16Array(c.tris * 3) : new Uint32Array(c.tris * 3);
      MeshoptDecoder.decodeIndexBuffer(new Uint8Array(idx.buffer), c.tris * 3, c.indexSize, src(c.idx));
      const key = `${Math.floor(c.cx / GROUP)},${Math.floor(c.cz / GROUP)}`;
      if (!buckets.has(key)) buckets.set(key, []);
      const part = roofs ? dressRoofs({ c, pos, col, ext, idx }, roofs.looks) : { c, pos, col, ext, idx };
      const free = rooms.length ? cutRooms(part, rooms) : part;
      buckets.get(key).push(free);
      tris += free.c.tris;
      await yieldMaybe(0.1 + 0.4 * (i / header.chunks.length));
    }

    // ---- merge each bucket (chunks that don't fit the shared u16 frame get their own group)
    const sets = [];
    for (const parts of buckets.values()) {
      const cell = [Math.floor(parts[0].c.cx / GROUP) * GROUP, Math.floor(parts[0].c.cz / GROUP) * GROUP];
      const scale = parts[0].c.scale;
      const origin = [0, 1, 2].map((a) => Math.min(...parts.filter((p) => p.c.scale === scale).map((p) => p.c.origin[a])));
      const ok = parts.filter((p) => fits(p, origin, scale));
      if (ok.length) sets.push({ parts: ok, origin, scale, cell });
      for (const p of parts) if (!ok.includes(p)) sets.push({ parts: [p], origin: p.c.origin, scale: p.c.scale, cell });
    }

    const groups = [];
    for (let g = 0; g < sets.length; g++) {
      const { parts, origin, scale, cell } = sets[g];
      const gmat = createBuildingMaterial(THREE, shared, cell);
      materials.push(gmat);
      if (leanOf) { // average lean of the group's chunks
        let lx = 0, lz = 0, ln = 0;
        for (const p of parts) { const l = leanOf[`${p.c.cx},${p.c.cz}`]; if (l) { lx += l[0]; lz += l[1]; ln++; } }
        if (ln) gmat.userData.img.uBLean.value.set(lx / ln, lz / ln);
      }
      const m = parts.length === 1 ? { ...parts[0], ranges: [[0, parts[0].idx.length]] } : mergeChunks(parts, origin, scale);
      // building runs in group triangle units: [id, triStart, triCount] × n
      const bldRuns = [];
      for (let k = 0; k < parts.length; k++) for (const [id, s0, n] of parts[k].c.bld || []) bldRuns.push(id, m.ranges[k][0] / 3 + s0, n);
      const areas = triAreas(m.pos, m.idx, scale);
      parts.forEach((p, k) => { if (p.sizes) areas.set(p.sizes[1], m.ranges[k][0] / 3 + p.sizes[0]); });   // a roof part goes as a whole
      const cells = orderBuildings(m, areas, bldRuns, scale);
      const cut = (geom, has) => { if (cells) geom.userData.cells = cellsWith(cells, geom.index, has); return geom; };   // drawn: only what is in the picture
      const ib = new THREE.InterleavedBuffer(m.pos, 4);
      const pAttr = new THREE.InterleavedBufferAttribute(ib, 3, 0, false);
      const uAttr = new THREE.InterleavedBufferAttribute(ib, 1, 3, false);
      const cAttr = new THREE.BufferAttribute(m.col, 4, true);
      const eAttr = new THREE.BufferAttribute(m.ext, 4, false);
      const make = (index) => {
        const geom = new THREE.BufferGeometry();
        geom.setAttribute('position', pAttr);
        geom.setAttribute('aU', uAttr);
        geom.setAttribute('aCol', cAttr);
        geom.setAttribute('aExt', eAttr);
        geom.setIndex(index.isBufferAttribute ? index : new THREE.BufferAttribute(index, 1));
        return geom;
      };
      const full = cut(make(m.idx));
      full.computeBoundingBox();
      full.computeBoundingSphere();
      const above = (min) => cut(make(subsetIndex(m.idx, areas, min)), (t) => areas[t] >= min);
      const far = above(FAR_AREA);
      const shadow = above(SHADOW_AREA);
      const shadowFar = above(SHADOW_FAR_AREA);
      for (const gg of [far, shadow, shadowFar]) { gg.boundingBox = full.boundingBox; gg.boundingSphere = full.boundingSphere; }

      const label = parts.map((p) => `${p.c.cx},${p.c.cz}`).join(' ');
      const mesh = new THREE.Mesh(full, gmat);
      mesh.name = `buildings:${label}`;
      mesh.position.set(origin[0], origin[1], origin[2]);
      mesh.scale.setScalar(scale);
      mesh.receiveShadow = shadows;
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      mesh.userData.chunks = parts.map((p) => [p.c.cx, p.c.cz]);
      root.add(mesh);

      // Riding (small shadow box): per-chunk full-detail casters — draw ranges of the group's own
      // index buffer (no extra memory), culled per 250 m chunk against the shadow frustum.
      const casters = [];
      if (shadows) {
        for (let k = 0; k < parts.length; k++) {
          const [start, count] = m.ranges[k];
          const cg = make(full.index);
          cg.userData.cells = full.userData.cells;
          cg.setDrawRange(start, count);
          const box = new THREE.Box3();
          const v = new THREE.Vector3();
          for (let i = start; i < start + count; i++) {
            const vi = m.idx[i] * 4;
            box.expandByPoint(v.set(m.pos[vi], m.pos[vi + 1], m.pos[vi + 2]));
          }
          cg.boundingBox = box;
          cg.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
          const cm = new THREE.Mesh(cg, material);
          cm.name = `buildings-caster:${parts[k].c.cx},${parts[k].c.cz}`;
          cm.layers.set(SHADOW_LAYER);
          cm.castShadow = true;
          cm.receiveShadow = false;
          cm.visible = false;
          cm.matrixAutoUpdate = false;
          cm.matrix.copy(mesh.matrix);
          root.add(cm);
          casters.push(cm);
        }
      }

      let proxy = null;
      if (shadows) {
        proxy = new THREE.Mesh(shadow, material);
        proxy.name = `buildings-shadow:${label}`;
        proxy.layers.set(SHADOW_PROXY_LAYER);
        proxy.castShadow = true;
        proxy.receiveShadow = false;
        proxy.visible = false;
        proxy.matrixAutoUpdate = false;
        proxy.matrix.copy(mesh.matrix);
        root.add(proxy);
      }
      // world AABB for the LOD distance
      const box = full.boundingBox.clone().applyMatrix4(mesh.matrix);
      mesh.castShadow = false; // shadows come from the casters / proxy (SHADOW_LAYER)
      // casters further than ~150 m outside the view can't throw a shadow into it (≤ 60 m tall, sun at 30°)
      const reach = box.clone().expandByScalar(150);
      groups.push({ mesh, mat: gmat, cell, proxy, casters, full, far, shadow, shadowFar, box, reach, isFar: false, isShadowFar: false,
        src: { idx: m.idx, areas, ranges: m.ranges, cells }, bld: Int32Array.from(bldRuns), ids: new Set(bldRuns.filter((_, i) => i % 3 === 0)), hiddenKey: '|' });   // nothing hidden (applyHidden)
      await yieldMaybe(0.5 + 0.45 * (g / sets.length));
    }
    scene.add(root);
    root.updateMatrixWorld(true);

    // ---- building replacement (§5.6): drop the triangles of hidden buildings from every index buffer
    const hiddenStats = { buildings: 0, triangles: 0, partTriangles: 0 };
    function applyHidden() {
      const hidden = ctx.hiddenBuildings;
      const parts = partsById(ctx.hiddenBuildingParts);
      let nb = 0, nt = 0, np = 0;
      const partIds = new Set();
      for (const g of groups) {
        const mine = [];
        if (hidden && hidden.size) for (const id of g.ids) if (hidden.has(id)) mine.push(id);
        // parts of merged blocks (§5.6 hiddenBuildingParts): triangles of that building with the centroid in a ring
        const myParts = [];
        if (parts) for (const [id, rings] of parts) if (g.ids.has(id) && !mine.includes(id)) myParts.push([id, rings]);
        const key = mine.sort((a, b) => a - b).join(',') + '|' + myParts.map(([id, rs]) => `${id}:${rs.map((r) => `${r.length},${r[0]},${r[1]}`).join(';')}`).join('/');
        nb += mine.length + myParts.length;
        for (const [id] of myParts) partIds.add(id);
        if (key === g.hiddenKey) { nt += g.hiddenTris || 0; np += g.partTris || 0; continue; }
        g.hiddenKey = key;
        const { idx, areas, ranges, cells } = g.src;
        const nT = areas.length;
        const keep = new Uint8Array(nT).fill(1);
        let drop = 0;
        if (mine.length) {
          const hs = new Set(mine);
          for (let r = 0; r < g.bld.length; r += 3) {
            if (!hs.has(g.bld[r])) continue;
            keep.fill(0, g.bld[r + 1], g.bld[r + 1] + g.bld[r + 2]);
            drop += g.bld[r + 2];
          }
        }
        g.partTris = 0;
        if (myParts.length) {
          const pm = new Map(myParts);
          const P = g.full.attributes.position, sc = g.mesh.scale.x, o = g.mesh.position;
          for (let r = 0; r < g.bld.length; r += 3) {
            const rings = pm.get(g.bld[r]);
            if (!rings) continue;
            for (let t = g.bld[r + 1]; t < g.bld[r + 1] + g.bld[r + 2]; t++) {
              const p = [];
              for (let k = 0; k < 3; k++) { const v = idx[3 * t + k]; p.push(o.x + P.getX(v) * sc, o.y + P.getY(v) * sc, o.z + P.getZ(v) * sc); }
              if (triangleInRings(...p, rings)) { keep[t] = 0; drop++; g.partTris++; }
            }
          }
        }
        g.hiddenTris = drop; nt += drop; np += g.partTris;
        const sub = (minArea) => {
          let n = 0;
          for (let t = 0; t < nT; t++) if (keep[t] && areas[t] >= minArea) n++;
          const out = new (idx.constructor)(n * 3);
          let k = 0;
          for (let t = 0; t < nT; t++) {
            if (!keep[t] || areas[t] < minArea) continue;
            out[k++] = idx[3 * t]; out[k++] = idx[3 * t + 1]; out[k++] = idx[3 * t + 2];
          }
          return new THREE.BufferAttribute(out, 1);
        };
        const put = (geom, index, minArea) => { geom.setIndex(index); geom.userData.cells = cells && cellsWith(cells, index, (t) => keep[t] && areas[t] >= minArea); };
        const fullIdx = drop ? sub(-1) : new THREE.BufferAttribute(idx, 1);
        put(g.full, fullIdx, -1);
        put(g.far, sub(FAR_AREA), FAR_AREA);
        put(g.shadow, sub(SHADOW_AREA), SHADOW_AREA);
        put(g.shadowFar, sub(SHADOW_FAR_AREA), SHADOW_FAR_AREA);
        // per-chunk casters: draw ranges of the new full index
        for (let k = 0; k < g.casters.length; k++) {
          const t0 = ranges[k][0] / 3, t1 = t0 + ranges[k][1] / 3;
          let before = 0, inside = 0;
          for (let t = 0; t < t1; t++) if (keep[t]) { if (t < t0) before++; else inside++; }
          g.casters[k].geometry.setIndex(fullIdx);
          g.casters[k].geometry.userData.cells = g.full.userData.cells;
          g.casters[k].geometry.setDrawRange(before * 3, inside * 3);
        }
      }
      hiddenStats.buildings = nb; hiddenStats.triangles = nt; hiddenStats.partTriangles = np;
      details?.invalidate?.();
      roofEdges?.invalidate?.();
      shopfronts?.invalidate?.();
      // part-hiding is live: tell the hero layers (hero-palud waits for this or for layer.hiddenParts)
      if (partIds.size) ctx.events?.emit?.('buildings:parts-applied', { ids: [...partIds], triangles: np });
    }
    const onHidden = (e) => {
      if (e?.ids) { const set = (ctx.hiddenBuildings ??= new Set()); for (const id of e.ids) set.add(id); }
      if (e?.parts) { const list = (ctx.hiddenBuildingParts ??= []); for (const p of e.parts) if (!list.includes(p)) list.push(p); }
      applyHidden();
    };
    const offHidden = ctx.events?.on?.('buildings:hidden', onHidden);

    // ---- orthophoto on the roofs: the terrain's imagery textures (high-res near the camera), per group
    let imagery = null;
    function refreshImagery(c) {
      imagery = imagery || c.layers?.terrain?.imagery || null;
      if (!imagery) return;
      for (const g of groups) {
        const u = g.mat.userData.img;
        for (let k = 0; k < 4; k++) {
          const cx = g.cell[0] + (k & 1), cz = g.cell[1] + (k >> 1);
          const tex = imagery.getChunkTexture(cx, cz);
          if (u[`uBImg${k}`].value !== tex) u[`uBImg${k}`].value = tex;
          if (!g.rectDone) { const r = imagery.getChunkRect(cx, cz); u.uBImgRect.value[k].set(r.x0, r.z0, r.x1, r.z1); }
        }
        g.rectDone = true;
        u.uBImgOn.value = 1;
      }
    }
    // ---- after `ready`: PBR detail sets + balconies / awnings
    let lateStarted = false, details = null, pbr = null, shopfronts = null, roofEdges = null;
    function startLate(c) {
      lateStarted = true;
      setTimeout(() => {
        loadFacadePbr(c, shared, loadPbrImages).then((r) => { pbr = r; }).catch((e) => console.warn('[buildings] facade PBR unavailable', e));
        createDetails(c, (rel) => loadMaybeGz(assets, rel), shadows).then((d) => {
          details = d;
          if (d && roofs) roofEdges = createRoofEdges(c, groups, roofs.looks, d.balconies.material);
        }).catch((e) => console.warn('[buildings] details', e));
        createShopfronts(c, (rel) => loadMaybeGz(assets, rel), shadows).then((s) => { shopfronts = s; }).catch((e) => console.warn('[buildings] shopfronts', e));
      }, 1000);
    }

    let aerialShadows = null;
    const camPos = new THREE.Vector3();
    const frustum = new THREE.Frustum(), pv = new THREE.Matrix4();
    function update(dt, c = ctx) {
      refreshImagery(c);
      if (!lateStarted && c.state && c.state !== 'loading') startLate(c);
      details?.update(dt, c);
      roofEdges?.update(c);
      shopfronts?.update(dt, c);
      const cp = c.camera.getWorldPosition(camPos);
      pv.multiplyMatrices(c.camera.projectionMatrix, c.camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(pv, c.camera.coordinateSystem, c.camera.reversedDepth);
      for (const g of groups) {
        const d = g.box.distanceToPoint(cp);
        const isFar = d > FAR_DIST * (g.isFar ? 1 / HYST : HYST);
        if (isFar !== g.isFar) { g.isFar = isFar; g.mesh.geometry = isFar ? g.far : g.full; }
        const shFar = d > SHADOW_FAR_DIST * (g.isShadowFar ? 1 / HYST : HYST);
        if (g.proxy && shFar !== g.isShadowFar) { g.isShadowFar = shFar; g.proxy.geometry = shFar ? g.shadowFar : g.shadow; }
      }
      // big shadow box (texel ≥ 0.7 m): the simplified proxies cast; smaller boxes (riding, low flyover):
      // the full-detail per-chunk casters (a dropped small triangle would leak light into the shadow)
      const half = c.sun?.shadow?.camera?.right ?? 0;
      const aerial = shadows && half > PROXY_MIN_HALF;
      if (aerial !== aerialShadows) {
        aerialShadows = aerial;
        for (const g of groups) {
          for (const cm of g.casters) cm.visible = shadows && !aerial;
          // the far cascade always draws the proxies (SHADOW_PROXY_LAYER); while aerial the near ones do too
          if (g.proxy) { if (aerial) g.proxy.layers.enable(SHADOW_LAYER); else g.proxy.layers.disable(SHADOW_LAYER); }
        }
      }
      for (const g of groups) if (g.proxy) g.proxy.visible = frustum.intersectsBox(g.reach);
    }
    applyHidden();
    update(0, ctx);

    const stats = {
      chunks: header.chunks.length, groups: groups.length, triangles: tris, bytes: buf.byteLength,
      fetchMs: Math.round(tLoad - t0), buildMs: Math.round(performance.now() - tLoad),
      farTriangles: groups.reduce((s, g) => s + g.far.index.count / 3, 0),
      shadowTriangles: groups.reduce((s, g) => s + g.shadow.index.count / 3, 0),
      get hidden() { return { ...hiddenStats }; },
    };
    ctx.progress('layer:buildings', 1, 'Bâtiments');
    return {
      object: root,
      material,
      materials, shared,
      stats,
      groups,
      get details() { return details; },
      get roofEdges() { return roofEdges; },
      get shopfronts() { return shopfronts; },
      get pbr() { return pbr; },
      /** §5.6 partial hiding (ctx.hiddenBuildingParts) is supported; 'buildings:parts-applied' follows each apply. */
      hiddenParts: true,
      /** Re-apply ctx.hiddenBuildings / ctx.hiddenBuildingParts now (the 'buildings:hidden' event does this). */
      applyHidden,
      update,
      dispose() {
        scene.remove(root);
        offHidden?.();
        for (const g of groups) { g.full.dispose(); g.far.dispose(); g.shadow.dispose(); g.shadowFar.dispose(); for (const cm of g.casters) cm.geometry.dispose(); }
        for (const m of materials) m.dispose();
        roofEdges?.dispose();
        details?.dispose();
        shopfronts?.dispose();
      },
    };
  },
};
