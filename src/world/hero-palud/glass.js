// Window glass of all hero-palud models (w19, report 113): a dim room behind every upright pane, curtains in hotels and dwellings, and a reflection of the sky that moves with the
// eye. Owner: hero-palud. The models only draw flat panes with B.use('glass'); where each pane begins and ends is found here (panes), so no model says anything about it.
// The numbers of the rooms and curtains are those of the generic houses (buildings/facade.js FRAG_COLOR, bRoom): 0.15 of the room, less than half of the sun on what stands behind the glass.
// Pane kinds (`pat` of the glass part): 0 dim room, 1 dwelling (some with curtains, sheers, blinds), 2 long pale curtains, 3 plain (no room behind).

export const F0 = 0.17; // share of the light a double glazed window with its thin metal film throws back straight on; the 0.04 of the standard material is a single surface

const STREET = [0.03, 0.033, 0.038], SKY = [0.214, 0.296, 0.42], v3 = (a) => `vec3(${a.join(', ')})`;
/** The darkest an upright pane of colour `col` (linear) can look at its middle under a clear sky (radiance about SKY): empty dim room, sky in the glass. As in the shader below. */
export const paneTone = (col) => Math.min(...[0, 1, 2].map((k) => 0.15 * 0.12 * 0.35 + 0.13 * STREET[k] + 0.35 * col[k] + F0 * 0.85 * SKY[k]));

/**
 * The panes of a glass part: triangles that share corners and a direction. → { pane, room }: per vertex [x from the middle, y above the foot, half width, height] in metres
 * and kind + a number in 0 … 1 that differs from pane to pane. Panes that do not stand upright get height 0.
 */
export function panes(p) {
  const { pos, nrm, pat } = p, n = pos.length / 9, root = new Int32Array(n), find = (i) => { while (root[i] !== i) i = root[i] = root[root[i]]; return i; };
  // the corners on a grid of 2 mm, and one number for each of its points: exact as long as a model is not a kilometre wide
  const at = new Int32Array(9 * n), min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity], dirs = new Map();
  for (let i = 0; i < 9 * n; i++) { const v = at[i] = Math.round(pos[i] * 500), k = i % 3; if (v < min[k]) min[k] = v; if (v > max[k]) max[k] = v; }
  const [x0, y0, z0] = min, my = max[1] - y0 + 1, mz = max[2] - z0 + 1; if (n && !((max[0] - x0 + 1) * my * mz < 2 ** 53)) throw new Error('panes: glass too far apart');
  for (let i = 0; i < n; i++) {
    root[i] = i; const o = 9 * i, dir = (Math.round(nrm[o] * 50) * 128 + Math.round(nrm[o + 1] * 50)) * 128 + Math.round(nrm[o + 2] * 50);
    let seen = dirs.get(dir); if (!seen) dirs.set(dir, seen = new Map());
    for (let v = o; v < o + 9; v += 3) { const key = ((at[v] - x0) * my + at[v + 1] - y0) * mz + at[v + 2] - z0, j = seen.get(key); if (j === undefined) seen.set(key, i); else root[find(i)] = find(j); }
  }
  // of each pane: its direction in plan, whether it stands upright, its extent
  const box = new Map(), pane = new Float32Array(n * 12), room = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const r = find(i), o = 9 * i; let b = box.get(r);
    if (!b) { const x = nrm[o], z = nrm[o + 2], l = Math.hypot(x, z) || 1; box.set(r, b = { nx: x / l, nz: z / l, up: Math.abs(nrm[o + 1]) < 0.35, x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity }); }
    for (let v = o; v < o + 9; v += 3) { const x = pos[v] * b.nz - pos[v + 2] * b.nx, y = pos[v + 1]; if (x < b.x0) b.x0 = x; if (x > b.x1) b.x1 = x; if (y < b.y0) b.y0 = y; if (y > b.y1) b.y1 = y; }
  }
  for (let i = 0; i < n; i++) {
    const b = box.get(find(i)), s = Math.sin(b.x0 * 12.9898 + b.y0 * 78.233 + b.nx * 37.7) * 43758.5453, seed = Math.floor((s - Math.floor(s)) * 1000) / 1024, kind = Math.max(0, pat[3 * i]) + seed;
    for (let v = 0; v < 3; v++) {
      const o = 9 * i + 3 * v, q = 12 * i + 4 * v; room[3 * i + v] = kind;
      pane[q] = pos[o] * b.nz - pos[o + 2] * b.nx - (b.x0 + b.x1) / 2; pane[q + 1] = pos[o + 1] - b.y0; pane[q + 2] = (b.x1 - b.x0) / 2; pane[q + 3] = b.up ? b.y1 - b.y0 : 0;
    }
  }
  return { pane, room };
}

const PARS = /* glsl */`
varying vec4 vPane;
varying float vRoom;
varying vec3 vGP;
varying vec3 vGN;
vec3 hgDir = vec3(0.0); float hgOn = 0.0; // the ray thrown back; a pane with a room behind it
float hgH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float hgNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hgH(i), hgH(i + vec2(1, 0)), f.x), mix(hgH(i + vec2(0, 1)), hgH(i + vec2(1, 1)), f.x), f.y); }
float hgAbove(float x, float e) { float w = max(fwidth(x), 1e-4); return clamp((x - e) / w + 0.5, 0.0, 1.0); }
// what is behind the pane: p on the glass (metres, y above its foot), d the look inwards, s = half width and height, r = number of the pane
vec3 hgRoom(vec3 p, vec3 d, vec2 s, float r) {
  float floorY = s.y > 2.1 ? -0.05 : -0.9, W = 0.5 * max(2.0 * s.x + 1.6, 3.6), H = s.y + 0.35, D = 4.0 + 2.0 * fract(r * 7.0);
  vec3 q = vec3(d.x > 0.0 ? W : -W, d.y > 0.0 ? H : floorY, -D);
  vec3 t3 = (q - p) / d; float t = min(min(t3.x, t3.y), t3.z); vec3 h = p + d * t;
  vec3 wall = mix(vec3(0.55, 0.52, 0.47), mix(vec3(0.45, 0.50, 0.52), vec3(0.62, 0.50, 0.40), fract(r * 13.0)), fract(r * 5.0) * 0.7);
  vec3 c = t == t3.y ? (d.y > 0.0 ? vec3(0.62, 0.60, 0.56) : vec3(0.36, 0.28, 0.21)) : wall * (t == t3.x ? 0.85 : 1.0);
  if (t == t3.z) c = mix(c, vec3(0.2, 0.15, 0.12), step(h.y - floorY, 0.6 + 0.3 * fract(r * 3.0)) * step(abs(h.x - (fract(r * 13.0) - 0.5) * W), W * 0.5));
  return c * mix(0.9, 0.35, clamp(-h.z / D, 0.0, 1.0));
}
`;
const COLOR = /* glsl */`
  {
    vec3 N = normalize(vGN) * faceDirectionG, V = normalize(cameraPosition - vGP);
    float kind = floor(vRoom + 1e-4), r = floor(fract(vRoom + 1e-4) * 1024.0) / 1024.0;
    hgDir = reflect(-V, N);
    if (vPane.w > 0.25 && kind < 2.5) {
      hgOn = 1.0;
      vec3 T = normalize(vec3(N.z, 0.0, -N.x)), d = -vec3(dot(V, T), V.y, dot(V, N)); d.z = min(d.z, -0.06); d = mix(d, vec3(1e-4), step(abs(d), vec3(1e-4)));
      vec3 p = vec3(vPane.x * faceDirectionG, vPane.y, 0.0); vec2 s = vPane.zw;
      vec3 c = hgRoom(p, d, s, r) * 0.15;
      if (kind > 0.5) { // cloth 12 cm behind the glass
        vec2 q = p.xy + d.xy * (0.12 / -d.z); float k = fract(r * 11.0), yg = q.y / s.y, fold = 0.86 + 0.14 * sin(q.x * 42.0 + 2.0 * sin(q.x * 9.0 + r * 40.0)) * (1.0 - smoothstep(0.03, 0.1, fwidth(q.x)));
        vec3 cloth = mix(vec3(0.72, 0.68, 0.60), vec3(0.60, 0.55, 0.48), step(0.7, fract(r * 23.0))) * fold * 0.34, sheer = vec3(0.75, 0.74, 0.70) * fold * 0.24;
        if (kind > 1.5) c = mix(c, vec3(0.74, 0.72, 0.67) * fold * 0.36, 1.0 - 0.55 * hgAbove(0.09 * s.x, abs(q.x)));
        else if (k < 0.18) c = mix(c, cloth, hgAbove(yg, 0.35 + 0.5 * fract(r * 29.0)));
        else { if (k < 0.72) c = mix(c, sheer, 0.7); if (k > 0.4) c = mix(c, cloth, hgAbove(abs(q.x), s.x * 0.62)); }
      }
      c *= mix(0.45, 1.0, smoothstep(0.0, 0.22, s.y - p.y)) * mix(0.7, 1.0, smoothstep(0.0, 0.1, s.x - abs(p.x))); // the reveal shades the edge of the pane
      c += mix(${v3(STREET)}, ${v3(SKY)}, smoothstep(0.4 * s.y, 1.15 * s.y, p.y)) * 0.13; // the street at the foot, the sky at the head
      diffuseColor.rgb = mix(c + vColor.rgb * 0.35, vColor.rgb, smoothstep(0.08, 0.16, dot(vColor.rgb, vec3(0.333)))); // (pale panes are lit boards and milk glass)
    }
  }
`;
/** The look of the glass on the standard material `m`. */
export function glassShader(m) {
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 pane;\nattribute float room;\nvarying vec4 vPane;\nvarying float vRoom;\nvarying vec3 vGP;\nvarying vec3 vGN;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvPane = pane; vRoom = room; vGP = (modelMatrix * vec4(position, 1.0)).xyz; vGN = mat3(modelMatrix) * normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${PARS}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\nfloat faceDirectionG = gl_FrontFacing ? 1.0 : -1.0;\n${COLOR}`)
      // no two panes hang quite alike: each throws back another piece of the sky
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (hgOn > 0.5) { float r = fract(vRoom + 1e-4); vec3 tilt = (vec3(fract(r * 17.0), fract(r * 31.0), fract(r * 43.0)) - 0.5) * 0.035; normal = normalize(normal + (viewMatrix * vec4(tilt, 0.0)).xyz); }')
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\nif (hgOn > 0.5) { material.specularColor = vec3(${F0}); material.specularColorBlended = vec3(${F0}); }`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        if (hgOn > 0.5) {
          // near the horizon the panes show houses and trees, higher up the sky with its clouds
          vec2 sky = hgDir.xz / max(0.25, hgDir.y + 0.25);
          reflectedLight.indirectSpecular *= mix(0.5, 0.85 + 0.9 * smoothstep(0.35, 0.8, hgNoise(sky * 2.3) * 0.65 + hgNoise(sky * 5.9) * 0.35), smoothstep(-0.12, 0.3, hgDir.y + 0.12 * (hgNoise(hgDir.xz * 14.0) - 0.5)));
          vec3 hgE = reflectedLight.directDiffuse / max(material.diffuseColor, vec3(1e-3)); // the sun's glint: no brighter than white plaster beside it
          reflectedLight.directSpecular = min(reflectedLight.directSpecular, hgE * 0.5);
          reflectedLight.directDiffuse *= 0.4;
        }`);
  };
  m.customProgramCacheKey = () => 'hero-palud-glass-v1';
}
