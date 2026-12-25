// The Galerie Saint-François (w19), the glass-roofed arcade between the square and the Rue de Bourg. Plan: plan.js, geometry: mesh.js, walls: colliders.js.
// Owner: galerie. Near: three draw calls (inside, texts, outside); from afar one of about 100 triangles; past REACH none. Nothing in the shadow pass: it
// lies between and under houses that throw their own shadow. Built when the camera first comes near.
import { WAY, LENGTH, at, frame, ceiling } from './plan.js';
import { buildGalerie } from './mesh.js';

const NEAR = 110, REACH = 700;

const SURFACE = /* glsl */`
  float gN(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float gV(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(gN(i), gN(i + vec2(1, 0)), f.x), mix(gN(i + vec2(0, 1)), gN(i + vec2(1, 1)), f.x), f.y); }
  // lines of width w (m) every d metres
  float gL(float x, float d, float w) { float q = abs(fract(x / d + 0.5) - 0.5) * d, f = fwidth(x) + 1e-5; return (1.0 - smoothstep(0.5 * w - 0.5 * f, 0.5 * w + 0.7 * f, q)) * min(1.0, w / f * 1.2 + step(f, w)); }
  // cubes seen from a corner: three rhombs, dark, green and pale
  vec3 gCubes(vec2 p) {
    const float a = 0.27; vec2 s = vec2(a * 1.7320508, a * 3.0), h = s * 0.5, q1 = mod(p, s) - h, q2 = mod(p + h, s) - h, q = dot(q1, q1) < dot(q2, q2) ? q1 : q2, id = floor((p - q) / h + 0.5);
    float an = atan(q.x, q.y) / 6.2831853 + 0.5, far = clamp(1.6 - 7.0 * max(fwidth(p.x), fwidth(p.y)), 0.0, 1.0); int k = an < 0.3333 ? 0 : an < 0.6667 ? 1 : 2;
    float r = gN(id + float(k) * 17.0); vec3 c = k == 0 ? vec3(0.23, 0.255, 0.215) : k == 1 ? vec3(0.055, 0.066, 0.06) : vec3(0.47, 0.425, 0.375);
    c *= 0.86 + 0.28 * r; c *= 0.93 + 0.14 * gV(p * 34.0 + r * 9.0); return mix(vec3(0.25, 0.248, 0.216), c, far);
  }
  vec3 gGranite(vec3 c, vec2 p) { return c * (0.86 + 0.28 * mix(0.5, gN(floor(p * 130.0)), clamp(1.0 - 90.0 * fwidth(p.x + p.y), 0.0, 1.0))) * (0.94 + 0.12 * gV(p * 2.0)); }
  vec3 gGrid(vec3 r) { // the roof as glass and polished stone mirror it
    if (r.y < 0.02) return vec3(0.12, 0.1, 0.075); vec2 q = vec2(dot(r.xz, vec2(0.25285, -0.9675)), dot(r.xz, vec2(0.9675, 0.25285))) / r.y * 4.0; float g = max(gL(q.x, 0.9, 0.09), gL(q.y, 0.9, 0.09));
    return mix(vec3(0.75, 0.82, 0.88), vec3(0.2, 0.15, 0.08), g * clamp(1.4 - length(q) * 0.05, 0.0, 1.0)) * smoothstep(0.02, 0.3, r.y); }
  // behind the glass: a lit room 2.2 m deep, clothes on a rail or shelves, figures in front (invented)
  vec3 gShop(vec2 p, vec3 d, bool upper) {
    float n = dot(vNor2.xz, vec2(0.9675, 0.25285)) > 0.0 ? 1.0 : -1.0; vec3 v = vec3(dot(d.xz, vec2(0.25285, -0.9675)), d.y, -n * dot(d.xz, vec2(0.9675, 0.25285))); v.z = max(v.z, 0.02);
    float cell = floor(p.x / 3.8), h = gN(vec2(cell, 3.0)); vec3 warm = mix(vec3(1.0, 0.84, 0.6), vec3(1.0, 0.95, 0.86), h);
    if (upper) { vec2 q = p + v.xy / v.z * 1.6; return mix(vec3(0.06, 0.055, 0.045), vec3(0.4, 0.36, 0.28), 0.5 * gV(q * 0.8 + cell)) * warm * 0.7; }
    float D = 2.2, t = D / v.z, tf = v.y < -0.001 ? (-0.05 - p.y) / v.y : 1e3, tc = v.y > 0.001 ? (3.0 - p.y) / v.y : 1e3; vec3 c; float far = clamp(1.3 - 6.0 * fwidth(p.x), 0.0, 1.0);
    if (tf < t && tf < tc) c = mix(vec3(0.3, 0.2, 0.12), vec3(0.4, 0.38, 0.34), step(0.5, h)) * (0.5 + 0.5 * tf / t);
    else if (tc < t) { vec2 q = p + v.xy * tc; q.y = v.z * tc; c = vec3(0.55, 0.52, 0.46) + 2.0 * smoothstep(0.1, 0.05, length(fract(q / vec2(0.95, 1.1)) - 0.5)); }
    else {
      vec2 q = p + v.xy * t; c = mix(vec3(0.42, 0.36, 0.28), mix(vec3(0.2, 0.27, 0.24), vec3(0.5, 0.45, 0.4), gN(vec2(cell, 7.0))), 0.6) * (0.75 + 0.2 * q.y / 2.5);
      if (h < 0.55) { float g = floor(q.x / 0.09), l = gN(vec2(g, 1.0)); vec3 k = mix(vec3(0.05, 0.06, 0.09), mix(vec3(0.55, 0.5, 0.42), vec3(0.4, 0.13, 0.11), gN(vec2(g, 5.0)) * 0.8), gN(vec2(floor(g / 5.0), 2.0))); float in_ = step(0.75 + 0.35 * l, q.y) * step(q.y, 1.75) * step(0.2, gV(vec2(q.x * 0.9, 4.0))); c = mix(c, k * (0.7 + 0.5 * fract(q.x / 0.09)), in_ * far); c = mix(c, vec3(0.1), gL(q.y - 1.79, 9.0, 0.03)); }
      else { vec2 b = vec2(q.x / 0.34, q.y / 0.42), i = floor(b), f = fract(b); float l = gN(i + 3.0), w = step(abs(f.x - 0.5), 0.2 + 0.2 * l) * step(f.y, 0.35 + 0.45 * gN(i)) * step(0.25, l) * step(q.y, 2.3); c = mix(c, mix(vec3(0.35, 0.2, 0.1), mix(vec3(0.6, 0.55, 0.45), vec3(0.1, 0.16, 0.2), gN(i + 9.0)), l), w * far); c = mix(c, vec3(0.16, 0.1, 0.06), step(0.93, f.y) * step(q.y, 2.35)); }
      c *= 0.62 + 0.4 * (1.0 - abs(fract(q.x / 3.8) - 0.5));
    }
    // figures 0.55 m behind the glass
    vec2 q = p + v.xy / v.z * 0.55; float g = floor(q.x / 0.95), l = gN(vec2(g, 11.0)); q.x = (fract(q.x / 0.95) - 0.5) * 0.95 + 0.1 * (l - 0.5);
    if (l > 0.42 && h < 0.55) { float w = q.y < 0.62 ? 0.03 + 0.05 * step(q.y, 0.04) : mix(0.2, 0.13, smoothstep(0.65, 1.12, q.y)) + 0.07 * smoothstep(1.1, 1.32, q.y); float b = step(abs(q.x), w) * step(q.y, 1.4), e = step(length((q - vec2(0.0, 1.56)) / vec2(0.085, 0.12)), 1.0) + step(abs(q.x), 0.035) * step(1.38, q.y) * step(q.y, 1.5);
      vec3 k = q.y < 0.62 ? vec3(0.25) : mix(vec3(0.07, 0.09, 0.14), mix(vec3(0.6, 0.56, 0.48), vec3(0.36, 0.1, 0.12), gN(vec2(g, 13.0))), gN(vec2(g, 12.0))); c = mix(c, k * (0.75 + 0.35 * smoothstep(-0.2, 0.2, q.x)), b); c = mix(c, vec3(0.62, 0.57, 0.5), clamp(e, 0.0, 1.0)); }
    return c * warm * 1.15;
  }
  vec4 gSurface(vec3 c) {
    int k = int(vMat.x + 0.5); vec2 p = vMat.yz; vec3 d = normalize(vPos2 - cameraPosition), n = normalize(vNor2), r = reflect(d, n); float fr = 0.05 + 0.95 * pow(1.0 - clamp(abs(dot(d, n)), 0.0, 1.0), 4.0);
    if (k == 0) c *= 0.95 + 0.1 * gV(p * 1.3);
    else if (k == 1) { float t = abs(p.y); vec3 f = t > 2.27 ? gGranite(vec3(0.4, 0.37, 0.33), p) : t > 2.17 ? gGranite(vec3(0.17, 0.2, 0.165), p) : gCubes(p); c *= mix(f, gGrid(r) * 0.55, fr * 0.5); }
    else if (k == 2) c = gGranite(c, p) * (1.0 - 0.25 * gL(p.y + floor(p.x / 0.3) * 0.5, 1.7, 0.006));
    else if (k == 3) { float v = gV(p * vec2(1.6, 3.2) + 1.1 * gV(p * 3.0)); c = c * (0.6 + 0.8 * gV(p * 9.0)) + c * 0.9 * smoothstep(0.42, 0.5, v) * smoothstep(0.58, 0.5, v) + gGrid(r) * fr * 0.12; }
    else if (k == 4) c *= mix(gShop(p, d, false), gGrid(r) * 0.7, clamp(fr * 0.8, 0.03, 0.7));
    else if (k == 5) c *= mix(gShop(p, d, true), gGrid(r) * 0.75, clamp(0.22 + fr * 0.7, 0.0, 0.8));
    else if (k == 7) { // milky panes 0.42 m wide in bars of brown wood, two of them strong
      float m = max(gL(p.x, 0.46, 0.028), gL(p.y - 0.3, 0.43, 0.026)), s = max(max(gL(p.y - 1.75, 50.0, 0.085), gL(p.y - 4.31, 50.0, 0.085)), max(gL(p.y, 50.0, 0.12), gL(p.y - 6.06, 50.0, 0.12))); vec2 i = floor(vec2(p.x / 0.46 + 0.5, (p.y - 0.3) / 0.43 + 0.5));
      c = vec3(0.93, 0.99, 1.06) * (0.84 + 0.12 * gN(i) + 0.14 * gV(p * vec2(0.3, 0.5))); c = mix(c, vec3(0.17, 0.095, 0.035), m); c = mix(c, vec3(0.1, 0.055, 0.02), s); }
    else if (k == 8) { // long curved ribs of stucco
      float q = mod(p.x, 2.2) - 1.1, y = 0.62 + 0.24 * cos(p.y * 2.1), e = abs(q) - y * smoothstep(2.25, 1.7, abs(p.y)), w = fwidth(e) + 0.012; c *= 1.0 + 0.16 * smoothstep(w, 0.0, abs(e - 0.02)) - 0.3 * smoothstep(w, 0.0, abs(e + 0.025)); e = abs(q) - 0.2 - 0.12 * cos(p.y * 2.6); c *= 1.0 + 0.12 * smoothstep(w, 0.0, abs(e - 0.02)) - 0.22 * smoothstep(w, 0.0, abs(e + 0.025)); }
    else if (k == 9) c = length(p) > 1.0 ? vec3(0.72, 0.66, 0.56) * 0.6 : length(p) > 0.72 ? vec3(0.8, 0.78, 0.72) : vec3(3.2, 2.7, 1.9);
    else if (k == 10) { float g = max(gL(p.x, 0.65, 0.05), gL(p.y, 0.72, 0.05)); c *= mix(mix(mix(vec3(0.05, 0.048, 0.045), vec3(0.5, 0.52, 0.52), step(502.3, p.y) * step(p.y, 504.2) * step(abs(p.x), 1.65)), gGrid(r) * 0.5, 0.2 + 0.4 * fr), vec3(0.03), g); }
    else if (k == 11) { float row = floor(p.y / 0.52), j = max(gL(p.y, 0.52, 0.009), gL(p.x + mod(row, 2.0) * 0.55, 1.1, 0.008)); c *= (0.92 + 0.12 * gN(vec2(floor(p.x / 1.1 + mod(row, 2.0) * 0.5 + 0.5), row)) + 0.1 * gV(p * 5.0) - 0.05) * (1.0 - 0.3 * j); }
    else if (k == 12) { float g = max(gL(p.x, 1.35, 0.1), gL(p.y, 0.95, 0.09)); c = mix(vec3(0.2, 0.235, 0.25), vec3(0.6, 0.61, 0.6), g); }
    else if (k == 13) { float f = abs(fract(p.y / 0.17) - 0.5) * 2.0; c *= mix(1.0, 0.72 + 0.34 * smoothstep(0.1, 0.75, f), clamp(1.4 - 9.0 * fwidth(p.y), 0.0, 1.0)); }
    return vec4(c, 1.0);
  }`;

function patched(mat, name) {
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aMat; varying vec3 vMat, vPos2, vNor2;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMat = aMat; vPos2 = position; vNor2 = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vMat, vPos2, vNor2;${SURFACE}`).replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = gSurface(diffuseColor.rgb).rgb;');
  };
  mat.customProgramCacheKey = () => `galerie-${name}-1`;
  return mat;
}

/** All texts on one picture: → { texture, uv: [[u0, v0, u1, v1], ...] } */
function picture(THREE, letters) {
  const c = document.createElement('canvas'), W = c.width = 1024, H = c.height = 1024, g = c.getContext('2d'), seen = new Map(), uv = [];
  let x = 0, y = 0, row = 0;
  for (const l of letters) {
    const key = [l.text, l.ground, l.ink, ...l.size].join();
    if (!seen.has(key)) {
      const k = Math.min(230, 1000 / l.size[0]), w = Math.round(l.size[0] * k), h = Math.round(l.size[1] * k), T = l.text.split('|').flatMap((t) => (l.ground && T0(t, l) ? t.split(' ') : [t]));
      if (x + w > W) { x = 0; y += row + 4; row = 0; }
      if (l.ground) { g.fillStyle = l.ground; g.fillRect(x, y, w, h); }
      g.fillStyle = l.ink; g.textAlign = 'center'; g.textBaseline = 'middle';
      const font = (s) => `${l.script ? 'italic 700' : l.ground ? 600 : 500} ${s}px ${l.script ? '"Brush Script MT", "Snell Roundhand", cursive' : l.ground ? 'Helvetica, Arial, sans-serif' : 'Optima, "Gill Sans", Candara, sans-serif'}`;
      let s = (h * (l.ground ? 0.66 : 0.86)) / T.length; g.font = font(s); const wide = Math.max(...T.map((t) => g.measureText(t).width)); if (wide > w * 0.9) { s *= (w * 0.9) / wide; g.font = font(s); }
      T.forEach((t, i) => g.fillText(t, x + w / 2, y + h / 2 + (i - (T.length - 1) / 2) * Math.min(s * 1.25, h / T.length)));
      seen.set(key, [x / W, 1 - (y + h) / H, (x + w) / W, 1 - y / H]); x += w + 4; row = Math.max(row, h);
    }
    uv.push(seen.get(key));
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return { texture: t, uv };
}
const T0 = (t, l) => l.size[0] < 1 && t.includes(' ');

export default {
  name: 'galerie',
  async load(ctx) {
    const { THREE, scene, camera, heightfield: hf } = ctx, flight = hf.pits?.flights.find((f) => f.id === WAY), root = new THREE.Group(), made = [];
    root.name = 'layer:galerie';
    if (!flight) return { object3D: root, update() {}, dispose() {} };
    let near = null, far = null;
    const own = (o) => { made.push(o); return o; }, basic = own(patched(new THREE.MeshBasicMaterial({ vertexColors: true }), 'in')), solid = own(patched(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 }), 'out'));
    const mesh = (kit, mat, name) => {
      const b = own(new THREE.BufferGeometry());
      for (const [n, a] of [['position', kit.pos], ['normal', kit.nrm], ['color', kit.col], ['aMat', kit.mat]]) b.setAttribute(n, new THREE.Float32BufferAttribute(a, 3));
      b.setIndex(kit.idx); b.computeBoundingSphere();
      const m = new THREE.Mesh(b, mat); m.name = `galerie:${name}`; m.matrixAutoUpdate = false; m.receiveShadow = mat === solid;
      return m;
    };
    const texts = (L) => {
      const { texture, uv } = picture(THREE, L), b = own(new THREE.BufferGeometry()), P = [], Q = [], C = [], X = []; own(texture);
      L.forEach((l, i) => { const k = P.length / 3, [u0, v0, u1, v1] = uv[i]; for (const [s, t, y] of l.P) { const f = at(s, t); P.push(f[0], y, f[1]); C.push(l.light, l.light, l.light); } Q.push(u0, v0, u1, v0, u1, v1, u0, v1); X.push(k, k + 1, k + 2, k, k + 2, k + 3); });
      b.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); b.setAttribute('uv', new THREE.Float32BufferAttribute(Q, 2)); b.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); b.setIndex(X); b.computeBoundingSphere();
      const m = new THREE.Mesh(b, own(new THREE.MeshBasicMaterial({ map: texture, vertexColors: true, alphaTest: 0.45 }))); m.name = 'galerie:texts'; m.matrixAutoUpdate = false;
      return m;
    };
    const build = () => {
      const g = buildGalerie(flight);
      near = new THREE.Group(); near.add(mesh(g.inside, basic, 'inside'), mesh(g.outside, solid, 'outside'), texts(g.letters)); far = mesh(g.far, solid, 'far');
      root.add(near, far);
    };
    (ctx.cameraCeilings ??= []).push(over);
    scene.add(root);
    return {
      object3D: root,
      update() {
        const [s, t] = frame(camera.position.x, camera.position.z), d = Math.hypot(Math.max(-s, 0, s - LENGTH), t);
        root.visible = d < REACH;
        if (!root.visible) return;
        if (!near) build();
        near.visible = d < NEAR; far.visible = !near.visible;
      },
      dispose() { scene.remove(root); for (const o of made) o.dispose(); const k = ctx.cameraCeilings.indexOf(over); if (k >= 0) ctx.cameraCeilings.splice(k, 1); },
    };
  },
};
const over = (x, z) => ceiling(...frame(x, z));
