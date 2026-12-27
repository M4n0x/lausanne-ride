// Stone quay walls along the urban shoreline (Ouchy, Quai de Belgique, harbours).
// The bike rides on the coping (colliders.js), not on the ground's shore cell that slopes into the lake below it.
// Data: public/data/water/quays.bin.gz from pipeline/water/build_quays.py — int16 records
// [x0, z0, x1, z1 (0.05 m), top above lake (cm)], one per 2 m shoreline segment on the water mask's
// sd = 0 line, oriented with the land on the right (inland normal = (−dz, dx)).
// (w19) Those are the walls along the grid's contour. The edges of the harbours that the laser measured (shore.json, quayEdges()) are drawn as they are: a
// face from the bed to the paving and an edge stone as wide as on the photo; the ground, cut along the same line, runs up to it. No slab, no skirt.
// Each segment → a vertical face from the lake bed to the quay top + a coping slab that covers the
// terrain's sloped shore cell behind it + a short skirt under the slab's inland edge (no see-through
// seam where the paving dips below the slab). The top follows the live heightfield (sampled across the
// slab, smoothed along the wall) so the coping sits flush with the promenade even after the terrain is
// re-graded; the baked top is the fallback. One merged mesh, one draw call.

import { loadPbrSet } from '../../core/pbr.js';
import { LIP, quayShape } from './quay-shape.js';
import { EDGE_LIP } from '../shore/layout.js';

const BED = 3.2;         // face bottom below lake level (lake bed is drawn 2.5 m down)
const SKIRT = 1.2;       // skirt depth under the coping's inland edge
const EDGE = 0.55;        // coping stones along the water; behind them the slab is paved in courses
const STONE_TILE = 2.1;   // m, one tile of the stone texture (5 courses of 0.42 m)

const n = (v) => (Number.isInteger(v) ? `${v}.0` : String(v));
const QUAY_PARS = /* glsl */`#include <common>
uniform float uLake;
uniform sampler2D uStone, uStoneN;
varying vec2 vQ;   // metres along the wall; 0 = face, 1 + metres from the edge = coping
varying vec3 vQW;
float qHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float qNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(qHash(i), qHash(i + vec2(1, 0)), f.x), mix(qHash(i + vec2(0, 1)), qHash(i + vec2(1, 1)), f.x), f.y);
}`;
// face: ashlar courses, runs of damp from the coping, algae and a wet band at the water. Coping: one row of long worn
// stones along the edge, paved courses behind it.
const QUAY_COLOR = /* glsl */`#include <color_fragment>
  float qWet = 0.0;
  bool qFace = vQ.y < 0.5;
  float qIn = vQ.y - 1.0;                      // metres in from the water's edge
  bool qEdge = !qFace && qIn < ${n(EDGE)};
  // (dressed stones: 5 courses per tile; the edge row uses one course, stretched to ${n(EDGE)} m)
  vec2 qUv = qFace ? vec2(vQ.x, vQW.y) / ${n(STONE_TILE)}
    : qEdge ? vec2(vQ.x / 3.1, 0.2 * qIn / ${n(EDGE)} + 0.4) : vec2(vQ.x, qIn - ${n(EDGE)}) / ${n(STONE_TILE)} + 0.37;
  // continuous gradients across the jump at the edge row
  vec2 qGx = qEdge ? dFdx(vQ) * vec2(0.3226, ${(0.2 / EDGE).toFixed(4)}) : (qFace ? vec2(dFdx(vQ.x), dFdx(vQW.y)) : dFdx(vQ)) / ${n(STONE_TILE)};
  vec2 qGy = qEdge ? dFdy(vQ) * vec2(0.3226, ${(0.2 / EDGE).toFixed(4)}) : (qFace ? vec2(dFdy(vQ.x), dFdy(vQW.y)) : dFdy(vQ)) / ${n(STONE_TILE)};
  {
    vec3 c = textureGrad(uStone, qUv, qGx, qGy).rgb;
    float grey = dot(c, vec3(0.3333));
    c = mix(vec3(grey), c, 0.55) * vec3(0.99, 1.0, 0.985);          // greyer than the bridges' sandstone
    float big = qNoise(vQW.xz * 0.23 + vQW.y), mid = qNoise(vec2(vQ.x * 1.3, vQW.y * 2.1 + qIn * 3.0));
    if (qFace) {
      float h = vQW.y - uLake;
      c *= 0.62 + 0.34 * big + 0.24 * mid;
      float run = smoothstep(0.52, 0.85, qNoise(vec2(vQ.x * 2.7, vQW.y * 0.35))); // damp running down from the coping
      c *= 1.0 - 0.24 * run;
      float line = 0.16 + 0.22 * big + 0.16 * qNoise(vec2(vQ.x * 3.1, 4.0));    // ragged upper edge of the damp band
      qWet = 1.0 - smoothstep(line * 0.7, line + 0.12, h);
      float weed = 1.0 - smoothstep(0.02, 0.05 + 0.5 * line, h + 0.08 * mid);
      c *= mix(1.0, 0.45, qWet);
      c = mix(c, vec3(0.030, 0.042, 0.018) * (0.6 + 0.8 * mid), weed * 0.92);    // algae
    } else {
      c *= (qEdge ? 0.98 : 0.80) * (0.78 + 0.26 * big + 0.16 * mid);
      c *= 1.0 - 0.30 * smoothstep(0.60, 0.85, qNoise(vQW.xz * 0.9 + 7.0));      // stains
      if (qIn > ${n(EDGE)}) c *= 1.0 - 0.45 * (1.0 - smoothstep(0.0, 0.03 + fwidth(qIn), qIn - ${n(EDGE)}));  // joint behind the row
    }
    diffuseColor.rgb *= c;
  }`;
const QUAY_NORMAL = /* glsl */`#include <normal_fragment_maps>
  {
    vec3 qm = textureGrad(uStoneN, qUv, qGx, qGy).xyz * 2.0 - 1.0;
    vec3 q0 = dFdx(vViewPosition), q1 = dFdy(vViewPosition);
    vec3 qa = cross(q1, normal), qb = cross(normal, q0);
    vec3 qt = qa * qGx.x + qb * qGy.x, qs = qa * qGx.y + qb * qGy.y;
    float qd = max(dot(qt, qt), dot(qs, qs));
    float qk = qd > 0.0 ? -1.3 / sqrt(qd) : 0.0; // vViewPosition points from the surface to the eye: sign flipped
    normal = normalize(qt * qm.x * qk + qs * qm.y * qk + normal * qm.z);
  }`;

/** A measured edge: face, edge stone, its inner side where it stands over the paving, and both ends. */
function edgeStones({ pts: P, stone, up }, lake, put, tris) {
  const back = up + 0.06, row = EDGE * 0.98;                              // (the stone's width always shows one course of the texture)
  let s = 0;
  const at = (p, d) => [p.x + p.nx * d * p.bend, p.z + p.nz * d * p.bend];
  for (let i = 0; i + 1 < P.length; i++) {
    const a = P[i], b = P[i + 1], L = Math.hypot(b.x - a.x, b.z - a.z), nx = -(b.z - a.z) / L, nz = (b.x - a.x) / L, ya = a.y + EDGE_LIP, yb = b.y + EDGE_LIP;
    const [ax, az] = at(a, stone), [bx, bz] = at(b, stone), foot = lake - BED;
    const f = [put(a.x, foot, a.z, -nx, 0, -nz, s, 0), put(b.x, foot, b.z, -nx, 0, -nz, s + L, 0), put(b.x, yb, b.z, -nx, 0, -nz, s + L, 0), put(a.x, ya, a.z, -nx, 0, -nz, s, 0)];
    tris(f[0], f[2], f[1], f[0], f[3], f[2]);
    const t = [put(a.x, ya, a.z, 0, 1, 0, s, 1), put(b.x, yb, b.z, 0, 1, 0, s + L, 1), put(bx, yb, bz, 0, 1, 0, s + L, 1 + row), put(ax, ya, az, 0, 1, 0, s, 1 + row)];
    tris(t[0], t[2], t[1], t[0], t[3], t[2]);
    const k = [put(ax, ya - back, az, nx, 0, nz, s, 0), put(bx, yb - back, bz, nx, 0, nz, s + L, 0), put(bx, yb, bz, nx, 0, nz, s + L, 0), put(ax, ya, az, nx, 0, nz, s, 0)];
    tris(k[0], k[1], k[2], k[0], k[2], k[3]);
    s += L;
  }
  for (const [p, q] of [[P[0], P[1]], [P.at(-1), P.at(-2)]]) {
    const l = Math.hypot(p.x - q.x, p.z - q.z), tx = (p.x - q.x) / l, tz = (p.z - q.z) / l, y = p.y + EDGE_LIP, [x, z] = at(p, stone), foot = lake - BED;
    const c = [put(p.x, foot, p.z, tx, 0, tz, 0, 0), put(p.x, y, p.z, tx, 0, tz, 0, 0), put(x, y, z, tx, 0, tz, stone, 0), put(x, foot, z, tx, 0, tz, stone, 0)];
    if (p.nz * tx - p.nx * tz > 0) tris(c[0], c[1], c[2], c[0], c[2], c[3]); else tris(c[0], c[2], c[1], c[0], c[3], c[2]);
  }
}

export function createQuayWalls(THREE, buffer, { lake, heightfield = null, measured = 0, edges = [] }) {
  const { rec, n, topAt, inlandAt, faceAt, reachAt } = quayShape(buffer, { lake, heightfield, measured });
  const own = edges.reduce((c, e) => c + e.pts.length + 1, 0);           // pieces and ends of the measured edges
  const key = (x, z) => `${x},${z}`;

  const pos = new Float32Array((n + own) * 16 * 3);  // 12 per segment + 4 per chain-end cap (≤ 2 per segment)
  const nor = new Float32Array((n + own) * 16 * 3);
  const uvs = new Float32Array((n + own) * 16 * 2); // (along-wall metres, 0 = face / 1 + metres from the water's edge = cap)
  const idx = new Uint32Array((n + own) * 24);
  let v = 0, ii = 0;
  const put = (x, y, z, nx, ny, nz, u, w) => {
    pos[v * 3] = x; pos[v * 3 + 1] = y; pos[v * 3 + 2] = z;
    nor[v * 3] = nx; nor[v * 3 + 1] = ny; nor[v * 3 + 2] = nz;
    uvs[v * 2] = u; uvs[v * 2 + 1] = w;
    return v++;
  };
  for (let k = 0; k < n; k++) {
    const o = k * 5;
    const x0 = rec[o] * 0.05, z0 = rec[o + 1] * 0.05, x1 = rec[o + 2] * 0.05, z1 = rec[o + 3] * 0.05;
    const dx = x1 - x0, dz = z1 - z0, len = Math.hypot(dx, dz);
    if (len < 1e-3) continue;
    const ux0 = x0 * dx / len + z0 * dz / len;       // along-wall coordinate (for block joints)
    const ux1 = ux0 + len;
    const t0 = lake + topAt(rec[o], rec[o + 1]) + LIP, t1 = lake + topAt(rec[o + 2], rec[o + 3]) + LIP;
    const [ax, az] = inlandAt(rec[o], rec[o + 1]), [bx, bz] = inlandAt(rec[o + 2], rec[o + 3]);
    const fa = faceAt(rec[o], rec[o + 1]), fb = faceAt(rec[o + 2], rec[o + 3]), ra = reachAt(rec[o], rec[o + 1]), rb = reachAt(rec[o + 2], rec[o + 3]);
    const fx0 = x0 - ax * fa, fz0 = z0 - az * fa, fx1 = x1 - bx * fb, fz1 = z1 - bz * fb;
    // face (normal towards the water)
    const a = put(fx0, lake - BED, fz0, -ax, 0, -az, ux0, 0);
    const b = put(fx1, lake - BED, fz1, -bx, 0, -bz, ux1, 0);
    const c = put(fx1, t1, fz1, -bx, 0, -bz, ux1, 0);
    const d = put(fx0, t0, fz0, -ax, 0, -az, ux0, 0);
    idx[ii++] = a; idx[ii++] = c; idx[ii++] = b; idx[ii++] = a; idx[ii++] = d; idx[ii++] = c; // CCW seen from the water
    // coping slab
    const e = put(fx0, t0, fz0, 0, 1, 0, ux0, 1);
    const f = put(fx1, t1, fz1, 0, 1, 0, ux1, 1);
    const g = put(x1 + bx * rb, t1, z1 + bz * rb, 0, 1, 0, ux1, 1 + fb + rb);
    const h = put(x0 + ax * ra, t0, z0 + az * ra, 0, 1, 0, ux0, 1 + fa + ra);
    idx[ii++] = e; idx[ii++] = g; idx[ii++] = f; idx[ii++] = e; idx[ii++] = h; idx[ii++] = g; // CCW from above
    // skirt under the inland edge (normal inland), hidden wherever the paving meets the slab
    const sh = put(x0 + ax * ra, t0, z0 + az * ra, ax, 0, az, ux0, 0);
    const sg = put(x1 + bx * rb, t1, z1 + bz * rb, bx, 0, bz, ux1, 0);
    const shb = put(x0 + ax * ra, t0 - SKIRT, z0 + az * ra, ax, 0, az, ux0, 0);
    const sgb = put(x1 + bx * rb, t1 - SKIRT, z1 + bz * rb, bx, 0, bz, ux1, 0);
    idx[ii++] = shb; idx[ii++] = sgb; idx[ii++] = sg; idx[ii++] = shb; idx[ii++] = sg; idx[ii++] = sh;
  }
  // chain ends: close the wall's cross-section (face → coping → skirt) so a quay never ends as an open shell
  const deg = new Map();
  for (let k = 0; k < n; k++) {
    const o = k * 5;
    for (const kk of [key(rec[o], rec[o + 1]), key(rec[o + 2], rec[o + 3])]) deg.set(kk, (deg.get(kk) || 0) + 1);
  }
  for (let k = 0; k < n; k++) {
    const o = k * 5;
    for (const [e, f] of [[0, 2], [2, 0]]) {
      const ea = rec[o + e], eb = rec[o + e + 1];
      if (deg.get(key(ea, eb)) !== 1) continue;
      const x = ea * 0.05, z = eb * 0.05, ox = rec[o + f] * 0.05, oz = rec[o + f + 1] * 0.05;
      let tx = x - ox, tz = z - oz; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl; // outward, along the wall
      const [ix, iz] = inlandAt(ea, eb), fo = faceAt(ea, eb), re = reachAt(ea, eb), t = lake + topAt(ea, eb) + LIP;
      const u = x * tx + z * tz;
      const p0 = put(x - ix * fo, lake - BED, z - iz * fo, tx, 0, tz, u, 0);
      const p1 = put(x - ix * fo, t, z - iz * fo, tx, 0, tz, u, 0);
      const p2 = put(x + ix * re, t, z + iz * re, tx, 0, tz, u, 0);
      const p3 = put(x + ix * re, t - SKIRT, z + iz * re, tx, 0, tz, u, 0);
      // winding: (p1 − p0) × (p2 − p0) ∝ (iz, 0, −ix); CCW seen from outside when that points along +t
      if (iz * tx - ix * tz > 0) { idx[ii++] = p0; idx[ii++] = p1; idx[ii++] = p2; idx[ii++] = p0; idx[ii++] = p2; idx[ii++] = p3; }
      else { idx[ii++] = p0; idx[ii++] = p2; idx[ii++] = p1; idx[ii++] = p0; idx[ii++] = p3; idx[ii++] = p2; }
    }
  }
  for (const e of edges) edgeStones(e, lake, put, (...q) => { for (const i of q) idx[ii++] = i; });
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(pos.subarray(0, v * 3), 3));
  geom.setAttribute('normal', new THREE.BufferAttribute(nor.subarray(0, v * 3), 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(uvs.subarray(0, v * 2), 2));
  geom.setIndex(new THREE.BufferAttribute(idx.subarray(0, ii), 1));
  geom.computeBoundingBox();
  geom.computeBoundingSphere();

  // stone: the dressed ashlar the bridges use (public/data/materials/road-dressed). One texel until it is loaded, then the
  // images are swapped: no second shader.
  const texel = (r, g, b, srgb) => {
    const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  const blank = [texel(153, 143, 130, true), texel(128, 128, 255, false)];
  const uniforms = { uLake: { value: lake }, uStone: { value: blank[0] }, uStoneN: { value: blank[1] } };
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0, side: THREE.FrontSide });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vQ;\nvarying vec3 vQW;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvQ = uv;\nvQW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', QUAY_PARS)
      .replace('#include <color_fragment>', QUAY_COLOR)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(0.92, 0.35, qWet);')
      .replace('#include <normal_fragment_maps>', QUAY_NORMAL);
  };
  mat.customProgramCacheKey = () => 'water-quays-v3';

  const mesh = new THREE.Mesh(geom, mat);
  mesh.name = 'water:quays';
  mesh.castShadow = false;
  return {
    mesh,
    count: n, measured: edges.length,
    /** Swap the stone texture in when it arrives (after `ready`). */
    async loadStone(ctx) {
      const set = await loadPbrSet(ctx, 'road-dressed', { slots: ['map', 'normalMap'] });
      if (!set?.maps?.map) return;
      uniforms.uStone.value = set.maps.map;
      if (set.maps.normalMap) uniforms.uStoneN.value = set.maps.normalMap;
    },
    dispose() { geom.dispose(); mat.dispose(); for (const t of blank) t.dispose(); },
  };
}

export { dropFragments } from './quay-shape.js';
export default createQuayWalls;
