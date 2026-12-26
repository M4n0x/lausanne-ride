// Terrain surface layer — swissALTI3D heightfield draped with SWISSIMAGE. Owner: terrain agent.
//
// 10 × 12 chunks on the 2 m vertex grid (see geometry.js). Each chunk is one mesh with its own
// imagery texture; LOD (2 / 4 / 8 / 16 / 32 m) is chosen by 3D distance from the camera to the
// chunk's AABB, plus full resolution around ctx.focus (the bike). Geometry is built on the main
// thread within a per-frame time budget (a full-res chunk takes < 1 ms). Skirts hide LOD cracks.
// Full-resolution chunks match Heightfield.getHeight exactly (triangulation contract §4), except
// the render-only lake depression (lake bed drawn 2.5 m under the water surface, real lake only —
// water agent's mask). Material: ground-shader.js (photo far, procedural near-field + slopes).
import {
  buildChunkArrays, chunkCounts, chunkExtents, chunkEdgeError, chunkVertexRange, rewriteUVs, lakeFlagsFromMask, LOD_STEPS,
} from './geometry.js';
import { coverPicture } from './cover.js';
import { groundUniforms, patchGroundMaterial, loadGroundPbr, loadGroundClasses, loadGroundHoles, holesIn, splitAtHoles } from './ground-shader.js';
import { loadPbrImages } from '../../core/pbr.js';
import { uploadTexture } from '../../core/upload.js';
import { cellSteps } from '../../core/cells.js';
import { drain } from '../../core/slice.js';
import { loadWaterMask } from '../water/mask.js';
import { createImagery } from '../imagery/service.js';

// LOD index -> max camera distance (m) to the chunk AABB. Beyond the last entry: coarsest LOD.
const LOD_DIST = [400, 1000, 2200, 4500];
// Aerial cameras (flyover / debug) use shorter LOD distances (perf: ≈ −40 % terrain triangles from the
// air, where the photo carries the detail); riding keeps the full distances.
const AERIAL_LOD_SCALE = 0.5;
const FOCUS_FULL_RES = 140; // full res for chunks within this 2D distance of ctx.focus (ride)
const HYSTERESIS = 1.12;
const CELL = 64;            // m: squares of a chunk that are drawn or not (core/cells.js)
const FRAME_BUDGET_MS = 8;
const LOAD_BUDGET_MS = 25;
// Far groups (perf): GROUP_X × GROUP_Z chunks of one low-res atlas sheet are drawn as ONE mesh textured
// with that sheet (the very pixels the per-chunk low-res textures are cropped from, so nothing changes on
// screen) when every member wants LOD ≥ GROUP_MIN_LOD and none shows high-res imagery. Members keep
// their own LOD state, so switching back is a visibility flip (no hole, no build).
const GROUP_X = 2, GROUP_Z = 3;
const GROUP_MIN_LOD = 1;
const GROUP_MAX_LOD = 3; // coarsest group geometry (16 m grid)
const IMAGERY_MANIFEST = 'imagery/manifest.json';
// Drawn after everything that stands or lies on it (streets: 1), so that what those hide is never shaded. Without it three.js
// goes by the order in which the materials were made: which layer happened to load first (w17: up to 2 ms).
const LAST = 1.5;

export default {
  name: 'terrain',
  async load(ctx) {
    const { THREE, heightfield: hf, scene, geo } = ctx;
    const t0 = performance.now();

    const root = new THREE.Group();
    root.name = 'layer:terrain';
    scene.add(root);

    let imagery = null;
    try {
      imagery = await createImagery(ctx);
    } catch (err) {
      console.error('[terrain] imagery service failed, using flat colour', err);
      ctx.errors?.push?.(`terrain imagery: ${err.message}`);
    }

    const distScale = ctx.quality?.preset === 'low' ? 0.65 : 1;
    const ground = Object.assign(groundUniforms(THREE), coverPicture(ctx));
    const holesReady = loadGroundHoles(ctx.assets, ground); // awaited below: no frame without the cuts
    // ?noground = wave-1 look (A/B and perf comparison)
    const nearDetail = ctx.quality?.preset !== 'low' && !(typeof location !== 'undefined' && /[?&]noground\b/.test(location.search));

    function makeMaterial(tex) {
      const m = new THREE.MeshStandardMaterial({
        map: tex || null,
        color: tex ? 0xffffff : 0x8a9a6a,
        roughness: 0.96,
        metalness: 0,
      });
      return patchGroundMaterial(m, ground, { near: nearDetail });
    }

    function makeMesh(name, material) {
      const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
      mesh.name = name;
      mesh.receiveShadow = true;
      mesh.castShadow = false;
      mesh.matrixAutoUpdate = false;
      mesh.renderOrder = LAST;
      return mesh;
    }

    // Openings (tunnels, metro stairs): the few triangles they may cut are a mesh of their own, `cut`, under the chunk's
    // (group's) mesh. Only its material discards.
    function openHoles(q, exts, tex) {
      const holes = holesIn(ground, exts);
      if (!holes) return;
      q.holes = holes;
      q.cut = makeMesh(`${q.mesh.name}:cut`, makeMaterial(tex));
      q.cut.material.userData.holes = holes;
      q.cut.visible = false;
      q.mesh.add(q.cut);
    }
    function split(q, g) {
      if (!q.holes || !g || g.userData.cut !== undefined) return;
      const P = g.getAttribute('position'), parts = splitAtHoles(P.array, g.getIndex().array, q.holes);
      g.userData.cut = null;
      if (!parts) return;
      const c = g.userData.cut = new THREE.BufferGeometry();
      for (const n of ['position', 'normal', 'uv']) c.setAttribute(n, g.getAttribute(n));
      g.setIndex(new THREE.BufferAttribute(parts[0], 1)); delete g.userData.cells; g.userData.asked = false;   // cells of the old index
      c.setIndex(new THREE.BufferAttribute(parts[1], 1));
      c.boundingBox = new THREE.Box3();
      for (const i of parts[1]) c.boundingBox.expandByPoint(tmp.fromBufferAttribute(P, i));
      c.boundingSphere = c.boundingBox.getBoundingSphere(new THREE.Sphere());
    }
    function wear(q, g) {
      q.mesh.geometry = g;
      split(q, g);
      if (g && !g.userData.asked) { g.userData.asked = true; drain(cellSteps(q.mesh, CELL)); }   // 2 ms: only the squares in the picture are drawn
      if (!q.cut) return;
      q.cut.visible = !!g.userData.cut;
      if (g.userData.cut) q.cut.geometry = g.userData.cut;
    }
    const drop = (g) => { g?.userData.cut?.dispose(); g?.dispose(); };

    // Water agent's lake mask: only real lake vertices are drawn as lake bed (inland hollows stay).
    let lakeFlags = null;
    try {
      lakeFlags = lakeFlagsFromMask(hf, await loadWaterMask(ctx.assets));
    } catch (err) {
      console.warn('[terrain] water mask unavailable, lowering every vertex at lake level', err);
    }

    // ------------------------------------------------------------------ chunks
    const { cols, rows } = chunkCounts(hf);
    const chunks = [];
    for (let cz = 0; cz < rows; cz++) for (let cx = 0; cx < cols; cx++) {
      const { i0, j0, i1, j1 } = chunkVertexRange(hf, cx, cz);
      const centre = { x: hf.x0 + (i0 + i1) * hf.res / 2, z: hf.z0 + (j0 + j1) * hf.res / 2 };
      const ic = geo.chunkOf(centre.x, centre.z); // imagery chunk = geo chunk containing the centre
      const tex = imagery ? imagery.getChunkTexture(ic.cx, ic.cz) : null;
      const rect = imagery ? { ...imagery.getChunkRect(ic.cx, ic.cz) } : null;
      const ext = chunkExtents(hf, cx, cz, lakeFlags);
      const mesh = makeMesh(`terrain:${cx}_${cz}`, makeMaterial(tex));
      mesh.visible = false;
      root.add(mesh);
      chunks.push({
        cx, cz, icx: ic.cx, icz: ic.cz, mesh, tex, rect, ext, centre,
        skirtDepth: chunkEdgeError(hf, cx, cz, LOD_STEPS, lakeFlags) + 1,
        lod: -1, want: LOD_STEPS.length - 1, geoms: new Array(LOD_STEPS.length).fill(null),
      });
    }

    // ------------------------------------------------------------------ far groups (perf)
    const groupMap = new Map();
    for (const ch of chunks) {
      const key = `${Math.floor(ch.icx / GROUP_X)},${Math.floor(ch.icz / GROUP_Z)}`;
      let g = groupMap.get(key);
      if (!g) {
        const mesh = makeMesh(`terrain-group:${key}`, null);
        mesh.visible = false;
        groupMap.set(key, (g = { key, members: [], mesh, geoms: {}, active: false, sheet: -1 }));
      }
      g.members.push(ch);
      ch.group = g;
    }
    const groups = [...groupMap.values()].filter((g) => g.members.length > 1);
    for (const ch of chunks) if (ch.group && ch.group.members.length < 2) ch.group = null;
    let atlas = null; // { sheets: [{tex, rows, k}], per, px, cols, margin } once loaded
    let atlasStarted = false;

    async function loadAtlas() {
      const m = await ctx.assets.loadJSON(IMAGERY_MANIFEST);
      const a = m.lowAtlas;
      if (!a?.files?.length) return;
      const maxAniso = Math.min(8, ctx.renderer?.capabilities?.getMaxAnisotropy?.() ?? 1);
      const sheets = await Promise.all(a.files.map(async (rel, k) => {
        const blob = new Blob([await ctx.assets.loadBinary(rel)], { type: rel.endsWith('.webp') ? 'image/webp' : 'image/jpeg' });
        const bmp = await createImageBitmap(blob, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
        const tex = new THREE.Texture(bmp);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
        tex.generateMipmaps = true;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.anisotropy = maxAniso;
        tex.needsUpdate = true;
        return { tex, k, rows: Math.round(bmp.height / a.px), cols: Math.round(bmp.width / a.px) };
      }));
      for (const sh of sheets) await uploadTexture(ctx.renderer, sh.tex);
      atlas = { sheets, per: a.rowsPerAtlas, margin: m.margin ?? 0 };
      for (const g of groups) {
        const k = Math.floor(g.members[0].icz / atlas.per);
        const sh = sheets[k];
        if (!sh || g.members.some((ch) => Math.floor(ch.icz / atlas.per) !== k || ch.icx >= sh.cols)) continue;
        g.sheet = k;
        g.mesh.material = makeMaterial(sh.tex);
        openHoles(g, g.members.map((ch) => ch.ext), sh.tex);
        root.add(g.mesh);
      }
    }

    function buildGroupGeometry(g, lod) {
      const sh = atlas.sheets[g.sheet];
      const parts = g.members.map((ch) => {
        const b = geo.chunkBounds(ch.icx, ch.icz), mg = atlas.margin;
        const rect = { x0: b.x0 - mg, z0: b.z0 - mg, x1: b.x1 + mg, z1: b.z1 + mg };
        const a = buildChunkArrays(hf, ch.cx, ch.cz, LOD_STEPS[lod], { rect, skirtDepth: ch.skirtDepth, lake: lakeFlags });
        // chunk uv -> atlas sheet uv (flipY: image row 0 = v 1)
        const r = ch.icz - g.sheet * atlas.per;
        for (let k = 0; k < a.uvs.length; k += 2) {
          a.uvs[k] = (ch.icx + a.uvs[k]) / sh.cols;
          a.uvs[k + 1] = (sh.rows - 1 - r + a.uvs[k + 1]) / sh.rows;
        }
        return a;
      });
      let nv = 0, ni = 0;
      for (const a of parts) { nv += a.positions.length / 3; ni += a.indices.length; }
      const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2);
      const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
      let v0 = 0, i0 = 0;
      const box = new THREE.Box3();
      for (const a of parts) {
        pos.set(a.positions, v0 * 3); nor.set(a.normals, v0 * 3); uv.set(a.uvs, v0 * 2);
        for (let k = 0; k < a.indices.length; k++) idx[i0 + k] = a.indices[k] + v0;
        v0 += a.positions.length / 3; i0 += a.indices.length;
        const b = a.bounds;
        box.expandByPoint(tmp.set(b.x0, b.yMin, b.z0)).expandByPoint(tmp.set(b.x1, b.yMax, b.z1));
      }
      const gg = new THREE.BufferGeometry();
      gg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      gg.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      gg.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      gg.setIndex(new THREE.BufferAttribute(idx, 1));
      gg.boundingBox = box;
      gg.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
      gg.userData.triangles = ni / 3;
      return gg;
    }

    /** Group on/off after the per-chunk LOD step. Builds at most one group geometry per call. */
    function updateGroups() {
      let built = false;
      for (const g of groups) {
        let want = false, minLod = LOD_STEPS.length - 1;
        if (atlas && g.sheet >= 0) {
          want = true;
          for (const ch of g.members) {
            if (ch.lod < 0 || ch.want < GROUP_MIN_LOD || (imagery && imagery.getChunkLevel?.(ch.icx, ch.icz) === 'high')) { want = false; break; }
            minLod = Math.min(minLod, ch.want);
          }
        }
        if (want) {
          const lod = Math.min(minLod, GROUP_MAX_LOD);
          if (!g.geoms[lod]) {
            if (built) want = false;
            else { g.geoms[lod] = buildGroupGeometry(g, lod); built = true; }
          }
          if (want && g.mesh.geometry !== g.geoms[lod]) wear(g, g.geoms[lod]);
        }
        g.active = want;
        g.mesh.visible = want;
        for (const ch of g.members) ch.mesh.visible = !want && ch.lod >= 0;
      }
    }

    const tmp = new THREE.Vector3();
    function distToAabb(p, e) {
      const dx = Math.max(e.x0 - p.x, 0, p.x - e.x1);
      const dy = Math.max(e.yMin - p.y, 0, p.y - e.yMax);
      const dz = Math.max(e.z0 - p.z, 0, p.z - e.z1);
      return Math.hypot(dx, dy, dz);
    }
    function desiredLod(ch, cam, focus) {
      const d = distToAabb(cam, ch.ext);
      // hysteresis: stay on the current (finer) LOD a bit longer
      let lod = LOD_DIST.length;
      const scale = distScale * (ctx.state === 'ride' || ctx.state === 'paused' ? 1 : AERIAL_LOD_SCALE);
      for (let k = 0; k < LOD_DIST.length; k++) {
        const lim = LOD_DIST[k] * scale * (ch.lod >= 0 && ch.lod <= k ? HYSTERESIS : 1);
        if (d < lim) { lod = k; break; }
      }
      if (focus && ctx.state === 'ride') {
        const e = ch.ext;
        const fx = Math.max(e.x0 - focus.x, 0, focus.x - e.x1);
        const fz = Math.max(e.z0 - focus.z, 0, focus.z - e.z1);
        if (Math.hypot(fx, fz) < FOCUS_FULL_RES) lod = 0;
      }
      return lod;
    }

    function buildGeometry(ch, lod) {
      const a = buildChunkArrays(hf, ch.cx, ch.cz, LOD_STEPS[lod], { rect: ch.rect, skirtDepth: ch.skirtDepth, lake: lakeFlags });
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(a.positions, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(a.normals, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(a.uvs, 2));
      g.setIndex(new THREE.BufferAttribute(a.indices, 1));
      const b = a.bounds;
      g.boundingBox = new THREE.Box3(new THREE.Vector3(b.x0, b.yMin, b.z0), new THREE.Vector3(b.x1, b.yMax, b.z1));
      g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
      g.userData.triangles = a.indices.length / 3;
      return g;
    }

    function applyLod(ch, lod) {
      if (!ch.geoms[lod]) ch.geoms[lod] = buildGeometry(ch, lod);
      wear(ch, ch.geoms[lod]);
      ch.mesh.visible = true;
      const prev = ch.lod;
      ch.lod = lod;
      // keep the cheap coarse LODs cached; free the heavy fine ones once we leave them
      if (prev >= 0 && prev !== lod && prev <= 1 && ch.geoms[prev]) {
        drop(ch.geoms[prev]);
        ch.geoms[prev] = null;
      }
    }

    const pending = [];
    /** Process pending LOD changes, nearest/finest first, within `budget` ms. Returns #pending. */
    function step(budget) {
      const cam = ctx.camera.getWorldPosition(tmp);
      pending.length = 0; // reused: no per-frame allocation
      for (const ch of chunks) {
        ch.want = desiredLod(ch, cam, ctx.focus);
        if (ch.want !== ch.lod) pending.push(ch);
      }
      if (!pending.length) return 0;
      // never-shown chunks first, then chunks that need refining, nearest first
      pending.sort((a, b) => (a.lod < 0 ? -1 : 0) - (b.lod < 0 ? -1 : 0)
        || (b.lod - b.want) - (a.lod - a.want)
        || distToAabb(cam, a.ext) - distToAabb(cam, b.ext));
      const start = performance.now();
      let done = 0;
      for (const ch of pending) {
        // cheap swaps to cached geometry are always fine; builds respect the budget
        if (done > 0 && !ch.geoms[ch.want] && performance.now() - start > budget) break;
        applyLod(ch, ch.want);
        done++;
      }
      return pending.length - done;
    }

    // Initial build: every chunk at its LOD for the current camera, sliced so the main thread
    // never blocks long (load must stay ≤ 1 s).
    for (;;) {
      const left = step(LOAD_BUDGET_MS);
      if (!left) break;
      await new Promise((r) => setTimeout(r, 0));
    }

    // ------------------------------------------------------------------ imagery upkeep
    let rr = 0;
    function refreshImagery() {
      if (!imagery) return;
      for (let n = 0; n < 6; n++) {
        const ch = chunks[rr = (rr + 1) % chunks.length];
        const tex = imagery.getChunkTexture(ch.icx, ch.icz);
        if (tex && tex !== ch.tex) {
          ch.tex = tex;
          for (const m of [ch.mesh.material, ch.cut?.material]) if (m) { m.map = tex; m.color.set(0xffffff); m.needsUpdate = true; }
        }
        const r = imagery.getChunkRect(ch.icx, ch.icz);
        if (r && (r.x0 !== ch.rect.x0 || r.z0 !== ch.rect.z0 || r.x1 !== ch.rect.x1 || r.z1 !== ch.rect.z1)) {
          ch.rect = { ...r };
          for (const g of ch.geoms) {
            if (!g) continue;
            const uv = g.getAttribute('uv');
            rewriteUVs(g.getAttribute('position').array, uv.array, ch.rect);
            uv.needsUpdate = true;
          }
        }
      }
    }

    const loadMs = performance.now() - t0;
    await holesReady;
    for (const ch of chunks) { openHoles(ch, [ch.ext], ch.tex); if (ch.cut) wear(ch, ch.mesh.geometry); }
    const instance = {
      root,
      chunks,
      ground,
      lakeMask: !!lakeFlags,
      imagery,
      loadMs,
      update(dt, ctx2) {
        imagery?.update?.(dt, ctx2 || ctx);
        step(FRAME_BUDGET_MS);
        refreshImagery();
        if (!atlasStarted && (ctx2 || ctx).state !== 'loading') {
          atlasStarted = true;
          // after the boot downloads (the imagery service fetches the same sheets right after the first frame)
          setTimeout(() => loadAtlas().catch((err) => console.warn('[terrain] far-group atlas unavailable', err)), 2500);
          // CC0 ground PBR detail (ground-shader.js), lazily after `ready`; procedural until then
          if (nearDetail && !(typeof location !== 'undefined' && /[?&]nopbr\b/.test(location.search))) {
            setTimeout(() => loadGroundPbr(ctx, ground, loadPbrImages)
              .then((r) => { instance.groundPbr = r; })
              .catch((err) => console.warn('[terrain] ground PBR unavailable', err)), 700);
          }
          // ground cover + sports pitches, after the PBR sets
          if (nearDetail) {
            setTimeout(() => loadGroundClasses(ctx, ground)
              .then((r) => { instance.groundClasses = r; })
              .catch((err) => console.warn('[terrain] ground classes unavailable', err)), 1200);
          }
        }
        updateGroups();
        instance.groundClasses?.cover?.update(ctx.camera.getWorldPosition(tmp));
      },
      /** Debug/perf numbers: triangles per LOD for visible chunks. */
      stats() {
        const s = { chunks: chunks.length, lods: [0, 0, 0, 0, 0], triangles: 0, groups: groups.length, activeGroups: 0, drawCalls: 0 };
        for (const ch of chunks) {
          if (ch.lod < 0) continue;
          s.lods[ch.lod]++;
          if (ch.mesh.visible) { s.triangles += ch.mesh.geometry.userData.triangles || 0; s.drawCalls += ch.cut?.visible ? 2 : 1; }
        }
        for (const g of groups) if (g.active) { s.activeGroups++; s.drawCalls += g.cut?.visible ? 2 : 1; s.triangles += g.mesh.geometry.userData.triangles || 0; }
        return s;
      },
      dispose() {
        scene.remove(root);
        for (const ch of chunks) {
          for (const g of ch.geoms) drop(g);
          ch.mesh.material.dispose(); ch.cut?.material.dispose();
        }
        for (const g of groups) { for (const gg of Object.values(g.geoms)) drop(gg); g.mesh.material?.dispose(); g.cut?.material.dispose(); }
        for (const sh of atlas?.sheets ?? []) { sh.tex.image?.close?.(); sh.tex.dispose(); }
        for (const t of instance.groundPbr?.textures ?? []) t.dispose();
        for (const t of instance.groundClasses?.textures ?? []) t.dispose();
        instance.groundClasses?.cover?.dispose();
        imagery?.dispose?.();
      },
    };
    return instance;
  },
};
