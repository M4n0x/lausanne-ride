// Tree pits: where a trunk rises out of asphalt, slabs or setts, the paving is open round it: a bed of earth or fine gravel with a thin edging,
// an iron grate on squares, or a long island of grass (the quay). Which trees, how large and how turned: pipeline/trees/pits.mjs (trees/pits.bin.gz). encodePits, parsePits and cornersOf are Node-safe.
//
// pits.bin: 'CMP1' | u16 trees | u16 pits | u32 mark of the trees they belong to | then one after the other for all pits: u8 low, u8 high byte of the tree's
// number, u8 heading (half turns / 256), 4 x u8 reach from the trunk (left, right, back, ahead; 5 cm), u8 look, 9 x i8 height over the ground (5 mm; row by row, 3 x 3).
export const PITS_FILE = 'trees/pits.bin.gz';
export const PIT_DIST = 80;                                  // m: not drawn beyond
export const FILL = { earth: 0, gravel: 1, grate: 2, grass: 3 }, STEEL = 4;   // look = fill, + 4: edged with flat steel, else with granite setts
const CAPACITY = 256, ROWS = 17, REACH = 0.05, RISE = 0.005;

/** A number that changes when a tree moves, comes or goes: pits of other trees are not drawn. */
export function markOf(trees) {
  let h = 2166136261;
  for (const t of trees) for (const v of [Math.round(t.x * 10), Math.round(t.z * 10)]) h = Math.imul(h ^ (v & 0xffff), 16777619) >>> 0;
  return h;
}

/** pits: [{ tree, heading 0..π, reach: [left, right, back, ahead] m, look, rise: [9] m over the ground }], in the order of the trees */
export function encodePits(pits, trees) {
  const n = pits.length, out = new Uint8Array(12 + n * ROWS), dv = new DataView(out.buffer);
  out.set([67, 77, 80, 49]); dv.setUint16(4, trees.length, true); dv.setUint16(6, n, true); dv.setUint32(8, markOf(trees), true);
  pits.forEach((p, i) => {
    [p.tree & 255, p.tree >> 8, Math.round(p.heading / Math.PI * 256) & 255, ...p.reach.map((v) => Math.round(v / REACH)), p.look, ...p.rise.map((v) => Math.max(-128, Math.min(127, Math.round(v / RISE))) & 255)]
      .forEach((v, k) => { out[12 + k * n + i] = v; });
  });
  return out;
}

export function parsePits(buf, trees) {
  const u8 = new Uint8Array(buf), dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  if (dv.getUint32(0, true) !== 0x31504d43) throw new Error('trees: not a file of pits');
  if (dv.getUint16(4, true) !== trees.length || dv.getUint32(8, true) !== markOf(trees)) throw new Error('trees: pits of other trees, run pipeline/trees/pits.mjs');
  const n = dv.getUint16(6, true), at = (k, i) => u8[12 + k * n + i];
  return Array.from({ length: n }, (_, i) => ({ tree: at(0, i) | (at(1, i) << 8), heading: at(2, i) * Math.PI / 256, reach: [3, 4, 5, 6].map((k) => at(k, i) * REACH), look: at(7, i),
    rise: Array.from({ length: 9 }, (__, k) => ((at(8 + k, i) << 24) >> 24) * RISE) }));
}

/** The 3 x 3 corners of a pit at (x, z), as [x, z, metres right of the trunk, metres ahead of it] */
export function cornersOf({ heading, reach: [l, r, b, f] }, x, z) {
  const c = Math.cos(heading), s = Math.sin(heading), out = [];
  for (const v of [-b, (f - b) / 2, f]) for (const u of [-l, (r - l) / 2, r]) out.push([x + c * u + s * v, z + s * u - c * v, u, v]);
  return out;
}
const TRIS = [0, 1, 3, 4].flatMap((k) => [k, k + 1, k + 4, k, k + 4, k + 3]);

const HEAD = /* glsl */`
varying vec4 vEdge; varying vec3 vPit; varying vec2 vPitW;`;
const LOOKS = /* glsl */`
uniform sampler2D uSoil, uGravel;
vec3 pitColour(out float iron) {
  float d = min(min(vEdge.x, vEdge.y), min(vEdge.z, vEdge.w)), px = max(fwidth(d), 1e-4), look = floor(vPit.z + 0.5);
  bool steel = look > 3.5; float fill = steel ? look - 4.0 : look, r = length(vPit.xy);
  vec3 soil = texture2D(uSoil, vPitW * 0.71).rgb, grit = texture2D(uGravel, vPitW * 1.13).rgb;
  float patchy = smoothstep(0.25, 0.75, texture2D(uSoil, vPitW * 0.19).g * 3.0);
  // trodden earth with some grit in it; fine gravel
  vec3 c = fill < 0.5 ? mix(soil * 0.95, grit * 0.55, 0.25 + 0.25 * patchy) : grit * 0.72;
  c = mix(vec3(dot(c, vec3(0.3, 0.6, 0.1))), c, fill < 0.5 ? 0.6 : 0.45) * (0.8 + 0.4 * patchy);      // the city's dust on it: greyer than the pictures
  iron = 0.0;
  float w = steel ? 0.012 : 0.09;
  if (fill > 2.5) {                    // trodden grass with bare earth round the trunk
    float blades = texture2D(uGravel, vPitW * 2.7).g * 2.2, bare = smoothstep(0.62, 0.3, r + 0.25 * patchy);
    c = mix(vec3(0.082, 0.125, 0.034) * (0.55 + 0.6 * blades) * (0.75 + 0.5 * patchy), c, clamp(bare + 0.12, 0.0, 1.0));
  } else if (fill > 1.5) {             // cast iron: slots round the trunk, open in the middle
    iron = 1.0; w = 0.04;
    float a = atan(vPit.y, vPit.x) / 6.2831853 + 0.5, ring = fract(r / 0.17), n = floor(r / 0.17) * 8.0 + 8.0, slot = abs(fract(a * n) - 0.5);
    float open = step(0.2, ring) * step(ring, 0.86) * smoothstep(0.2, 0.26, slot) * smoothstep(0.05, 0.012, px);
    c = mix(vec3(0.052, 0.047, 0.043), vec3(0.012, 0.010, 0.008), max(open, 0.0));
    if (r < 0.3) { c = soil * 0.8; iron = 0.0; }
  }
  c *= mix(0.62, 1.0, smoothstep(w, w + 0.07, d));                      // it lies a little lower: shade along the edging
  // the edging: granite setts of 9 x 14 cm with joints, or flat steel
  bool side = min(vEdge.x, vEdge.y) < min(vEdge.z, vEdge.w);
  float along = side ? vEdge.z : vEdge.x, joint = abs(fract(along / 0.14) - 0.5) * 0.14, stone = fract(sin(floor(along / 0.14) * 12.9898 + (side ? 3.1 : 7.7)) * 43758.5453);
  vec3 g = steel || iron > 0.5 || (fill > 1.5 && fill < 2.5) ? vec3(0.085, 0.075, 0.066) : vec3(0.215, 0.208, 0.196) * (0.8 + 0.4 * stone) * mix(1.0, 0.45, smoothstep(0.062, 0.067, joint) * smoothstep(0.03, 0.01, px));
  return mix(g, c, clamp((d - w) / px + 0.5, 0.0, 1.0));
}`;

/** One mesh, one draw call: the pits within PIT_DIST, written anew whenever the trees are sorted (begin, add, end). over: the streets' pull towards the eye. */
export function createPits(THREE, heightfield, trees, list, shadows) {
  const of = new Map(list.map((p) => [p.tree, p])), n = CAPACITY * 9, geometry = new THREE.BufferGeometry();
  const make = (name, size) => { const a = new THREE.BufferAttribute(new Float32Array(n * size), size); a.setUsage(THREE.DynamicDrawUsage); geometry.setAttribute(name, a); return a; };
  const position = make('position', 3), normal = make('normal', 3), edge = make('aEdge', 4), pit = make('aPit', 3), all = [position, normal, edge, pit];
  const index = new Uint16Array(CAPACITY * TRIS.length);
  for (let i = 0; i < CAPACITY; i++) TRIS.forEach((v, k) => { index[i * TRIS.length + k] = i * 9 + v; });
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  geometry.setDrawRange(0, 0);
  const flat = (r, g, b) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  const own = [flat(104, 86, 66), flat(150, 138, 118)], uniforms = { uSoil: { value: own[0] }, uGravel: { value: own[1] } };
  // the streets are pulled towards the eye (roads/index.js: BIAS, GROUND_OFFSET); a pit lies over them as their manhole covers do. The round grates
  // before them had a smaller offset than the streets, which covered many of them, wholly or in part
  const material = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 });
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aEdge; attribute vec3 aPit;${HEAD}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvEdge = aEdge; vPit = aPit; vPitW = position.xz;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n  mvPosition.xyz *= 1.0 - 0.0011 * 5.2;\n  gl_Position = projectionMatrix * mvPosition;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>${HEAD}${LOOKS}`)
      .replace('#include <map_fragment>', '#include <map_fragment>\n  float pitIron; diffuseColor.rgb = pitColour(pitIron);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = mix(0.95, 0.6, pitIron);');
  };
  material.customProgramCacheKey = () => 'tree-pits';
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'trees:pits';
  mesh.frustumCulled = false; mesh.matrixAutoUpdate = false;
  mesh.receiveShadow = shadows; mesh.castShadow = false;
  mesh.renderOrder = 2;                                        // after the streets
  let used = 0;
  return {
    mesh,
    begin() { used = 0; },
    add(i) {
      const p = of.get(i);
      if (!p || used >= CAPACITY) return;
      const t = trees[i], [l, r, b, f] = p.reach, o = used++ * 9, C = cornersOf(p, t.x, t.z), y = C.map(([x, z], k) => heightfield.getHeight(x, z) + p.rise[k]);
      const c = Math.cos(p.heading), s = Math.sin(p.heading), du = (y[5] - y[3]) / (l + r), dv = (y[7] - y[1]) / (b + f), q = Math.hypot(du, dv, 1);
      C.forEach(([x, z, u, v], k) => {
        position.setXYZ(o + k, x, y[k], z);
        normal.setXYZ(o + k, -(du * c + dv * s) / q, 1 / q, -(du * s - dv * c) / q);
        edge.setXYZW(o + k, u + l, r - u, v + b, f - v);
        pit.setXYZ(o + k, u, v, p.look);
      });
    },
    end() {
      geometry.setDrawRange(0, used * TRIS.length);
      for (const a of all) { a.clearUpdateRanges(); if (used) { a.addUpdateRange(0, used * 9 * a.itemSize); a.needsUpdate = true; } }
    },
    /** The ground's own pictures of earth and gravel, once they are in. */
    dress(soil, gravel) { if (soil) uniforms.uSoil.value = soil; if (gravel) uniforms.uGravel.value = gravel; },
    get count() { return used; },
    dispose() { geometry.dispose(); material.dispose(); for (const t of own) t.dispose(); mesh.removeFromParent(); },
  };
}
