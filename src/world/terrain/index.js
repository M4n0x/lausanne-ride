// Terrain surface layer — swissALTI3D heightfield draped with SWISSIMAGE. Owner: terrain agent.
//
// 10 × 12 chunks on the 2 m vertex grid (see geometry.js). Each chunk is one mesh with its own
// imagery texture; LOD (2 / 4 / 8 / 16 / 32 m) is chosen by 3D distance from the camera to the
// chunk's AABB, plus full resolution around ctx.focus (the bike). Geometry is built on the main
// thread within a per-frame time budget (a full-res chunk takes < 1 ms). Skirts hide LOD cracks.
// Full-resolution chunks match Heightfield.getHeight exactly (triangulation contract §4), except
// the render-only lake depression (lake bed drawn 2.5 m under the water surface).
import { buildChunkArrays, chunkCounts, chunkExtents, chunkEdgeError, chunkVertexRange, rewriteUVs, LOD_STEPS } from './geometry.js';
import { createImagery } from '../imagery/service.js';

// LOD index -> max camera distance (m) to the chunk AABB. Beyond the last entry: coarsest LOD.
const LOD_DIST = [400, 1000, 2200, 4500];
const FOCUS_FULL_RES = 140; // full res for chunks within this 2D distance of ctx.focus (ride)
const HYSTERESIS = 1.12;
const FRAME_BUDGET_MS = 8;
const LOAD_BUDGET_MS = 25;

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
    const grading = {
      uSat: { value: 0.86 },
      uContrast: { value: 0.9 },
      uPivot: { value: 0.16 },
      uDetail: { value: 0.16 },
    };

    function makeMaterial(tex) {
      const m = new THREE.MeshStandardMaterial({
        map: tex || null,
        color: tex ? 0xffffff : 0x8a9a6a,
        roughness: 0.96,
        metalness: 0,
      });
      m.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, grading);
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vTerrWorld;')
          .replace('#include <project_vertex>', '#include <project_vertex>\nvTerrWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', `#include <common>
varying vec3 vTerrWorld;
uniform float uSat, uContrast, uPivot, uDetail;
float terrHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float terrNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(terrHash(i), terrHash(i + vec2(1, 0)), u.x), mix(terrHash(i + vec2(0, 1)), terrHash(i + vec2(1, 1)), u.x), u.y);
}`)
          .replace('#include <map_fragment>', `#include <map_fragment>
{
  vec3 c = diffuseColor.rgb;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, uSat);
  c = max(uPivot + (c - uPivot) * uContrast, 0.0);
  float dist = length(vTerrWorld - cameraPosition);
  float fade = 1.0 - smoothstep(25.0, 140.0, dist);
  if (fade > 0.0) {
    vec2 p = vTerrWorld.xz;
    float n = terrNoise(p * 0.45) * 0.45 + terrNoise(p * 1.9) * 0.35 + terrNoise(p * 7.3) * 0.2;
    c *= 1.0 + (n - 0.5) * 2.0 * uDetail * fade;
  }
  diffuseColor.rgb = c;
}`);
      };
      m.customProgramCacheKey = () => 'terrain-v1';
      return m;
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
      const ext = chunkExtents(hf, cx, cz);
      const mesh = new THREE.Mesh(new THREE.BufferGeometry(), makeMaterial(tex));
      mesh.name = `terrain:${cx}_${cz}`;
      mesh.receiveShadow = true;
      mesh.castShadow = false;
      mesh.matrixAutoUpdate = false;
      mesh.visible = false;
      root.add(mesh);
      chunks.push({
        cx, cz, icx: ic.cx, icz: ic.cz, mesh, tex, rect, ext, centre,
        skirtDepth: chunkEdgeError(hf, cx, cz) + 1,
        lod: -1, want: LOD_STEPS.length - 1, geoms: new Array(LOD_STEPS.length).fill(null),
      });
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
      for (let k = 0; k < LOD_DIST.length; k++) {
        const lim = LOD_DIST[k] * distScale * (ch.lod >= 0 && ch.lod <= k ? HYSTERESIS : 1);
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
      const a = buildChunkArrays(hf, ch.cx, ch.cz, LOD_STEPS[lod], { rect: ch.rect, skirtDepth: ch.skirtDepth });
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
      ch.mesh.geometry = ch.geoms[lod];
      ch.mesh.visible = true;
      const prev = ch.lod;
      ch.lod = lod;
      // keep the cheap coarse LODs cached; free the heavy fine ones once we leave them
      if (prev >= 0 && prev !== lod && prev <= 1 && ch.geoms[prev]) {
        ch.geoms[prev].dispose();
        ch.geoms[prev] = null;
      }
    }

    /** Process pending LOD changes, nearest/finest first, within `budget` ms. Returns #pending. */
    function step(budget) {
      const cam = ctx.camera.getWorldPosition(tmp);
      const pending = [];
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
          ch.mesh.material.map = tex;
          ch.mesh.material.color.set(0xffffff);
          ch.mesh.material.needsUpdate = true;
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
    const instance = {
      root,
      chunks,
      imagery,
      loadMs,
      update(dt, ctx2) {
        imagery?.update?.(dt, ctx2 || ctx);
        step(FRAME_BUDGET_MS);
        refreshImagery();
      },
      /** Debug/perf numbers: triangles per LOD for visible chunks. */
      stats() {
        const s = { chunks: chunks.length, lods: [0, 0, 0, 0, 0], triangles: 0 };
        for (const ch of chunks) {
          if (ch.lod < 0) continue;
          s.lods[ch.lod]++;
          s.triangles += ch.mesh.geometry.userData.triangles || 0;
        }
        return s;
      },
      dispose() {
        scene.remove(root);
        for (const ch of chunks) {
          for (const g of ch.geoms) g?.dispose();
          ch.mesh.material.dispose();
        }
        imagery?.dispose?.();
      },
    };
    return instance;
  },
};
