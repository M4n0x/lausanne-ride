// Stone quay walls along the urban shoreline (Ouchy, Quai de Belgique, harbours). Visual only.
// Data: public/data/water/quays.bin.gz from pipeline/water/build_quays.py — int16 records
// [x0, z0, x1, z1 (0.05 m), top above lake (cm)], one per 2 m shoreline segment on the water mask's
// sd = 0 line, oriented with the land on the right (inland normal = (−dz, dx)).
// Each segment → a vertical face from the lake bed to the quay top + a coping slab that covers the
// terrain's sloped shore cell behind it + a short skirt under the slab's inland edge (no see-through
// seam where the paving dips below the slab). The top follows the live heightfield (sampled across the
// slab, smoothed along the wall) so the coping sits flush with the promenade even after the terrain is
// re-graded; the baked top is the fallback. One merged mesh, one draw call.

import { loadPbrSet } from '../../core/pbr.js';

const FACE_OUT = 0.08;   // face sits this far on the water side of the sd = 0 line
const FACE_MAX = 1.2;   // …or up to this far out where the terrain's shore cell is still above the lake
const CAP_IN = 1.7;      // coping reaches this far inland (past the first land vertex)
const BED = 3.2;         // face bottom below lake level (lake bed is drawn 2.5 m down)
const LIP = 0.04;        // coping above the sampled ground
const SKIRT = 1.2;       // skirt depth under the coping's inland edge
const SPREAD_MAX = 0.25; // …and borrows at most this much from its neighbours (a level ledge, not a kerb)
const RAISE_MAX = 0.9;   // the coping rises at most this far above the slab's mean ground to cover the shore cell…
const PROM_MAX = 0.3;    // …and never more than this above the promenade behind the slab (w13, ouchy-w13-01: the
                         // raise left the coping up to 0.8 m above the path on narrow jetties; the terrain bake now
                         // levels the shore vertices under the slab, pipeline/terrain/surface_polish.py quay_shore)
const EDGE = 0.55;        // coping stones along the water; behind them the slab is paved in courses
const STONE_TILE = 2.1;   // m, one tile of the stone texture (5 courses of 0.42 m)
const PROM_AT = 2.6;     // promenade sample: this far inland of the quay line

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

export function createQuayWalls(THREE, buffer, { lake, heightfield = null }) {
  const { rec, n } = dropFragments(new Int16Array(buffer));
  // continuous tops: average the top of segments that share an endpoint
  const acc = new Map();
  const key = (x, z) => `${x},${z}`;
  for (let k = 0; k < n; k++) {
    const o = k * 5, t = rec[o + 4] / 100;
    for (const [a, b] of [[rec[o], rec[o + 1]], [rec[o + 2], rec[o + 3]]]) {
      const kk = key(a, b); const e = acc.get(kk);
      if (e) { e.s += t; e.c++; } else acc.set(kk, { s: t, c: 1 });
    }
  }
  const topAt = (a, b) => { const e = acc.get(key(a, b)); return e.s / e.c; };
  const nrm = new Map();
  for (let k = 0; k < n; k++) {
    const o = k * 5;
    const dx = rec[o + 2] - rec[o], dz = rec[o + 3] - rec[o + 1], l = Math.hypot(dx, dz) || 1;
    for (const kk of [key(rec[o], rec[o + 1]), key(rec[o + 2], rec[o + 3])]) {
      const e = nrm.get(kk);
      if (e) { e[0] += -dz / l; e[1] += dx / l; } else nrm.set(kk, [-dz / l, dx / l]);
    }
  }
  const inlandAt = (a, b) => { const e = nrm.get(key(a, b)); const l = Math.hypot(e[0], e[1]) || 1; return [e[0] / l, e[1] / l]; };

  // tops from the live terrain: mean ground across the slab, then 3 passes of neighbour smoothing along
  // the wall (endpoints shared by segments)
  // face offset per endpoint: past the line where the terrain's shore cell drops under the lake, so its
  // triangles can't stand proud of the face at the waterline (≤ FACE_MAX)
  const faceOut = new Map();
  if (heightfield?.getHeight) {
    const raw = new Map();
    const push = (kk, d) => { if (d > (raw.get(kk) ?? FACE_OUT)) raw.set(kk, d); };
    for (let k = 0; k < n; k++) {
      const o = k * 5, ka = key(rec[o], rec[o + 1]), kb = key(rec[o + 2], rec[o + 3]);
      const [ax, az] = inlandAt(rec[o], rec[o + 1]), [bx, bz] = inlandAt(rec[o + 2], rec[o + 3]);
      const x0 = rec[o] * 0.05, z0 = rec[o + 1] * 0.05, x1 = rec[o + 2] * 0.05, z1 = rec[o + 3] * 0.05;
      for (let f = 0; f <= 4; f++) {
        const t = f / 4, ix = ax + (bx - ax) * t, iz = az + (bz - az) * t;
        let out = FACE_OUT;
        for (let d = FACE_OUT; d <= FACE_MAX; d += 0.1) {
          if (heightfield.getHeight(x0 + (x1 - x0) * t - ix * d, z0 + (z1 - z0) * t - iz * d) > lake - 0.03) out = d + 0.1;
        }
        if (t <= 0.5) push(ka, Math.min(FACE_MAX, out));
        if (t >= 0.5) push(kb, Math.min(FACE_MAX, out));
      }
    }
    // spread along the wall (never below the raw need) so the face line doesn't jog in and out
    const adj = new Map();
    for (let k = 0; k < n; k++) {
      const o = k * 5, ka = key(rec[o], rec[o + 1]), kb = key(rec[o + 2], rec[o + 3]);
      if (!adj.has(ka)) adj.set(ka, []);
      if (!adj.has(kb)) adj.set(kb, []);
      adj.get(ka).push(kb); adj.get(kb).push(ka);
    }
    let cur = new Map([...adj.keys()].map((kk) => [kk, raw.get(kk) ?? FACE_OUT]));
    for (let it = 0; it < 4; it++) {
      const next = new Map();
      for (const [kk, d] of cur) {
        let s = d * 2, c = 2;
        for (const m of adj.get(kk)) { s += cur.get(m); c++; }
        next.set(kk, Math.max(raw.get(kk) ?? FACE_OUT, s / c));
      }
      cur = next;
    }
    for (const [kk, d] of cur) faceOut.set(kk, d);
  }
  const faceAt = (a, b) => faceOut.get(key(a, b)) ?? FACE_OUT;

  if (heightfield?.getHeight) {
    const nb = new Map();
    for (let k = 0; k < n; k++) {
      const o = k * 5, ka = key(rec[o], rec[o + 1]), kb = key(rec[o + 2], rec[o + 3]);
      if (!nb.has(ka)) nb.set(ka, []);
      if (!nb.has(kb)) nb.set(kb, []);
      nb.get(ka).push(kb); nb.get(kb).push(ka);
    }
    let top = new Map();
    for (const kk of acc.keys()) {
      const [a, b] = kk.split(',').map(Number);
      const [ix, iz] = inlandAt(a, b);
      const x = a * 0.05, z = b * 0.05;
      let g = 0;
      for (const d of [0.5, 1.0, 1.6]) g += heightfield.getHeight(x + ix * d, z + iz * d);
      g = g / 3 - lake;
      top.set(kk, Number.isFinite(g) ? Math.min(6, Math.max(0.3, g)) : topAt(a, b));
    }
    for (let it = 0; it < 3; it++) {
      const next = new Map();
      for (const [kk, t] of top) {
        const ns = nb.get(kk) || [];
        let s = t * 2, c = 2;
        for (const m of ns) { s += top.get(m); c++; }
        next.set(kk, s / c);
      }
      top = next;
    }
    // floor: the highest terrain under the slab (the mean sits below the shore cell's land vertices, whose
    // triangles then poke through the coping as green teeth). Sampled across the slab at both ends and
    // along the segment; a rise of more than RAISE_MAX over the mean is a real step (terrace, stairs) and
    // is left to the terrain.
    const floor = new Map();
    const lift = (kk, g) => { if (Number.isFinite(g) && g > (floor.get(kk) ?? -1e9)) floor.set(kk, g); };
    for (let k = 0; k < n; k++) {
      const o = k * 5, ka = key(rec[o], rec[o + 1]), kb = key(rec[o + 2], rec[o + 3]);
      const [ax, az] = inlandAt(rec[o], rec[o + 1]), [bx, bz] = inlandAt(rec[o + 2], rec[o + 3]);
      const x0 = rec[o] * 0.05, z0 = rec[o + 1] * 0.05, x1 = rec[o + 2] * 0.05, z1 = rec[o + 3] * 0.05;
      let mA = -1e9, mB = -1e9;
      for (let f = 0; f <= 4; f++) {
        const t = f / 4, ix = ax + (bx - ax) * t, iz = az + (bz - az) * t;
        for (let d = -FACE_OUT; d <= CAP_IN + 1e-6; d += (CAP_IN + FACE_OUT) / 6) {
          const g = heightfield.getHeight(x0 + (x1 - x0) * t + ix * d, z0 + (z1 - z0) * t + iz * d) - lake;
          if (t <= 0.5) mA = Math.max(mA, g);
          if (t >= 0.5) mB = Math.max(mB, g);
        }
      }
      lift(ka, mA); lift(kb, mB);
    }
    // need[k]: the floor where it's within RAISE_MAX of the mean; spread 3 hops (~6 m) each way along the
    // wall (≤ SPREAD_MAX above the local floor) and smoothed, so recurring shore-cell teeth give a level
    // ledge, not a row of humps
    // cap[k]: the promenade behind the slab + PROM_MAX (never below the slab's mean)
    const cap = new Map();
    for (const kk of top.keys()) {
      const [a, b] = kk.split(',').map(Number);
      const [ix, iz] = inlandAt(a, b);
      const g = heightfield.getHeight(a * 0.05 + ix * PROM_AT, b * 0.05 + iz * PROM_AT) - lake;
      cap.set(kk, Math.max(top.get(kk), Number.isFinite(g) ? g + PROM_MAX : Infinity));
    }
    let need = new Map();
    for (const [kk, t] of top) {
      const f = floor.get(kk);
      need.set(kk, f !== undefined && f <= t + RAISE_MAX ? Math.max(t, Math.min(f, cap.get(kk))) : t);
    }
    const hard = new Map(need);
    for (let it = 0; it < 3; it++) {
      const next = new Map();
      for (const [kk, t] of need) {
        let m = t;
        for (const o of nb.get(kk) || []) m = Math.max(m, Math.min(need.get(o), top.get(kk) + RAISE_MAX, hard.get(kk) + SPREAD_MAX, cap.get(kk)));
        next.set(kk, m);
      }
      need = next;
    }
    for (let it = 0; it < 3; it++) {
      const next = new Map();
      for (const [kk, t] of need) {
        const ns = nb.get(kk) || [];
        let s = t * 2, c = 2;
        for (const m of ns) { s += need.get(m); c++; }
        next.set(kk, Math.max(hard.get(kk), Math.min(s / c, cap.get(kk))));
      }
      need = next;
    }
    for (const [kk, v] of need) acc.set(kk, { s: Math.min(6, Math.max(0.3, v)), c: 1 });
  }

  const pos = new Float32Array(n * 16 * 3);  // 12 per segment + 4 per chain-end cap (≤ 2 per segment)
  const nor = new Float32Array(n * 16 * 3);
  const uvs = new Float32Array(n * 16 * 2); // (along-wall metres, 0 = face / 1 + metres from the water's edge = cap)
  const idx = new Uint32Array(n * 24);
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
    const fa = faceAt(rec[o], rec[o + 1]), fb = faceAt(rec[o + 2], rec[o + 3]);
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
    const g = put(x1 + bx * CAP_IN, t1, z1 + bz * CAP_IN, 0, 1, 0, ux1, 1 + fb + CAP_IN);
    const h = put(x0 + ax * CAP_IN, t0, z0 + az * CAP_IN, 0, 1, 0, ux0, 1 + fa + CAP_IN);
    idx[ii++] = e; idx[ii++] = g; idx[ii++] = f; idx[ii++] = e; idx[ii++] = h; idx[ii++] = g; // CCW from above
    // skirt under the inland edge (normal inland), hidden wherever the paving meets the slab
    const sh = put(x0 + ax * CAP_IN, t0, z0 + az * CAP_IN, ax, 0, az, ux0, 0);
    const sg = put(x1 + bx * CAP_IN, t1, z1 + bz * CAP_IN, bx, 0, bz, ux1, 0);
    const shb = put(x0 + ax * CAP_IN, t0 - SKIRT, z0 + az * CAP_IN, ax, 0, az, ux0, 0);
    const sgb = put(x1 + bx * CAP_IN, t1 - SKIRT, z1 + bz * CAP_IN, bx, 0, bz, ux1, 0);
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
      const [ix, iz] = inlandAt(ea, eb), fo = faceAt(ea, eb), t = lake + topAt(ea, eb) + LIP;
      const u = x * tx + z * tz;
      const p0 = put(x - ix * fo, lake - BED, z - iz * fo, tx, 0, tz, u, 0);
      const p1 = put(x - ix * fo, t, z - iz * fo, tx, 0, tz, u, 0);
      const p2 = put(x + ix * CAP_IN, t, z + iz * CAP_IN, tx, 0, tz, u, 0);
      const p3 = put(x + ix * CAP_IN, t - SKIRT, z + iz * CAP_IN, tx, 0, tz, u, 0);
      // winding: (p1 − p0) × (p2 − p0) ∝ (iz, 0, −ix); CCW seen from outside when that points along +t
      if (iz * tx - ix * tz > 0) { idx[ii++] = p0; idx[ii++] = p1; idx[ii++] = p2; idx[ii++] = p0; idx[ii++] = p2; idx[ii++] = p3; }
      else { idx[ii++] = p0; idx[ii++] = p2; idx[ii++] = p1; idx[ii++] = p0; idx[ii++] = p3; idx[ii++] = p2; }
    }
  }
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
    count: n,
    /** Swap the stone texture in when it arrives (after `ready`). */
    async loadStone(ctx) {
      const set = await loadPbrSet(ctx, 'road-dressed');
      if (!set?.maps?.map) return;
      uniforms.uStone.value = set.maps.map;
      if (set.maps.normalMap) uniforms.uStoneN.value = set.maps.normalMap;
    },
    dispose() { geom.dispose(); mat.dispose(); for (const t of blank) t.dispose(); },
  };
}

// Drop isolated quay fragments: chains (segments joined at shared endpoints) shorter than MIN_CHAIN metres are
// marching-squares noise around a water notch or a stray mask cell, not a quay (they read as floating slabs).
const MIN_CHAIN = 14;
export function dropFragments(rec) {
  const n = Math.floor(rec.length / 5);
  const parent = new Int32Array(n).map((_, i) => i);
  const find = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
  const at = new Map();
  for (let k = 0; k < n; k++) {
    const o = k * 5;
    for (const kk of [`${rec[o]},${rec[o + 1]}`, `${rec[o + 2]},${rec[o + 3]}`]) {
      const j = at.get(kk);
      if (j === undefined) at.set(kk, k); else parent[find(k)] = find(j);
    }
  }
  const len = new Float64Array(n);
  for (let k = 0; k < n; k++) {
    const o = k * 5;
    len[find(k)] += Math.hypot(rec[o + 2] - rec[o], rec[o + 3] - rec[o + 1]) * 0.05;
  }
  const keep = [];
  for (let k = 0; k < n; k++) if (len[find(k)] >= MIN_CHAIN) keep.push(k);
  if (keep.length === n) return { rec, n };
  const out = new Int16Array(keep.length * 5);
  keep.forEach((k, i) => out.set(rec.subarray(k * 5, k * 5 + 5), i * 5));
  return { rec: out, n: keep.length };
}

export default createQuayWalls;
