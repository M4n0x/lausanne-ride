// Stone quay walls along the urban shoreline (Ouchy, Quai de Belgique, harbours). Visual only.
// Data: public/data/water/quays.bin.gz from pipeline/water/build_quays.py — int16 records
// [x0, z0, x1, z1 (0.05 m), top above lake (cm)], one per 2 m shoreline segment on the water mask's
// sd = 0 line, oriented with the land on the right (inland normal = (−dz, dx)).
// Each segment → a vertical face from the lake bed to the quay top + a coping slab that covers the
// terrain's sloped shore cell behind it + a short skirt under the slab's inland edge (no see-through
// seam where the paving dips below the slab). The top follows the live heightfield (sampled across the
// slab, smoothed along the wall) so the coping sits flush with the promenade even after the terrain is
// re-graded; the baked top is the fallback. One merged mesh, one draw call.

const FACE_OUT = 0.08;   // face sits this far on the water side of the sd = 0 line
const CAP_IN = 1.7;      // coping reaches this far inland (past the first land vertex)
const BED = 3.2;         // face bottom below lake level (lake bed is drawn 2.5 m down)
const LIP = 0.04;        // coping above the sampled ground
const SKIRT = 1.2;       // skirt depth under the coping's inland edge

export function createQuayWalls(THREE, buffer, { lake, heightfield = null }) {
  const rec = new Int16Array(buffer);
  const n = Math.floor(rec.length / 5);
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
    for (const [kk, t] of top) acc.set(kk, { s: t, c: 1 });
  }

  const pos = new Float32Array(n * 12 * 3);
  const nor = new Float32Array(n * 12 * 3);
  const uvs = new Float32Array(n * 12 * 2); // (along-wall metres, 0 = face / 1 = cap)
  const idx = new Uint32Array(n * 18);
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
    const fx0 = x0 - ax * FACE_OUT, fz0 = z0 - az * FACE_OUT, fx1 = x1 - bx * FACE_OUT, fz1 = z1 - bz * FACE_OUT;
    // face (normal towards the water)
    const a = put(fx0, lake - BED, fz0, -ax, 0, -az, ux0, 0);
    const b = put(fx1, lake - BED, fz1, -bx, 0, -bz, ux1, 0);
    const c = put(fx1, t1, fz1, -bx, 0, -bz, ux1, 0);
    const d = put(fx0, t0, fz0, -ax, 0, -az, ux0, 0);
    idx[ii++] = a; idx[ii++] = c; idx[ii++] = b; idx[ii++] = a; idx[ii++] = d; idx[ii++] = c; // CCW seen from the water
    // coping slab
    const e = put(fx0, t0, fz0, 0, 1, 0, ux0, 1);
    const f = put(fx1, t1, fz1, 0, 1, 0, ux1, 1);
    const g = put(x1 + bx * CAP_IN, t1, z1 + bz * CAP_IN, 0, 1, 0, ux1, 1);
    const h = put(x0 + ax * CAP_IN, t0, z0 + az * CAP_IN, 0, 1, 0, ux0, 1);
    idx[ii++] = e; idx[ii++] = g; idx[ii++] = f; idx[ii++] = e; idx[ii++] = h; idx[ii++] = g; // CCW from above
    // skirt under the inland edge (normal inland), hidden wherever the paving meets the slab
    const sh = put(x0 + ax * CAP_IN, t0, z0 + az * CAP_IN, ax, 0, az, ux0, 0);
    const sg = put(x1 + bx * CAP_IN, t1, z1 + bz * CAP_IN, bx, 0, bz, ux1, 0);
    const shb = put(x0 + ax * CAP_IN, t0 - SKIRT, z0 + az * CAP_IN, ax, 0, az, ux0, 0);
    const sgb = put(x1 + bx * CAP_IN, t1 - SKIRT, z1 + bz * CAP_IN, bx, 0, bz, ux1, 0);
    idx[ii++] = shb; idx[ii++] = sgb; idx[ii++] = sg; idx[ii++] = shb; idx[ii++] = sg; idx[ii++] = sh;
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(pos.subarray(0, v * 3), 3));
  geom.setAttribute('normal', new THREE.BufferAttribute(nor.subarray(0, v * 3), 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(uvs.subarray(0, v * 2), 2));
  geom.setIndex(new THREE.BufferAttribute(idx.subarray(0, ii), 1));
  geom.computeBoundingBox();
  geom.computeBoundingSphere();

  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0, side: THREE.FrontSide });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uLake = { value: lake };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vQ;\nvarying vec3 vQW;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvQ = uv;\nvQW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float uLake;
varying vec2 vQ;
varying vec3 vQW;
float qHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  float dist = length(vQW - cameraPosition);
  float aa = clamp(dist * 0.004, 0.02, 0.5); // joint width grows with distance (no aliasing)
  vec3 stone = vec3(0.60, 0.56, 0.49);       // molasse / limestone (linear)
  if (vQ.y < 0.5) {
    // face: 0.42 m courses, 1.1 m blocks, staggered
    float row = floor(vQW.y / 0.42);
    float u = vQ.x / 1.1 + 0.5 * mod(row, 2.0);
    float blk = qHash(vec2(floor(u), row));
    float jy = abs(fract(vQW.y / 0.42) - 0.5) * 2.0;
    float jx = abs(fract(u) - 0.5) * 2.0;
    float joint = max(smoothstep(1.0 - aa * 0.25, 1.0, jy), smoothstep(1.0 - aa * 0.1, 1.0, jx));
    vec3 c = stone * (0.82 + 0.3 * blk);
    c = mix(c, stone * 0.45, joint * (1.0 - smoothstep(60.0, 250.0, dist)));
    // wet, algae-dark band at the waterline; darker below
    float wet = 1.0 - smoothstep(uLake + 0.05, uLake + 0.45, vQW.y);
    c = mix(c, vec3(0.16, 0.18, 0.13), wet * 0.75);
    diffuseColor.rgb *= c;
  } else {
    // coping: lighter slabs, 1.3 m long
    float blk = qHash(vec2(floor(vQ.x / 1.3), 7.0));
    float jx = abs(fract(vQ.x / 1.3) - 0.5) * 2.0;
    vec3 c = vec3(0.70, 0.66, 0.59) * (0.9 + 0.15 * blk);
    c = mix(c, c * 0.6, smoothstep(1.0 - aa * 0.08, 1.0, jx) * (1.0 - smoothstep(40.0, 160.0, dist)));
    diffuseColor.rgb *= c;
  }
}`);
  };
  mat.customProgramCacheKey = () => 'water-quays-v2';

  const mesh = new THREE.Mesh(geom, mat);
  mesh.name = 'water:quays';
  mesh.castShadow = false;
  return {
    mesh,
    count: n,
    dispose() { geom.dispose(); mat.dispose(); },
  };
}

export default createQuayWalls;
