// Gothic Revival details in a façade frame (Node-safe): pointed-arch windows and doors with stone dressings,
// mullions, sub-arches and a roundel, buttresses with weathered set-offs. Owner: hero-lakeside agent.

/** Points of a pointed (two-centred) arch over u0..u1 springing at ys; k = radius / width (0.5 round, 1 equilateral). */
export function archPts(u0, u1, ys, k = 0.8, n = 6) {
  const w = u1 - u0, R = Math.max(0.5, k) * w, uc = (u0 + u1) / 2;
  const phi = Math.acos(Math.max(-1, Math.min(1, (uc - (u0 + R)) / R)));
  const left = [], right = [];
  for (let i = 0; i <= n; i++) {
    const a = Math.PI - ((Math.PI - phi) * i) / n;
    left.push([u0 + R + R * Math.cos(a), ys + R * Math.sin(a)]);
    right.push([u1 - R - R * Math.cos(a), ys + R * Math.sin(a)]);
  }
  return { left, right, apex: ys + R * Math.sin(phi), R };
}

/** The hole (for F.wall) of a pointed opening. */
export function archHole(o) {
  return { u0: o.u0, u1: o.u1, y0: o.y0, y1: archPts(o.u0, o.u1, o.ys, o.k).apex };
}

/**
 * Pointed opening in frame F (wall plane w = 0, already cut with archHole(o)).
 * o: { u0, u1, y0 (sill), ys (springing), k, depth, lights (1..4), door?, frame (dressing width) }
 * cols: { wall, dress, glass, door }
 */
export function archOpening(kit, F, o, cols, mats = { stone: 'ashlar', glass: 'glass', door: 'ashlar' }, near = true) {
  const n = near ? 7 : 3;
  const { left, right, apex } = archPts(o.u0, o.u1, o.ys, o.k, n);
  const d = o.depth ?? 0.3;
  const S = mats.stone;
  // spandrels: wall between the arch and the hole's top (y = apex)
  for (const arc of [left, right]) {
    for (let i = 0; i + 1 < arc.length; i++) {
      const p = arc[i], q = arc[i + 1];
      F.poly(S, [[p[0], p[1], 0], [q[0], q[1], 0], [q[0], apex, 0], [p[0], apex, 0]], cols.wall);
    }
  }
  // reveals: jambs, sill, arch soffit
  const jc = cols.dress;
  F.poly(S, [[o.u0, o.y0, 0], [o.u0, o.y0, -d], [o.u0, o.ys, -d], [o.u0, o.ys, 0]], jc);
  F.poly(S, [[o.u1, o.y0, 0], [o.u1, o.ys, 0], [o.u1, o.ys, -d], [o.u1, o.y0, -d]], jc);
  if (!o.door) F.poly(S, [[o.u0, o.y0, 0], [o.u1, o.y0, 0], [o.u1, o.y0 - 0.06, -d], [o.u0, o.y0 - 0.06, -d]], jc); // splayed sill
  for (const arc of [left, right]) {
    for (let i = 0; i + 1 < arc.length; i++) {
      const p = arc[i], q = arc[i + 1];
      F.poly(S, [[p[0], p[1], 0], [q[0], q[1], 0], [q[0], q[1], -d], [p[0], p[1], -d]], jc);
    }
  }
  // the glazing / door leaf
  const uc = (o.u0 + o.u1) / 2;
  const outline = [[o.u0, o.y0], [o.u1, o.y0], ...right, ...left.slice().reverse()];
  const fill = o.door ? mats.door : mats.glass;
  const fc = o.door ? cols.door : cols.glass;
  F.poly(fill, outline.map(([u, y]) => [u, y, -d]), fc);
  // dressings: a slightly proud stone surround (jambs + hood) on the wall face
  const fw = o.frame ?? 0.18, pr = 0.05;
  if (near) {
    F.box(S, o.u0 - fw, o.u0, o.y0 - (o.door ? 0 : 0.12), o.ys, 0, pr, cols.dress, false, true, false);
    F.box(S, o.u1, o.u1 + fw, o.y0 - (o.door ? 0 : 0.12), o.ys, 0, pr, cols.dress, false, true, false);
    const outer = archPts(o.u0 - fw, o.u1 + fw, o.ys, (o.k * (o.u1 - o.u0) + fw) / (o.u1 - o.u0 + 2 * fw), n);
    for (const [arc, arcO] of [[left, outer.left], [right, outer.right]]) {
      for (let i = 0; i + 1 < arc.length; i++) {
        const p = arc[i], q = arc[i + 1], P = arcO[i], Q = arcO[i + 1];
        F.poly(S, [[p[0], p[1], pr], [q[0], q[1], pr], [Q[0], Q[1], pr], [P[0], P[1], pr]], cols.dress);
        F.poly(S, [[P[0], P[1], 0], [Q[0], Q[1], 0], [Q[0], Q[1], pr], [P[0], P[1], pr]], cols.dress);
      }
    }
    if (!o.door) F.box(S, o.u0 - fw - 0.05, o.u1 + fw + 0.05, o.y0 - 0.2, o.y0 - 0.08, 0, 0.12, cols.dress); // sill
  }
  // tracery: mullions, sub-arches, a roundel in the head
  const L = o.lights ?? 1;
  if (!o.door && L > 1 && near) {
    const dm = -d + 0.06, mw = 0.11;
    const lw = (o.u1 - o.u0) / L;
    for (let i = 1; i < L; i++) {
      const u = o.u0 + i * lw;
      F.box(S, u - mw / 2, u + mw / 2, o.y0, o.ys + lw * 0.55, dm - 0.06, dm + 0.04, cols.dress, true);
    }
    // sub-arches over each light
    const sub = [];
    for (let i = 0; i < L; i++) sub.push(archPts(o.u0 + i * lw, o.u0 + (i + 1) * lw, o.ys, 0.75, 4));
    for (const a of sub) {
      for (const arc of [a.left, a.right]) {
        for (let i = 0; i + 1 < arc.length; i++) {
          const p = arc[i], q = arc[i + 1];
          F.poly(S, [[p[0], p[1], dm], [q[0], q[1], dm], [q[0], q[1] + mw, dm], [p[0], p[1] + mw, dm]], cols.dress);
        }
      }
    }
    // roundel (foiled circle) between the sub-arches and the main apex
    const top = Math.max(...sub.map((a) => a.apex));
    const r = Math.min((apex - top) * 0.42, (o.u1 - o.u0) * 0.28);
    if (r > 0.12) {
      const cy = top + (apex - top) * 0.5, seg = 14;
      const ri = r - mw;
      for (let i = 0; i < seg; i++) {
        const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
        F.poly(S, [[uc + Math.cos(a0) * ri, cy + Math.sin(a0) * ri, dm], [uc + Math.cos(a1) * ri, cy + Math.sin(a1) * ri, dm],
          [uc + Math.cos(a1) * r, cy + Math.sin(a1) * r, dm], [uc + Math.cos(a0) * r, cy + Math.sin(a0) * r, dm]], cols.dress);
      }
      // foils: three small cusps inside
      for (let f = 0; f < 4; f++) {
        const a = Math.PI / 4 + (f * Math.PI) / 2, cr = ri * 0.42;
        F.poly(S, [[uc, cy, dm + 0.01], [uc + Math.cos(a - 0.5) * (ri - cr * 0.2), cy + Math.sin(a - 0.5) * (ri - cr * 0.2), dm + 0.01],
          [uc + Math.cos(a + 0.5) * (ri - cr * 0.2), cy + Math.sin(a + 0.5) * (ri - cr * 0.2), dm + 0.01]].map(([u, y, w], j) => (j === 0 ? [u + Math.cos(a) * ri * 0.55, y + Math.sin(a) * ri * 0.55, w] : [u, y, w])), cols.dress);
      }
    }
    // a transom in tall windows
    if (o.ys - o.y0 > 3.2) F.box(S, o.u0, o.u1, o.y0 + (o.ys - o.y0) * 0.5, o.y0 + (o.ys - o.y0) * 0.5 + mw, dm - 0.04, dm + 0.03, cols.dress, true);
  }
  // leaded lights: a few horizontal cames (thin dark lines) on the glass
  if (!o.door && near) {
    for (let y = o.y0 + 0.45; y < o.ys; y += 0.45) F.rect(mats.glass, o.u0, o.u1, y, y + 0.025, -d + 0.01, cols.came ?? [0.02, 0.02, 0.02]);
  }
  if (o.door && near) {
    // boarded door leaf: two leaves, iron straps
    F.box(mats.door, uc - 0.02, uc + 0.02, o.y0, o.ys + 0.3, -d, -d + 0.04, cols.door, true);
    for (const y of [o.y0 + 0.5, o.ys - 0.4]) F.box(mats.glass, o.u0 + 0.05, o.u1 - 0.05, y, y + 0.06, -d, -d + 0.02, [0.03, 0.03, 0.03], true);
  }
}

/** Buttress at u (centre) of width bw projecting p, with set-offs, from y0 to yTop. */
export function buttress(kit, F, mat, u, bw, p, y0, yTop, col, near = true) {
  const u0 = u - bw / 2, u1 = u + bw / 2;
  if (!near) { F.wedge(mat, u0, u1, y0, 0, p, yTop + 0.4, yTop - 0.2, col); return; }
  const h = yTop - y0;
  const y1 = y0 + h * 0.55;
  F.box(mat, u0, u1, y0, y1, 0, p, col, false, true, false);
  F.wedge(mat, u0, u1, y1, 0, p, y1 + 0.35, y1 + 0.05, col);
  const p2 = p * 0.62;
  F.box(mat, u0 + 0.03, u1 - 0.03, y1 + 0.05, yTop, 0, p2, col, false, false, false);
  F.wedge(mat, u0 + 0.03, u1 - 0.03, yTop, 0, p2, yTop + 0.55, yTop + 0.02, col);
}
