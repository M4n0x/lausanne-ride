// Retaining walls data (pipeline/walls/build.py → public/data/walls/walls.json.gz; the game loads walls.pack.json.gz, the same walls in fewer
// bytes: pipeline/walls/wall_pack.py, unpackWalls()). Node-safe. Owner: walls.
//   { walls: [{ k: 'osm'|'bank'|'drop'|'portal', s: ±1 (low side right of the point order = +1),
//               p: [x, z, yBottom, yTop, ...], m: 0 stone ashlar | 1 concrete, open?: [width, height] (portals),
//               b?: [backfill depth per point (m)], d?: how far one looks into a closed tunnel mouth (m), y0?: road level there,
//               par?: 1 (w17: portal under a street: the street's parapet, 1 m, goes on over it),
//               thru?: 1 (portal of a through-barrel), nt?: 1 (guard round an open stairwell),
//               g?: 1 (w15: the ground's step right behind a building's façade: plain concrete, seen where that façade
//               ends below the ground or has a gap),
//               r?: 1 (w19: a railing stands on its coping, drawn with the fences by the props layer; another number: its height
//               over the ground, m: it stands on a parapet and reaches over that; [[from, to], ...]: only there, m along the line),
//               t?: [[from, to, dy, dyTo?], ...] (w20: from there to there, m along the line, its top stands dy m higher than `p` says: measured, crests.py;
//               with dyTo it goes from dy to dyTo: a garden wall with a level top over a lane that falls;
//               only what is drawn and what holds a rider back: asMeasured(); the ground is cut along the whole wall as `p` has it),
//               h?: 1 (w19: drawn by a hero model, with its colliders: here only for the cut in the ground),
//               u?: 1 (w17: the abutment under a bridge's end: the street behind it lies FLUSH m over its top),
//               o?: 1 (w19: something passes below its foot: it ends in the air there; every other wall reaches down to the ground; 2: a room lies behind, no face of the ground under it),
//               x?: [m, m] (w19: this much of the wall's start and end is not cut into the ground: a way leads past there),
//               a?: m (w20, portal and barrel: the opening ends in a round vault: this much of its height lies between the spring line and the crown),
//               f?: 1 (w20, portal: its front is drawn by src/world/roads/arched.js; solid and cut into the ground as any other),
//               q?: [tone, red, blue] (w19, hundredths: how light it is over asphalt, its red and blue over its green, measured on photos), v?: 1 (concrete under plaster),
//               i?: tenths of its face under ivy, as photos show it (all three: pipeline/walls/stone.py) }] }
//   k: 'barrel' (w12): a tunnel drawn mouth to mouth; p = [x, z, floor, ceiling, ...], open = [width, height],
//   dig = [the pieces (point numbers) the ground reaches into: the ground shader discards it there], into = the barrel it
//   joins at its last point (a slip road: junction.js).

export const WALLS_FILE = 'walls/walls.pack.json.gz';

const unpacked = new WeakMap();
/** walls.pack.json.gz as walls.json.gz has it (each wall with its points `p`); any other object as it is. */
export function unpackWalls(json) {
  if (!json?.cols) return json;
  if (unpacked.has(json)) return unpacked.get(json);
  const { cols: [X, Z, B, T], unit, walls, ...rest } = json;
  let i = 0, x = 0, z = 0, y = 0;
  const out = { ...rest, walls: walls.map(({ n, ...w }) => {
    const p = new Array(4 * n);
    for (let k = 0; k < n; k++, i++) { x += X[i]; z += Z[i]; y += B[i]; p[4 * k] = x / unit; p[4 * k + 1] = z / unit; p[4 * k + 2] = y / unit; p[4 * k + 3] = (y + T[i]) / unit; }
    return { ...w, p };
  }) };
  unpacked.set(json, out);
  return out;
}
/** Wall body thickness (m) and coping height (m). */
export const THICK = 0.5, COPING = 0.12;
/** m: a drop wall's top is this far over the ground behind it. */
export const PARAPET = 1.0;
/** (w20) A round vault over an opening 2h wide, `rise` from its spring line to the crown: [[l, m below the crown], …] from side to side, a step of
 *  about `step` m. */
export function vaulted(h, rise, step = 0.9) {
  const R = (h * h + rise * rise) / (2 * rise), end = rise > R ? Math.PI - Math.asin(h / R) : Math.asin(Math.min(1, h / R)), n = Math.max(6, Math.ceil((2 * end * R) / step));
  return Array.from({ length: n + 1 }, (_, i) => { const a = -end + (2 * end * i) / n; return i === 0 ? [-h, rise] : i === n ? [h, rise] : [R * Math.sin(a), R - R * Math.cos(a)]; });
}
/** How far the street runs over the top of an abutment (m; pipeline/walls/build.py). */
export const FLUSH = 0.12;

/** Where a railing stands on a wall of parseWalls(): straight pieces [x0, z0, x1, z1]. */
export function railPieces(w) {
  const runs = Array.isArray(w.rail) ? w.rail : w.rail ? [[0, Infinity]] : [], out = [];
  for (let k = 0, s = 0; k + 1 < w.pts.length; k++) {
    const a = w.pts[k], b = w.pts[k + 1], dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz);
    for (const [from, to] of runs) {
      const u = Math.max(0, (from - s) / L), v = Math.min(1, (to - s) / L);
      if (v > u) out.push([a.x + dx * u, a.z + dz * u, a.x + dx * v, a.z + dz * v]);
    }
    s += L;
  }
  return out;
}

/** (w20) The walls of parseWalls() with the edge the laser shows: one with other tops here and there (`t`) in pieces, each with its own. `lip`: how far under
 *  its top a piece holds a rider back (colliders.js). */
export function asMeasured(walls) {
  return walls.flatMap((w) => {
    if (!w.tops) return [w];
    const P = w.pts, S = [0], out = [];
    for (let k = 1; k < P.length; k++) S.push(S[k - 1] + Math.hypot(P[k].x - P[k - 1].x, P[k].z - P[k - 1].z));
    const end = S[S.length - 1], level = w.kind === 'drop' ? PARAPET : COPING;
    const at = (s, dy) => {
      let k = 0; while (k + 2 < P.length && s > S[k + 1]) k++;
      const a = P[k], b = P[k + 1], L = S[k + 1] - S[k], f = Math.min(1, Math.max(0, (s - S[k]) / L)), q = { ...(f < 0.5 ? a : b) };
      for (const c of ['x', 'z', 'yb', 'yt', 'back']) q[c] = a[c] + (b[c] - a[c]) * f;
      if (f > 0.001 && f < 0.999) { q.nx = (-(b.z - a.z) / L) * w.side; q.nz = ((b.x - a.x) / L) * w.side; }
      q.yt = Math.max(q.yb + 0.1, q.yt + dy);
      return q;
    };
    const piece = (a, b, dy, dyTo = dy) => {
      const up = (s) => dy + ((dyTo - dy) * (s - a)) / (b - a);
      if (b - a > 0.05) out.push({ ...w, from: a, lip: level + Math.min(dy, dyTo) < 0.5 ? 0.25 : 0, pts: [a, ...S.filter((s) => s > a + 0.05 && s < b - 0.05), b].map((s) => at(s, up(s))) });
    };
    let s = 0;
    for (const [a, b, dy, dyTo] of w.tops) { piece(s, Math.min(a, end), 0); piece(Math.max(s, a), Math.min(b, end), dy, dyTo); s = Math.max(s, Math.min(b, end)); }
    piece(s, end, 0);
    return out;
  });
}

/** The number that picks a wall's stone, stains and ivy: from its name (one without: from its place, to 6 m). It was its place in the list before, and with every
 *  wall more or less all later ones in the city changed between bare and green (w19). */
export function numberOf(w) {
  let h = 2166136261;
  for (const c of w.id != null ? String(w.id) : `${Math.round(w.p[0] / 6)},${Math.round(w.p[1] / 6)}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return (h >>> 0) % 9973;
}

/** → [{ kind, side, pts: [{x, z, yb, yt, nx, nz}], open }] — n = unit normal towards the low side. */
export function parseWalls(json) {
  json = unpackWalls(json);
  const out = [];
  for (const w of json?.walls ?? []) {
    const p = w.p, n = p.length / 4;
    const pts = [];
    for (let k = 0; k < n; k++) {
      const q = { x: p[k * 4], z: p[k * 4 + 1], yb: p[k * 4 + 2], yt: p[k * 4 + 3], nx: 0, nz: 0, back: Array.isArray(w.b) ? (w.b[k] ?? 0) : (w.b || 0) };
      const l = pts[pts.length - 1];
      if (!l || Math.hypot(q.x - l.x, q.z - l.z) > 0.05) pts.push(q); // drop repeated points
    }
    if (pts.length < 2) continue;
    for (let k = 0; k < pts.length; k++) {
      let a = pts[Math.max(k - 1, 0)], b = pts[Math.min(k + 1, pts.length - 1)];
      if (Math.hypot(b.x - a.x, b.z - a.z) < 1e-3) [a, b] = k > 0 ? [pts[k - 1], pts[k]] : [pts[k], pts[k + 1]]; // doubles back
      const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1;
      pts[k].nx = (-dz / L) * w.s; pts[k].nz = (dx / L) * w.s; // right of the direction × side
    }
    const mat = w.g ? 1 : w.m ?? (w.k === 'portal' ? 1 : 0);
    out.push({ no: w.g ? -1 : numberOf(w), tone: w.c ?? null, shade: w.q ?? null, plaster: !!w.v, green: w.i ?? null, id: w.id ?? null, kind: w.k, side: w.s, pts, open: w.open || null, mat, depth: w.d || 0, y0: w.y0 ?? null, thru: !!w.thru, hero: !!w.h, railed: !!w.par, rail: w.r ?? 0, tops: w.t ?? null, into: w.into ?? null, guard: !!w.nt, hidden: !!w.g, flush: !!w.u, spans: !!w.o, room: w.o === 2, ease: w.x ?? null, arch: w.a ?? 0, face: !!w.f });
  }
  return out;
}
