// Trolleybus overhead line (tl): contact-wire pairs, span wires, hangers/spreaders, bracket arms, poles.
// Data: public/data/traffic/wires.json (pipeline/traffic/build_wires.py). Owner: traffic agent.
//
// Wires are camera-facing ribbons widened in the vertex shader to at least WIRE_MIN_PX pixels; the part of
// that width the real wire doesn't cover becomes alpha (coverage), so a 12 mm wire 200 m away is a faint,
// stable 1-pixel line instead of a shimmering, broken one ("phone-wire AA"). Wires below 2 % coverage
// collapse to nothing. Everything wire-like is ONE transparent draw call; the poles are one opaque mesh.
// Geometry builders are Node-safe (plain arrays) so tests can check them.

export const WIRES_FILE = 'traffic/wires.json';
export const WIRE_MIN_PX = 1.3;
// photos show wires darker than their geometric coverage (lens blur, sharpening, contrast against the sky)
export const WIRE_COV_GAIN = 1.5;
export const PAIR_HALF = 0.3;          // the two contact wires of a pair are 0.6 m apart
export const R_CONTACT = 0.0065;       // grooved copper contact wire, 107 mm²
export const R_SPAN = 0.0055;
export const R_HANGER = 0.005;
export const R_SPREADER = 0.012;       // insulated spreader bar between the two wires of a pair (thin: at a distance
                                       // it must fade with the contact wires, not float on its own)
export const R_ARM = 0.035;            // bracket arm tube
export const R_ROSETTE = 0.07;         // wall rosette (anchor plate) seen edge-on from the street

/** wires.json → { pairs: [[x,y,z]...][], spans, arms, poles: [{x,z,y,h}] } (y up, points as arrays) */
export function parseWires(json) {
  const tri = (a) => { const out = []; for (let i = 0; i + 2 < a.length; i += 3) out.push([a[i], a[i + 2], a[i + 1]]); return out; };
  const poles = [];
  const p = json?.poles || [];
  for (let i = 0; i + 3 < p.length; i += 4) poles.push({ x: p[i], z: p[i + 1], y: p[i + 2], h: p[i + 3] });
  const rosettes = [];
  const r = json?.rosettes || [];
  for (let i = 0; i + 4 < r.length; i += 5) rosettes.push({ x: r[i], z: r[i + 1], y: r[i + 2], nx: r[i + 3], nz: r[i + 4] });
  return { pairs: (json?.pairs || []).map(tri), spans: (json?.spans || []).map(tri), arms: (json?.arms || []).map(tri), poles, rosettes };
}

/** Ribbon buffers: position (wire centre line), wire = (tangent xyz, ±radius). Two vertices per point. */
export class RibbonBuilder {
  constructor() { this.pos = []; this.wire = []; this.index = []; this.verts = 0; }

  /** pts: [[x,y,z], ...]; sag: metres of sag per metre² of segment length (parabola), maxSeg: subdivision step */
  line(pts, r, { sag = 0, maxSeg = 4 } = {}) {
    if (pts.length < 2) return;
    const P = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      const n = sag > 0 ? Math.max(1, Math.ceil(L / maxSeg)) : 1;
      const s = sag * L * L;
      for (let k = i === 0 ? 0 : 1; k <= n; k++) {
        const u = k / n;
        P.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - 4 * s * u * (1 - u), a[2] + (b[2] - a[2]) * u]);
      }
    }
    const base = this.verts;
    for (let i = 0; i < P.length; i++) {
      const p0 = P[Math.max(0, i - 1)], p1 = P[Math.min(P.length - 1, i + 1)];
      let tx = p1[0] - p0[0], ty = p1[1] - p0[1], tz = p1[2] - p0[2];
      const l = Math.hypot(tx, ty, tz) || 1;
      tx /= l; ty /= l; tz /= l;
      for (const sd of [-1, 1]) {
        this.pos.push(P[i][0], P[i][1], P[i][2]);
        this.wire.push(tx, ty, tz, sd * r);
      }
      if (i > 0) {
        const v = base + 2 * i;
        this.index.push(v - 2, v - 1, v, v - 1, v + 1, v);
      }
    }
    this.verts += 2 * P.length;
  }
}

const horiz = (a, b) => { const dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1; return [dx / l, dz / l]; };

/** All wire ribbons for the parsed data. Returns RibbonBuilder (pos, wire, index). */
export function buildWireRibbons(data) {
  const rb = new RibbonBuilder();
  // contact-wire pairs: two wires 0.6 m apart, tensioned (small sag)
  for (const c of data.pairs) {
    const L = [], R = [];
    for (let i = 0; i < c.length; i++) {
      const [dx, dz] = horiz(c[Math.max(0, i - 1)], c[Math.min(c.length - 1, i + 1)]);
      const rx = -dz, rz = dx;
      L.push([c[i][0] - rx * PAIR_HALF, c[i][1], c[i][2] - rz * PAIR_HALF]);
      R.push([c[i][0] + rx * PAIR_HALF, c[i][1], c[i][2] + rz * PAIR_HALF]);
    }
    rb.line(L, R_CONTACT, { sag: 0.00016, maxSeg: 3.5 });
    rb.line(R, R_CONTACT, { sag: 0.00016, maxSeg: 3.5 });
  }
  // span wires (more sag) with a spreader bar + two hangers at every pair they carry (the lowest points;
  // anchors on walls / poles sit ~0.8 m higher)
  for (const s of data.spans) {
    rb.line(s, R_SPAN, { sag: 0.0006, maxSeg: 3 });
    let minY = Infinity;
    for (const p of s) minY = Math.min(minY, p[1]);
    for (let i = 0; i < s.length; i++) {
      const o = s[i];
      if (o[1] > minY + 0.4) continue;
      const [dx, dz] = horiz(s[Math.max(0, i - 1)], s[Math.min(s.length - 1, i + 1)]);
      const y = o[1] - 0.3, e = PAIR_HALF + 0.04;
      const a = [o[0] - dx * e, y, o[2] - dz * e];
      const b = [o[0] + dx * e, y, o[2] + dz * e];
      rb.line([a, b], R_SPREADER);
      rb.line([[o[0], o[1] - 0.04, o[2]], a], R_HANGER);
      rb.line([[o[0], o[1] - 0.04, o[2]], b], R_HANGER);
    }
  }
  for (const a of data.arms) rb.line(a, R_ARM);
  // wall rosettes: a round anchor plate on the facade with a short eye bolt where a span wire is tied on
  for (const o of data.rosettes || []) {
    rb.line([[o.x - o.nx * 0.01, o.y, o.z - o.nz * 0.01], [o.x + o.nx * 0.03, o.y, o.z + o.nz * 0.03]], R_ROSETTE);
    rb.line([[o.x, o.y, o.z], [o.x + o.nx * 0.12, o.y, o.z + o.nz * 0.12]], R_SPREADER);
  }
  return rb;
}

/** Pole geometry (tapered steel tube on a collar, cap on top): positions, normals, colours, index. */
export function buildPoleGeometry(poles, { seg = 10, seed = 7 } = {}) {
  const pos = [], nor = [], col = [], index = [];
  let s = seed >>> 0;
  const rand = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const ring = (cx, cy, cz, r, ny, c) => {
    const start = pos.length / 3;
    for (let k = 0; k <= seg; k++) {
      const a = (k / seg) * Math.PI * 2, x = Math.cos(a), z = Math.sin(a);
      pos.push(cx + x * r, cy, cz + z * r);
      const l = Math.hypot(x, ny, z);
      nor.push(x / l, ny / l, z / l);
      col.push(c[0], c[1], c[2]);
    }
    return start;
  };
  const strip = (a, b) => { for (let k = 0; k < seg; k++) index.push(a + k, b + k, a + k + 1, a + k + 1, b + k, b + k + 1); };
  for (const p of poles) {
    // painted steel: mostly grey, some dark green; slight per-pole variation (linear albedo)
    const green = rand() < 0.3, v = 0.85 + rand() * 0.3;
    const c = green ? [0.045 * v, 0.07 * v, 0.05 * v] : [0.2 * v, 0.21 * v, 0.2 * v];
    const dirt = [c[0] * 0.55, c[1] * 0.55, c[2] * 0.5];
    const y0 = p.y - 0.05, h = p.h;
    const r0 = 0.13, r1 = 0.085;
    // collar
    const a0 = ring(p.x, y0, p.z, 0.17, 0, dirt), a1 = ring(p.x, y0 + 0.45, p.z, 0.17, 0, c);
    strip(a0, a1);
    const a2 = ring(p.x, y0 + 0.45, p.z, 0.17, 1, c), a3 = ring(p.x, y0 + 0.5, p.z, r0, 1, c);
    strip(a2, a3);
    // shaft (slight taper → outward normals tilt up a little)
    const ny = (r0 - r1) / h;
    const b0 = ring(p.x, y0 + 0.5, p.z, r0, ny, c), b1 = ring(p.x, y0 + h, p.z, r1, ny, c);
    strip(b0, b1);
    // cap
    const c0 = ring(p.x, y0 + h, p.z, r1, 1.2, c), c1 = ring(p.x, y0 + h + 0.08, p.z, 0.01, 1.2, c);
    strip(c0, c1);
  }
  return { pos, nor, col, index };
}

/** Wire material: physically based (dark aged copper / steel), widened to >= WIRE_MIN_PX in the vertex shader. */
export function createWireMaterial(THREE) {
  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color().setRGB(0.045, 0.04, 0.036, THREE.LinearSRGBColorSpace),
    roughness: 0.45, metalness: 0.55, transparent: true, depthWrite: false,
  });
  mat.name = 'traffic:wires';
  const uPx = { value: 0.001 };
  mat.userData.uPx = uPx;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uPx = uPx;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec4 wire;
uniform float uPx;
varying float vCov;`)
      .replace('#include <beginnormal_vertex>', /* glsl */`
        vec3 wT = normalize(wire.xyz);
        vec3 wC = cameraPosition - position;
        float wD = length(wC);
        vec3 wS = cross(wT, wC);
        float wSl = length(wS);
        wS = wSl > 1e-5 ? wS / wSl : vec3(1.0, 0.0, 0.0);
        vec3 wF = normalize(cross(wS, wT));               // faces the camera, perpendicular to the wire
        float wR = abs(wire.w);
        float wPx = wD * uPx;                             // world size of one pixel here
        float wHw = max(wR, 0.5 * ${WIRE_MIN_PX.toFixed(3)} * wPx);
        vCov = min(1.0, ${WIRE_COV_GAIN.toFixed(2)} * wR / wHw);
        // thick parts (spreaders, rosettes, arms) never outlast the contact wires they belong to: far away they
        // fade together, instead of the bars floating on their own (QA stfrancois-w12-23)
        float cRef = ${WIRE_COV_GAIN.toFixed(2)} * ${R_CONTACT} / max(${R_CONTACT}, 0.5 * ${WIRE_MIN_PX.toFixed(3)} * wPx);
        vCov = min(vCov, 2.5 * cRef) * smoothstep(0.008, 0.03, cRef);
        if (vCov < 0.004) wHw = 0.0;                      // sub-visible: collapse (no fragments)
        float wSide = sign(wire.w);
        vec3 objectNormal = normalize(wF * 0.55 + wS * wSide * 0.84);`)
      .replace('#include <begin_vertex>', `vec3 transformed = position + wS * wSide * wHw;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vCov;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.a *= vCov;');
  };
  mat.customProgramCacheKey = () => 'traffic-wires-v3';
  return mat;
}

export function createPoleMaterial(THREE) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.62, metalness: 0.15 });
  mat.name = 'traffic:poles';
  return mat;
}

/** Build the two meshes. Returns { wires, poles, tris, verts } (meshes not yet added to the scene). */
export function createWireMeshes(THREE, data) {
  const rb = buildWireRibbons(data);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(rb.pos, 3));
  g.setAttribute('wire', new THREE.Float32BufferAttribute(rb.wire, 4));
  g.setIndex(rb.verts > 65535 ? new THREE.Uint32BufferAttribute(rb.index, 1) : new THREE.Uint16BufferAttribute(rb.index, 1));
  g.computeBoundingSphere();
  g.computeBoundingBox();
  const wm = createWireMaterial(THREE);
  const wires = new THREE.Mesh(g, wm);
  wires.name = 'traffic:wires';
  wires.renderOrder = 2;
  wires.castShadow = false;
  wires.receiveShadow = true;
  const vp = new THREE.Vector4();
  wires.onBeforeRender = (renderer, scene, camera) => {
    renderer.getCurrentViewport(vp);
    const h = vp.w || renderer.domElement.height || 1080;
    wm.userData.uPx.value = 2 / (camera.projectionMatrix.elements[5] * h);
  };
  const pg = buildPoleGeometry(data.poles);
  const pgeo = new THREE.BufferGeometry();
  pgeo.setAttribute('position', new THREE.Float32BufferAttribute(pg.pos, 3));
  pgeo.setAttribute('normal', new THREE.Float32BufferAttribute(pg.nor, 3));
  pgeo.setAttribute('color', new THREE.Float32BufferAttribute(pg.col, 3));
  pgeo.setIndex(pg.pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(pg.index, 1) : new THREE.Uint16BufferAttribute(pg.index, 1));
  pgeo.computeBoundingSphere();
  const poles = new THREE.Mesh(pgeo, createPoleMaterial(THREE));
  poles.name = 'traffic:poles';
  return { wires, poles, tris: rb.index.length / 3, poleTris: pg.index.length / 3, verts: rb.verts };
}

/** Pole colliders (Node-safe): circles, base to top. */
export function addPoleColliders(world, poles) {
  for (const p of poles) world.addCircle(p.x, p.z, 0.15, { yMin: p.y, yMax: p.y + p.h, kind: 'prop', id: 'trolley-pole' });
  return poles.length;
}
