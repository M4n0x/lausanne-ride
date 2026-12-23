// Things people carry, as small meshes in the space of a bone socket (avatars.js SOCKETS). Owner: people agent. Node-safe.

import { SOCKETS } from './avatars.js';
import { PEOPLE } from './looks.js';

/** Rounded box: n × n quads per side, pushed towards a superellipsoid. size, centre in metres. */
function box(size, centre, { n = 3, round = 6, taper = 0 } = {}) {
  const position = [], normal = [], shade = [], index = [];
  const sides = [[0, 1, 2, 1], [0, 1, 2, -1], [1, 2, 0, 1], [1, 2, 0, -1], [2, 0, 1, 1], [2, 0, 1, -1]];
  for (const [u, v, w, s] of sides) {
    const base = position.length / 3;
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const p = [0, 0, 0]; p[u] = (i / n) * 2 - 1; p[v] = (j / n) * 2 - 1; p[w] = s;
      const l = (Math.abs(p[0]) ** round + Math.abs(p[1]) ** round + Math.abs(p[2]) ** round) ** (1 / round);
      const q = p.map((x) => x / l), g = q.map((x, k) => (Math.sign(x) * Math.abs(x) ** (round - 1)) / size[k]), gl = Math.hypot(...g) || 1;
      const k = 1 - taper * (q[1] * 0.5 + 0.5);
      position.push(centre[0] + q[0] * size[0] / 2 * k, centre[1] + q[1] * size[1] / 2, centre[2] + q[2] * size[2] / 2 * k);
      normal.push(...g.map((x) => x / gl)); shade.push(1);
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const a = base + j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1;
      index.push(...(s > 0 ? [a, b, d, a, d, c] : [a, d, b, a, c, d]));
    }
  }
  return { position, normal, shade, index };
}
/** Tube along points (handles). */
function tube(points, r, sides = 5) {
  const position = [], normal = [], shade = [], index = [];
  points.forEach((p, i) => {
    const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)];
    const t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...t); t.forEach((_, k) => { t[k] /= l; });
    const x = [1, 0, 0], y = [t[1] * x[2] - t[2] * x[1], t[2] * x[0] - t[0] * x[2], t[0] * x[1] - t[1] * x[0]], yl = Math.hypot(...y) || 1; // handles lie across x
    y.forEach((_, k) => { y[k] /= yl; });
    for (let s = 0; s < sides; s++) {
      const c = Math.cos((s / sides) * Math.PI * 2), d = Math.sin((s / sides) * Math.PI * 2), n = [0, 1, 2].map((k) => x[k] * c + y[k] * d);
      position.push(p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r); normal.push(...n); shade.push(0.8);
      if (i) { const q = (i - 1) * sides + s, q2 = (i - 1) * sides + ((s + 1) % sides); index.push(q, q2, q2 + sides, q, q2 + sides, q + sides); }
    }
  });
  return { position, normal, shade, index };
}
function join(...m) {
  const o = { position: [], normal: [], shade: [], index: [] };
  for (const g of m) { const b = o.position.length / 3; o.position.push(...g.position); o.normal.push(...g.normal); o.shade.push(...g.shade); o.index.push(...g.index.map((i) => i + b)); }
  return o;
}

/** Shopping bag: hangs from the fingers (socket origin), 0.3 × 0.34 × 0.13 m, two handles. */
export function shoppingBag() {
  const body = box([0.13, 0.34, 0.3], [0, -0.36, 0], { n: 3, round: 10, taper: 0.06 });
  const arc = (x) => tube(Array.from({ length: 7 }, (_, i) => { const t = (i / 6) * Math.PI; return [x + (0.0 - x) * Math.sin(t) * 0.8, -0.2 + 0.2 * Math.sin(t), -0.07 * Math.cos(t)]; }), 0.004);
  return join(body, arc(-0.045), arc(0.045));
}
/** Phone in the palm: 7.4 × 15 × 0.9 cm. The hand bone runs along +x of the socket. */
export function phone() { return box([0.15, 0.009, 0.074], [0.035, 0.03, 0], { n: 2, round: 14 }); }

/**
 * Backpack for one avatar: the bag against the back (moves with the upper spine), the straps laid over chest and
 * shoulders of this very body by casting rays at its rest pose, skinned like the cloth underneath.
 * g = buildGeometry(A), e = its entry.
 */
export function backpack(A, g, e, child) {
  const spine = A.bones.indexOf('Spine2'), U = A.unit;
  const torso = new Set(['Spine', 'Spine1', 'Spine2', 'L Clavicle', 'R Clavicle', 'Neck', 'L UpperArm', 'R UpperArm'].map((n) => A.bones.indexOf(n)));
  const arms = new Set(['L UpperArm', 'R UpperArm'].map((n) => A.bones.indexOf(n)));
  const bones = (v) => [0, 1, 2, 3].map((c) => (c === 3 ? g.bone[v * 4 + 3] & 31 : g.bone[v * 4 + c]));
  const P = (v) => [g.position[v * 4] * U, g.position[v * 4 + 1] * U, g.position[v * 4 + 2] * U];
  const l = e.lods[0], tris = [];
  let back = -9;
  const shoulder = A.skeletons[child].restp.slice(A.bones.indexOf('L UpperArm') * 3)[1];
  for (let i = l.start; i < l.start + l.count; i += 3) {
    const t = [g.index[i], g.index[i + 1], g.index[i + 2]];
    if (t.some((v) => g.bone[v * 4 + 3] >= 32 || !torso.has(g.bone[v * 4]))) continue;
    const q = t.map(P); tris.push([q, t, t.some((v) => arms.has(g.bone[v * 4]))]);
    for (const p of q) if (Math.abs(p[0]) < 0.12 && p[1] > shoulder - 0.36 && p[1] < shoulder + 0.02) back = Math.max(back, p[2]);
  }
  // where a ray from inside the body leaves it: distance, nearest corner of that triangle
  const cast = (o, d, sleeves = true) => {
    let far = -1, v = -1;
    for (const [q, t, arm] of tris) {
      if (arm && !sleeves) continue;
      const [a, b, c] = q, e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const px = d[1] * e2[2] - d[2] * e2[1], py = d[2] * e2[0] - d[0] * e2[2], pz = d[0] * e2[1] - d[1] * e2[0], det = e1[0] * px + e1[1] * py + e1[2] * pz;
      if (Math.abs(det) < 1e-9) continue;
      const s = [o[0] - a[0], o[1] - a[1], o[2] - a[2]], u = (s[0] * px + s[1] * py + s[2] * pz) / det;
      if (u < 0 || u > 1) continue;
      const qx = s[1] * e1[2] - s[2] * e1[1], qy = s[2] * e1[0] - s[0] * e1[2], qz = s[0] * e1[1] - s[1] * e1[0], w = (d[0] * qx + d[1] * qy + d[2] * qz) / det;
      if (w < 0 || u + w > 1) continue;
      const l = (e2[0] * qx + e2[1] * qy + e2[2] * qz) / det;
      if (l > far) { far = l; v = w > 0.5 ? t[2] : u > 0.5 ? t[1] : t[0]; }
    }
    return v < 0 ? null : { d: far, v };
  };
  const k = child.length === 2 ? 0.8 : 1, H = 0.43 * k, D = 0.15 * k, y = shoulder + 0.02 - H / 2, z = back + D / 2 - 0.02;
  const body = box([0.29 * k, H, D], [0, y, z], { n: 4, round: 5, taper: 0.08 });
  const pocket = box([0.23 * k, H * 0.42, D * 0.5], [0, y - H * 0.2, z + D * 0.45], { n: 3, round: 5, taper: 0.05 });
  pocket.shade.fill(0.86);
  const bag = join(body, pocket), skin = [];
  for (let i = 0; i < bag.position.length / 3; i++) skin.push(spine, 0, 0, 0, 255, 0, 0, 0);
  const out = { ...bag, skin };
  const w = 0.023 * k, lift = 0.01, y0 = shoulder - 0.1 * k, z0 = back - 0.12 * k, x0 = 0.1 * k;
  for (const side of [-1, 1]) {
    const mid = []; // { o: ray origin, p: point on the cloth }
    const reach = (o, dir, sleeves) => { const h = cast(o, dir, sleeves); if (h) mid.push({ o, sleeves, p: o.map((c, i) => c + dir[i] * h.d) }); };
    for (let i = 0; i <= 8; i++) { // from under the arm forward and up the chest
      const t = i / 8, f = (98 - 60 * t ** 0.8) * Math.PI / 180;
      reach([0, y0 - 0.2 * k * (1 - t), z0], [side * Math.sin(f), 0, -Math.cos(f)], false);
    }
    const last = mid.at(-1);
    for (let i = 1; i <= 11; i++) { // over the shoulder, down behind the bag's upper edge
      const a = (i / 11) * 152 * Math.PI / 180, m = Math.min(1, i / 4), x = last ? last.p[0] + (side * x0 - last.p[0]) * m : side * x0;
      reach([x, y0, z0], [0, Math.sin(a), -Math.cos(a)], true);
    }
    const b0 = out.position.length / 3;
    let lastV = 0;
    mid.forEach(({ o, sleeves, p }, i) => {
      const a = mid[Math.max(0, i - 1)].p, b = mid[Math.min(mid.length - 1, i + 1)].p, t = b.map((c, j) => c - a[j]), n = p.map((c, j) => c - o[j]);
      const nl = Math.hypot(...n); n.forEach((_, j) => { n[j] /= nl; });
      const c = [t[1] * n[2] - t[2] * n[1], t[2] * n[0] - t[0] * n[2], t[0] * n[1] - t[1] * n[0]], cl = Math.hypot(...c) || 1;
      for (const e of [-1, 0, 1]) {
        const q = p.map((v, j) => v + c[j] / cl * e * w - o[j]), l = Math.hypot(...q), dir = q.map((v) => v / l), h = cast(o, dir, sleeves), d = Math.max(h ? Math.min(h.d, l + 0.02) : l, l - 0.01) + lift + (e ? 0 : 0.003);
        out.position.push(...o.map((v, j) => v + dir[j] * d)); out.normal.push(...n); out.shade.push(e ? 0.72 : 0.85);
        if (h) lastV = h.v;
        const at = lastV;
        out.skin.push(...bones(at), ...g.weight.subarray(at * 4, at * 4 + 4));
      }
    });
    for (let i = 0; i + 1 < mid.length; i++) for (const e of [0, 1]) { const a = b0 + i * 3 + e; out.index.push(a, a + 1, a + 4, a, a + 4, a + 3); }
  }
  return out;
}

/** Everything carried, as extra entries of the shared geometry (g = buildGeometry(A), for the shape of the backs). */
export function things(A, g) {
  const socket = (name) => A.bones.length + SOCKETS.indexOf(name);
  return [
    { name: 'phone', bone: socket('phone'), ...phone() }, { name: 'bag', bone: socket('bag'), ...shoppingBag() },
    ...PEOPLE.flatMap((p, i) => (p.pack ? [{ name: `pack:${p.id}`, ...backpack(A, g, g.entries[i], p.cls) }] : [])),
  ];
}
