// Retaining walls (Wave 9): OSM barrier=retaining_wall, way-edge banks and drops found in the heightfield,
// road tunnel portals (pipeline/walls/build.py). Owner: walls (ground agent).
// Geometry per wall: a vertical face on the low side from the buried foot to the coping, a coping slab
// (lip, top, back lip) and a back face buried in the high ground; end caps. The ground steps at the wall's
// face: cut.js cuts the terrain grid along it (w15; before, triangles up to 2 m wide crossed the face, and
// caps behind the walls hid the trough the bake digs there).
// Three merged meshes = 3 draw calls: cut blocks, squared rubble in courses (most old walls; tinted molasse or
// limestone) and grey concrete (road walls, portals). World-space UVs, vertex colours for the
// per-wall tone, a damp darker foot and the light falling off in the tunnels.
import { run } from '../../core/slice.js';
import { cellSteps } from '../../core/cells.js';
import { CONFIG } from '../../core/config.js';
import { parseWalls, asMeasured, vaulted, WALLS_FILE, THICK, COPING } from './format.js';
import { pbrMaps } from '../../core/pbr.js';
import { weather, BLOCKS, CONCRETE, RUBBLE } from './material.js';
import { neighbours, outside, inside } from './junction.js';
import { loadWallRooms, withOpenings } from '../subways/openings.js';
import { withFront, drawFront } from '../riponne/parking.js';

/** Walls photos show without ivy (-1) or green from end to end (1); all others as chance has it (material.js) */
const IVY = { 'cathedrale-sud': -1, 'rumine-terrasse': -1, 'eveche-cour': 1, 'madeleine-efeu': 1, 'top-mudac-g.0': -1, 'mon-repos-fond': -1, 'mon-repos-cour-o': -1, 'mon-repos-porte-o': -1 };
const TILE = [1.6, 2.6, 2.4]; // m per texture repeat, by what the wall is made of (concrete: two shutter boards, see material.js)
// (w19) How light a wall is over asphalt: usual for its material, and the spread between walls (natural logarithm, from end to end); measured on 55 walls against
// the road before them (pipeline/walls/looks.json). They were nearly twice as light, cut blocks four times. MEAN: colour of the maps (with the tint in load()), ASPHALT:
// of the road's; WORN: what is left of it on average under the stains of material.js and towards the foot.
const USUAL = [1.0, 1.4, 1.2], SPREAD = 0.8, HUE = [[1.01, 0.93], [1.0, 0.98], [1.01, 0.92]];
const MEAN = [[0.501, 0.490, 0.471], [0.394, 0.381, 0.340], [0.208, 0.206, 0.200]], ASPHALT = 0.085, WORN = 0.76;
/** Factors on a wall's map: { tone, tint }, from what was measured on it or else from its number `c`. */
export function shadeOf(w, c) {
  const h = hash(c + 0.13), h2 = hash(c * 3.1 + 0.07), m = w.mat;
  const [t, r, b] = w.shade ? w.shade.map((v) => v / 100) : [USUAL[m] * Math.exp(SPREAD * (h - 0.5)), HUE[m][0] + 0.08 * (h2 - 0.5), HUE[m][1] - 0.12 * (h2 - 0.5)];
  const g = (ASPHALT * t) / (MEAN[m][1] * WORN);
  return { tone: g, tint: [(r * MEAN[m][1]) / MEAN[m][0], 1, (b * MEAN[m][1]) / MEAN[m][2]] };
}
const BURIED = 0.4; // m of the face under the ground at the foot (pipeline/walls/build.py)
const BEHIND = 0.3; // m: a wall right behind a building's façade (`g`); its coping closes the gap between them
// (w16) A second sheet inside each wall and around each tunnel, for the shadow map only. A thin shell shades what touches it no
// closer than the map's bias: a line of sunlight ran along the foot of every wall in its own shade and along the tunnels' edges.
const CORE = 0.3, SKIN = 0.6; // m behind the face
const BACK = 1.3, UNDER = 0.2; // m: a wall's back goes this far down below its coping, or this far into the ground behind where that is lower (w17)
const SPAN = 2; // m: see skirts (walls that span an opening only)
const BED = 2.6; // m under the lake's surface: its bed is drawn that deep (terrain/geometry.js LAKE_DROP), a wall in the water goes down to it

function hash(n) { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }

/** Lowest lower edge of a wall's back between its points p and q, so that no gap opens over the ground behind: [y at p, y at q]. */
export function backFoot(ground, p, q, T) {
  const S = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.z - p.z))), Y = [];
  for (let j = 0; j <= S; j++) {
    const t = j / S, x = p.x + (q.x - p.x) * t, z = p.z + (q.z - p.z) * t, nx = p.nx + (q.nx - p.nx) * t, nz = p.nz + (q.nz - p.nz) * t;
    Y.push(Math.min(ground(x - nx * (T + 0.1), z - nz * (T + 0.1)), ground(x - nx * (T + 0.5), z - nz * (T + 0.5))));
  }
  const a = Y[0], b = Y[S];
  let over = 0;
  for (let j = 1; j < S; j++) over = Math.max(over, a + ((b - a) * j) / S - Y[j]);
  return [a - over - UNDER, b - over - UNDER];
}

/** What the front of a wall lacks between its foot and the ground before it (w17), metre by metre: [[from, to (shares of p–q), y at
 *  from, y at to]]. Only a wall that `spans` an opening stays where it ends SPAN or more over the ground: the m2 passes under the abutments
 *  of the Pont Bessières. (w19: any wall did, and 340 m of garden and street walls hung over a dip before them.) */
export function skirts(ground, p, q, spans = false) {
  const n = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.z - p.z))), out = [];
  const foot = (t) => p.yb + (q.yb - p.yb) * t, low = (t) => {
    const x = p.x + (q.x - p.x) * t, z = p.z + (q.z - p.z) * t, nx = p.nx + (q.nx - p.nx) * t, nz = p.nz + (q.nz - p.nz) * t;
    return Math.min(ground(x + nx * 0.05, z + nz * 0.05), ground(x + nx * 0.12, z + nz * 0.12)) - 0.1;
  };
  for (let k = 0; k < n; k++) {
    const T = [0, 1, 2, 3, 4].map((j) => (k + j / 4) / n), Y = T.map(low), hang = Math.max(...T.map((t, j) => foot(t) - Y[j]));
    if (hang <= 0 || (spans && hang >= SPAN)) continue;
    const a = Math.min(foot(T[0]), Y[0]), b = Math.min(foot(T[4]), Y[4]), over = Math.max(0, ...Y.map((y, j) => a + ((b - a) * j) / 4 - y));
    out.push([T[0], T[4], a - over, b - over]);
  }
  return out;
}

const JUMP = 1.0, STEEP = 1.2;   // m, m per m
/** A wall whose top climbs over JUMP at STEEP or more (from one wall to the higher one behind it, w19) in pieces that end upright: drawn in one its
 *  coping was a strip twisted up the face (70 places; Escaliers de l'Europe). The higher piece begins where the climb began. */
export function stepped(w) {
  if (w.kind === 'portal' || w.kind === 'barrel' || w.pts.length < 2) return [w];
  const out = [];
  let run = [w.pts[0]];
  for (let k = 1; k < w.pts.length; k++) {
    const a = run[run.length - 1], b = w.pts[k], up = b.yt - a.yt;
    if (Math.abs(up) <= JUMP || Math.abs(up) <= STEEP * Math.hypot(b.x - a.x, b.z - a.z)) { run.push(b); continue; }
    if (up > 0) {                             // the climb belongs to what comes after it …
      if (run.length > 1) out.push(run);
      run = [{ ...a, yt: b.yt }, b];
    } else {                                  // … or to what came before
      run.push({ ...b, yt: a.yt });
      out.push(run);
      run = [b];
    }
  }
  if (run.length > 1) out.push(run);
  return out.map((pts) => ({ ...w, pts }));
}

/** (w36) For every wall whether the leaves on it run on beyond its [start, end]: true where the next wall has a share of leaves too, as photos show both. Everywhere else they
 *  thin out (material.js THIN): they were cut off along an upright line where the entry of the wall ends. */
export function leafEnds(walls) {
  const full = walls.map((w) => (w.green >= 1 ? [w.pts[0], w.pts[w.pts.length - 1]] : null));
  return walls.map((w, k) => [0, 1].map((e) => !!full[k] && full.some((E, j) => j !== k && E?.some((q) => Math.hypot(q.x - full[k][e].x, q.z - full[k][e].z) < 0.3))));
}
const ON = 100; // m beyond an end where the leaves run on

/** Build {position, normal, uv, color, wall, ends, index} arrays for a list of walls (wall, ends: see material.js); `on`: what leafEnds says of them.
 *  `ground` (x, z) => y: closes the step where the street lies higher than the floor of an open tunnel, and the back of a wall
 *  down to the ground behind it (w17: 4 of 23 km ended above it: a floating slab, or the bare frame of its coping). */
export function buildWallArrays(walls, ground = null, on = leafEnds(walls)) {
  const o = { P: [], N: [], U: [], C: [], W: [], E: [], I: [], v: 0 };
  let tint = [1, 1, 1], seed = 0;
  const NONE = [0, -1], DRY = [NONE, NONE, NONE, NONE], SLAB = [[1, -1], [1, -1], [1, -1], [1, -1]]; // no weather: caps, tunnels; copings
  const IN = [0, 0];
  const quad = (a, b, c, d, n, uv, col, wall = DRY, ea = IN, eb = IN) => { // a,b,c,d counter-clockwise seen from n; ea at a and d, eb at b and c
    for (const [p, t, k, w, e] of [[a, uv[0], col[0], wall[0], ea], [b, uv[1], col[1], wall[1], eb], [c, uv[2], col[2], wall[2], eb], [d, uv[3], col[3], wall[3], ea]]) {
      o.P.push(p[0], p[1], p[2]); o.N.push(n[0], n[1], n[2]); o.U.push(t[0], t[1]); o.C.push(k * tint[0], k * tint[1], k * tint[2]);
      o.W.push(w[0], w[1], seed); o.E.push(e[0], e[1]);
    }
    o.I.push(o.v, o.v + 1, o.v + 2, o.v, o.v + 2, o.v + 3); o.v += 4;
  };
  // quad from 4 corners in any loop order, wound to face n; world-space UVs (planar on the face)
  const quadN = (a, b, c, d, n, col, tile) => {
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const fw = cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2] >= 0;
    const pts = fw ? [a, b, c, d] : [d, c, b, a];
    const cs0 = Array.isArray(col) ? col : [col, col, col, col], cs = fw ? cs0 : [cs0[3], cs0[2], cs0[1], cs0[0]];
    const flat = Math.abs(n[1]) > 0.5;
    const uv = pts.map((p) => flat ? [p[0] / tile, p[2] / tile] : [(p[0] * n[2] - p[2] * n[0]) / tile, p[1] / tile]);
    quad(pts[0], pts[1], pts[2], pts[3], n, uv, cs);
  };
  // w12: through-barrel of a short tunnel, headwall to headwall: floor, walls and ceiling in ~3 m slices,
  // daylight near both mouths falling to the lit-tunnel level inside, a light strip every ~6 m
  const BEND_OV = 0.6; // m
  const LAP = 0.06; // m: walls and ceiling reach into the headwall (a slit of sky stood between them)
  const OUT = 0.05; // m: ...and stand this far behind the edge of its opening (the data is rounded: they showed inside it as a white line)
  const barrel = (w, tone) => {
    const [ow] = w.open || [7, 4.5], h = ow / 2 + OUT, tile = TILE[w.mat];
    const rise = w.arch ? w.arch + OUT : 0, V = rise ? vaulted(h, rise) : null, R = rise && (h * h + rise * rise) / (2 * rise); // (w20) a round vault
    const pts = w.pts, room = neighbours(w, walls); // (w15) one room with these: no wall between them, one floor and ceiling
    let tot = 0; for (let k = 0; k + 1 < pts.length; k++) tot += Math.hypot(pts[k + 1].x - pts[k].x, pts[k + 1].z - pts[k].z);
    const lum = (s) => { const e = w.into ? s : Math.min(s, tot - s); return tone * (V ? 0.09 + 0.45 * Math.exp(-e / 7) : 0.12 + 0.55 * Math.exp(-e / 4)); };       // (a vault of stone: black with soot)
    let s0 = 0, nextLight = 3;
    for (let k = 0; k + 1 < pts.length; k++) {
      const a = pts[k], b = pts[k + 1], len = Math.hypot(b.x - a.x, b.z - a.z);
      if (len < 1e-3) continue;
      {
        const H = h + SKIN, e0 = k === 0 ? CORE / len : 0, e1 = k + 2 < pts.length ? 1 : 1 - CORE / len, ux = (b.x - a.x) / len, uz = (b.z - a.z) / len;
        const Q = (t, l, dy) => [a.x + (b.x - a.x) * t - uz * l, (dy > 0 ? a.yt + (b.yt - a.yt) * t : a.yb + (b.yb - a.yb) * t) + dy, a.z + (b.z - a.z) * t + ux * l];
        // (w19) under a street it stays below the street: 0.6 m over the ceiling it lay on the road at the mouth of the Tunnel de Chauderon and shaded it (report 35)
        let up = SKIN;
        for (let i = 0, n = ground ? Math.max(1, Math.ceil((len * (e1 - e0)) / 2)) : -1; i <= n; i++) for (const l of [-H, -H / 2, 0, H / 2, H]) {
          const t = e0 + ((e1 - e0) * i) / n, [x, y, z] = Q(t, l, 1e-6), g = ground(x, z) - y;
          if (g > 0) up = Math.min(up, Math.max(0.02, g - 0.12));
        }
        quadN(Q(e0, -H, up), Q(e1, -H, up), Q(e1, H, up), Q(e0, H, up), [0, -1, 0], 0, TILE[CONCRETE]);
        for (const l of [-H, H]) {
          const p = Q(e0, l, 1), q = Q(e1, l, 1), sg = l < 0 ? 1 : -1;
          for (const [f, g] of outside(p[0], p[2], q[0], q[2], room)) {
            const v0 = e0 + (e1 - e0) * f, v1 = e0 + (e1 - e0) * g;
            quadN(Q(v0, l, -SKIN), Q(v1, l, -SKIN), Q(v1, l, up), Q(v0, l, up), [-uz * sg, 0, ux * sg], 0, TILE[CONCRETE]);
          }
        }
      }
      const nx = -(b.z - a.z) / len, nz = (b.x - a.x) / len; // right of the direction
      const S = Math.max(1, Math.ceil(len / 3));
      for (let j = 0; j < S; j++) {
        const t0 = j / S, t1 = (j + 1) / S, sa = s0 + len * t0, sb = s0 + len * t1;
        const P = (t, o, top) => {
          const y = top ? a.yt + (b.yt - a.yt) * t + OUT : a.yb + (b.yb - a.yb) * t;
          return [a.x + (b.x - a.x) * t + nx * o, y, a.z + (b.z - a.z) * t + nz * o];
        };
        const ca = lum(sa), cb = lum(sb), [fa, fb] = [ca, cb].map((c) => Math.max(c * 0.55, tone * 0.26)); // floor: as light as the road on it (w16)
        // w13: floor, walls and ceiling run BEND_OV past each inner joint, so the outer side of a bend has no slit
        const u0 = j === 0 ? -(k > 0 ? BEND_OV : LAP) / len : t0, u1 = j === S - 1 ? t1 + (k + 2 < pts.length ? BEND_OV : LAP) / len : t1;
        const own = !w.into || [[u0, -h], [u0, h], [u1, -h], [u1, h]].some(([t, o]) => { const p = P(t, o, false); return !inside(p[0], p[2], room); });
        if (own) {
          quadN(P(u0, -h, false), P(u1, -h, false), P(u1, h, false), P(u0, h, false), [0, 1, 0], [fa, fb, fb, fa], TILE[CONCRETE]);
          if (!V) quadN(P(u0, -h, true), P(u1, -h, true), P(u1, h, true), P(u0, h, true), [0, -1, 0], [ca * 0.7, cb * 0.7, cb * 0.7, ca * 0.7], TILE[CONCRETE]);
          else for (let i = 0; i + 1 < V.length; i++) {
            const at = (t, [l, d]) => { const p = P(t, l, true); p[1] -= d; return p; }, m = (V[i][0] + V[i + 1][0]) / 2 / R, f = 0.7 + 0.3 * Math.abs(m);
            quadN(at(u0, V[i]), at(u1, V[i]), at(u1, V[i + 1]), at(u0, V[i + 1]), [-nx * m, -Math.sqrt(1 - m * m), -nz * m], [ca * f, cb * f, cb * f, ca * f], tile);
          }
        }
        for (const o of [-h, h]) {
          const p = P(u0, o, false), q = P(u1, o, false), sg = o < 0 ? 1 : -1;
          for (const [f, g] of outside(p[0], p[2], q[0], q[2], room)) {
            const v0 = u0 + (u1 - u0) * f, v1 = u0 + (u1 - u0) * g;
            const up = (t) => { const p = P(t, o, true); p[1] -= rise; return p; };
            quadN(P(v0, o, false), P(v1, o, false), up(v1), up(v0), [nx * sg, 0, nz * sg], [ca, cb, cb, ca], tile);
          }
        }
        while (nextLight >= sa && nextLight < sb && nextLight < tot - 2) { // ceiling light strip
          const every = V ? 12 : 6, wide = V ? 0.2 : 0.5;
          if (!own) { nextLight += every; continue; }
          const tm = (nextLight - s0) / len, dt = (V ? 0.35 : 0.4) / len, yl = (q) => P(q, 0, true)[1] - (V ? 0.06 : 0.02);
          const L0 = P(tm - dt, -wide, true), L1 = P(tm + dt, -wide, true), L2 = P(tm + dt, wide, true), L3 = P(tm - dt, wide, true);
          L0[1] = yl(tm - dt); L1[1] = yl(tm + dt); L2[1] = yl(tm + dt); L3[1] = yl(tm - dt);
          quadN(L0, L1, L2, L3, [0, -1, 0], 1.6, TILE[CONCRETE]);
          nextLight += every;
        }
      }
      s0 += len;
    }
  };
  // w15: a street tunnel that stays closed says so: a red and white arm on two posts, 0.4 m inside the mouth
  const barrier = (Pt, h, y0, n, U) => {
    const own = tint, m = n.map((v) => -v), Um = U.map((v) => -v), box = (l0, l1, o0, o1, ya, yb) => {
      quadN(Pt(l0, o1, ya), Pt(l1, o1, ya), Pt(l1, o1, yb), Pt(l0, o1, yb), n, 1, TILE[CONCRETE]);
      quadN(Pt(l0, o0, ya), Pt(l1, o0, ya), Pt(l1, o0, yb), Pt(l0, o0, yb), m, 1, TILE[CONCRETE]);
      quadN(Pt(l0, o0, yb), Pt(l1, o0, yb), Pt(l1, o1, yb), Pt(l0, o1, yb), [0, 1, 0], 1, TILE[CONCRETE]);
      quadN(Pt(l0, o0, ya), Pt(l0, o1, ya), Pt(l0, o1, yb), Pt(l0, o0, yb), Um, 1, TILE[CONCRETE]);
      quadN(Pt(l1, o0, ya), Pt(l1, o1, ya), Pt(l1, o1, yb), Pt(l1, o0, yb), U, 1, TILE[CONCRETE]);
    };
    tint = [0.16, 0.17, 0.18];
    for (const l of [-h + 0.12, h - 0.24]) box(l, l + 0.12, -0.5, -0.38, y0, y0 + 1.12);
    const N = Math.round((2 * h - 0.5) / 0.5), step = (2 * h - 0.5) / N;
    for (let k = 0; k < N; k++) {
      tint = k % 2 ? [1.5, 1.5, 1.45] : [0.9, 0.05, 0.04];
      box(-h + 0.25 + k * step, -h + 0.25 + (k + 1) * step, -0.48, -0.4, y0 + 0.92, y0 + 1.06);
    }
    tint = own;
  };
  // (w20) a headwall whose front is drawn elsewhere: the dark layer CORE m behind it, round the opening and no higher than that front (0.45 m under the ground on top); the sun fell into the tunnel over the end of its shell
  const core = (w) => {
    const a = w.pts[0], b = w.pts[w.pts.length - 1], L = Math.hypot(b.x - a.x, b.z - a.z), ux = (b.x - a.x) / L, uz = (b.z - a.z) / L, h = w.open[0] / 2 + 0.1, top = w.y0 + w.open[1] + 0.1, lid = a.yt - 0.45 - (w.railed ? 1 : 0);
    const P = (l, y) => [(a.x + b.x) / 2 + ux * l - a.nx * CORE, y, (a.z + b.z) / 2 + uz * l - a.nz * CORE], n = [a.nx, 0, a.nz], V = w.arch ? vaulted(h, w.arch + 0.1) : [[-h, 0], [h, 0]];
    tint = [1, 1, 1];
    for (const s of [-1, 1]) quadN(P(s * h, a.yb), P((s * L) / 2, a.yb), P((s * L) / 2, lid), P(s * h, lid), n, 0, TILE[CONCRETE]);
    for (let i = 0; i + 1 < V.length; i++) quadN(P(V[i][0], top - V[i][1]), P(V[i + 1][0], top - V[i + 1][1]), P(V[i + 1][0], lid), P(V[i][0], lid), n, 0, TILE[CONCRETE]);
  };
  const soil = ground;
  walls.flatMap((w, k) => {
    const S = [0]; for (let i = 1; i < w.pts.length; i++) S.push(S[i - 1] + Math.hypot(w.pts[i].x - w.pts[i - 1].x, w.pts[i].z - w.pts[i - 1].z));
    const m = (s) => [s + (on[k][0] ? ON : 0), S[S.length - 1] - s + (on[k][1] ? ON : 0)].map((v) => Math.min(65535, Math.round(v * 100)));       // cm to where its leaves stop, along the wall both ways
    return stepped(w).map((q) => [q, w.no ?? k, (d) => m(S[Math.max(0, w.pts.findIndex((p) => p.x === q.pts[0].x && p.z === q.pts[0].z))] + d)]);
  }).forEach(([w, wi, stop]) => {
    if (w.hero) return;
    if (w.face) { core(w); return; }                                           // (w20) its front: src/world/roads/arched.js
    if (w.kind === 'front') { drawFront(quadN, (c) => { tint = c; }, soil ?? (() => 500.7)); return; }   // (w19, report 72: the car park of the Riponne)
    const ground = w.over ? null : soil;        // (w19: what is left over an opening does not reach down to the ground)
    // tunnels as before; every other wall as light and as warm as photos show it (shadeOf). Walls that meet have the same number for it (w20, pipeline/walls/stone.py: from one wall to the next the stone went from green to beige)
    const c = w.tone ?? wi, h = hash(c + 0.13), h2 = hash(c * 3.1 + 0.07), under = w.kind === 'portal' || w.kind === 'barrel', shade = under ? null : shadeOf(w, c);
    const tone = shade ? shade.tone : w.mat === CONCRETE ? 0.5 + 0.12 * h : w.mat === RUBBLE ? 0.80 + 0.24 * h : 0.44 + 0.14 * h;
    tint = shade ? shade.tint : w.mat === CONCRETE ? [1, 1, 0.98] : w.mat === RUBBLE ? (h2 < 0.55 ? [1, 1, 0.985] : h2 < 0.8 ? [1.06, 1, 0.91] : [0.95, 1, 0.92]) : (h2 < 0.55 ? [0.92, 0.97, 0.9] : [1.04, 1.0, 0.9]);
    const tile = TILE[w.mat];
    const T = w.kind === 'portal' && !w.railed ? 0.8 : THICK;
    const tunnel = w.kind === 'portal' && w.open && w.y0 != null;
    // (material.js wallCode: 100 more: under plaster; thousands: -1 no ivy, 1 all green, 2 + n: n tenths of the face)
    seed = Math.round(hash(wi * 1.7 + 0.6) * 90) + (w.plaster ? 100 : 0) + (w.green == null ? IVY[w.id] ?? 0 : w.green >= 9 ? 1 : 2 + w.green) * 1000;
    if (w.kind === 'barrel') { barrel(w, tone); return; }
    let s0 = w.from ?? 0;
    const from = s0;
    for (let k = 0; k + 1 < w.pts.length; k++) {
      const a = w.pts[k], b = w.pts[k + 1];
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      const s1 = s0 + len;
      const ua = s0 / tile, ub = s1 / tile;
      const foot = (yb, y) => tone * (0.72 + 0.28 * Math.min(1, Math.max(0, (y - yb) / 1.2)));
      const n = [(a.nx + b.nx) / 2, 0, (a.nz + b.nz) / 2];
      const nl = Math.hypot(n[0], n[2]) || 1; n[0] /= nl; n[2] /= nl;
      const at = (p, off, y) => [p.x + p.nx * off, y, p.z + p.nz * off];
      // front face (seen from the low side: +n). Points ordered so the winding faces +n for side ±1.
      const fl = w.side > 0 ? [a, b] : [b, a], ul = w.side > 0 ? [ua, ub] : [ub, ua];
      const [p, q] = fl, [up, uq] = ul, [ep, eq] = (w.side > 0 ? [s0, s1] : [s1, s0]).map((v) => stop(v - from));
      const cp = p.yt - COPING, cq = q.yt - COPING;
      // w12 (ouchy-w12-04): the face runs up behind the coping lip to the top. Stopping at the lip's foot left
      // its 6 cm overhang open underneath: seen from below, a slit of sky through the hollow coping slab
      if (!tunnel) quad(at(p, 0, p.yb), at(q, 0, q.yb), at(q, 0, q.yt), at(p, 0, p.yt), n,
        [[up, p.yb / tile], [uq, q.yb / tile], [uq, q.yt / tile], [up, p.yt / tile]],
        [foot(p.yb, p.yb), foot(q.yb, q.yb), foot(q.yb, q.yt), foot(p.yb, p.yt)],
        w.kind === 'portal' ? DRY : [[-BURIED, p.yt - p.yb], [-BURIED, q.yt - q.yb], [q.yt - q.yb - BURIED, 0], [p.yt - p.yb - BURIED, 0]], ep, eq);
      if (!tunnel && Math.max(p.yb, q.yb) < CONFIG.lakeLevel) {
        const y = CONFIG.lakeLevel - BED, c = foot(0, 0) * 0.8;
        quad(at(p, 0, y), at(q, 0, y), at(q, 0, q.yb), at(p, 0, p.yb), n, [[up, y / tile], [uq, y / tile], [uq, q.yb / tile], [up, p.yb / tile]], [c, c, c, c]);
      }
      if (ground && !tunnel) for (const [t0, t1, y0, y1] of skirts(ground, p, q, w.spans)) {
        const mix = (t) => ({ x: p.x + (q.x - p.x) * t, z: p.z + (q.z - p.z) * t, nx: p.nx + (q.nx - p.nx) * t, nz: p.nz + (q.nz - p.nz) * t, yb: p.yb + (q.yb - p.yb) * t, H: p.yt - p.yb + (q.yt - q.yb - p.yt + p.yb) * t });
        const c = mix(t0), d = mix(t1), uc = up + (uq - up) * t0, ud = up + (uq - up) * t1, f = foot(0, 0);
        quad(at(c, 0, y0), at(d, 0, y1), at(d, 0, d.yb), at(c, 0, c.yb), n, [[uc, y0 / tile], [ud, y1 / tile], [ud, d.yb / tile], [uc, c.yb / tile]], [f, f, f, f],
          w.kind === 'portal' ? DRY : [[y0 - c.yb - BURIED, c.H + c.yb - y0], [y1 - d.yb - BURIED, d.H + d.yb - y1], [-BURIED, d.H], [-BURIED, c.H]],
          ...[t0, t1].map((t) => ep.map((v, i) => Math.round(v + (eq[i] - v) * t))));
        if (!w.hidden) quad(at(c, -CORE, y0), at(d, -CORE, y1), at(d, -CORE, d.yb), at(c, -CORE, c.yb), n, [NONE, NONE, NONE, NONE], [0, 0, 0, 0]);
      }
      if (!tunnel && !w.hidden) quad(at(p, -CORE, p.yb), at(q, -CORE, q.yb), at(q, -CORE, cq), at(p, -CORE, cp), n, [NONE, NONE, NONE, NONE], [0, 0, 0, 0]);
      // coping lip (front), top, back lip
      const o1 = w.hidden ? BEHIND : 0.06, o2 = -(T + 0.06);
      const ct = tone * 1.06;
      quad(at(p, o1, cp), at(q, o1, cq), at(q, o1, q.yt), at(p, o1, p.yt), n,
        [[up, cp / tile], [uq, cq / tile], [uq, q.yt / tile], [up, p.yt / tile]], [ct, ct, ct, ct], SLAB);
      quad(at(p, o1, p.yt), at(q, o1, q.yt), at(q, o2, q.yt), at(p, o2, p.yt), [0, 1, 0],
        [[up, 0], [uq, 0], [uq, (T + 0.12) / tile], [up, (T + 0.12) / tile]], [ct, ct, ct, ct], SLAB);
      const m = [-n[0], 0, -n[2]];
      quad(at(q, o2, cq), at(p, o2, cp), at(p, o2, p.yt), at(q, o2, q.yt), m,
        [[uq, cq / tile], [up, cp / tile], [up, p.yt / tile], [uq, q.yt / tile]], [ct, ct, ct, ct], SLAB);
      // back face, buried ~1 m into the high ground (or down to the way behind a parapet); up behind its lip to the top as well (w17)
      const [gp, gq] = ground ? backFoot(ground, p, q, T) : [Infinity, Infinity], lintel = tunnel ? w.y0 + w.open[1] + 0.1 : -Infinity; // (never across an opening)
      const bp = Math.max(lintel, Math.min(cp - BACK, gp)), bq = Math.max(lintel, Math.min(cq - BACK, gq));
      if (!tunnel || w.railed) quad(at(q, -T, bq), at(p, -T, bp), at(p, -T, p.yt), at(q, -T, q.yt), m,
        [[uq, bq / tile], [up, bp / tile], [up, p.yt / tile], [uq, q.yt / tile]], [tone, tone, tone, tone]);
      s0 = s1;
    }
    if (w.over) for (let k = 0; k + 1 < w.pts.length; k++) {   // ...and is seen from below
      const a = w.pts[k], b = w.pts[k + 1], q = (p, o) => [p.x - p.nx * o, p.yb, p.z - p.nz * o];
      quadN(q(a, 0), q(b, 0), q(b, T), q(a, T), [0, -1, 0], tone * 0.6, tile);
    }
    // end caps
    const ends = [[w.pts[0], w.pts[1]], [w.pts[w.pts.length - 1], w.pts[w.pts.length - 2]]];
    for (const [e, o] of ends) {
      const dx = e.x - o.x, dz = e.z - o.z, L = Math.hypot(dx, dz) || 1;
      const d = [dx / L, 0, dz / L]; // outward along the wall
      // corners: front (off 0.06) and back (-(T+0.06)); winding seen from +d
      const f = [e.x + e.nx * 0.06, e.z + e.nz * 0.06], bk = [e.x - e.nx * (T + 0.06), e.z - e.nz * (T + 0.06)];
      // right of +d is (-dz, dx); choose order so the quad faces +d
      const rx = -d[2], rz = d[0];
      const fr = (f[0] - e.x) * rx + (f[1] - e.z) * rz > 0;
      const [r, l] = fr ? [bk, f] : [f, bk]; // f on the +(rx, rz) side = the viewer's left
      const low = (o) => ground(e.x + d[0] * 0.1 - e.nx * o, e.z + d[2] * 0.1 - e.nz * o) - UNDER;
      const yb = ground ? Math.min(e.yb, low(0), low(T / 2), low(T)) : e.yb, yt = e.yt, c0 = tone * 0.9;
      quad([l[0], yb, l[1]], [r[0], yb, r[1]], [r[0], yt, r[1]], [l[0], yt, l[1]], d,
        [[0, yb / tile], [(T + 0.12) / tile, yb / tile], [(T + 0.12) / tile, yt / tile], [0, yt / tile]], [c0, c0, c0, c0]);
    }
    // tunnel mouth (gare-w10-02): the headwall face around the opening; one that stays closed shows a box D m deep
    // (floor, walls, ceiling with lights) fading to dark. The ground shader leaves the ground out of it.
    if (tunnel) {
      const [ow, oh] = w.open, a = w.pts[0], b = w.pts[w.pts.length - 1];
      const ux0 = b.x - a.x, uz0 = b.z - a.z, ul = Math.hypot(ux0, uz0) || 1, ux = ux0 / ul, uz = uz0 / ul;
      const cx = (a.x + b.x) / 2, cz = (a.z + b.z) / 2, nx = a.nx, nz = a.nz, D = w.depth || 3;
      const Pt = (l, o, y) => [cx + ux * l + nx * o, y, cz + uz * l + nz * o];
      const n = [nx, 0, nz], m = [-nx, 0, -nz], U = [ux, 0, uz], Um = [-ux, 0, -uz];
      const Lh = ul / 2, h = ow / 2, y0 = w.y0, yb = a.yb, cp = a.yt - COPING, yo = y0 + oh;
      const tf = tone, tl = tile;
      // headwall face: left, right, above (behind the coping's lip to the top) and below the opening
      quadN(Pt(-Lh, 0, yb), Pt(-h, 0, yb), Pt(-h, 0, a.yt), Pt(-Lh, 0, a.yt), n, tf, tl);
      quadN(Pt(h, 0, yb), Pt(Lh, 0, yb), Pt(Lh, 0, a.yt), Pt(h, 0, a.yt), n, tf, tl);
      if (a.yt > yo) quadN(Pt(-h, 0, yo), Pt(h, 0, yo), Pt(h, 0, a.yt), Pt(-h, 0, a.yt), n, tf, tl);
      quadN(Pt(-Lh, -CORE, yb), Pt(-h - 0.1, -CORE, yb), Pt(-h - 0.1, -CORE, cp), Pt(-Lh, -CORE, cp), n, 0, tl);
      quadN(Pt(h + 0.1, -CORE, yb), Pt(Lh, -CORE, yb), Pt(Lh, -CORE, cp), Pt(h + 0.1, -CORE, cp), n, 0, tl);
      if (cp > yo + 0.1) quadN(Pt(-h - 0.1, -CORE, yo + 0.1), Pt(h + 0.1, -CORE, yo + 0.1), Pt(h + 0.1, -CORE, cp), Pt(-h - 0.1, -CORE, cp), n, 0, tl);
      // its back, where the ground behind the headwall lies under the coping (w17: an empty frame in the street); clear of the opening
      const [ga, gb] = ground && !w.railed ? backFoot(ground, a, b, T) : [Infinity, Infinity];
      if (Math.min(ga, gb) + UNDER < cp - 0.02) {
        const g = (l) => Math.min(ga + ((gb - ga) * (l + Lh)) / ul, cp);
        quadN(Pt(-Lh, -T, g(-Lh)), Pt(-h, -T, g(-h)), Pt(-h, -T, a.yt), Pt(-Lh, -T, a.yt), m, tf, tl);
        quadN(Pt(h, -T, g(h)), Pt(Lh, -T, g(Lh)), Pt(Lh, -T, a.yt), Pt(h, -T, a.yt), m, tf, tl);
        const top = Math.max(yo + 0.1, Math.min(g(-h), g(h)));
        if (a.yt > top) quadN(Pt(-h, -T, top), Pt(h, -T, top), Pt(h, -T, a.yt), Pt(-h, -T, a.yt), m, tf, tl);
      }
      const yf = w.thru ? y0 : y0 + 0.03; // its threshold: up to the floor inside (there was a slit under that floor's edge)
      quadN(Pt(-h, 0, yb), Pt(h, 0, yb), Pt(h, 0, yf), Pt(-h, 0, yf), n, tf * 0.8, tl);
      if (w.thru) { // the barrel (its own entry) runs from here to the far mouth
        const K = Math.ceil(ow / 0.5), up = (l) => Math.max(y0, ground(cx + ux * l + nx * 0.1, cz + uz * l + nz * 0.1) + 0.015);
        if (ground) for (let k = 0; k < K; k++) { // seen from inside: sky stood in the step up to the pavement
          const l0 = -h + (ow * k) / K, l1 = l0 + ow / K, g0 = up(l0), g1 = up(l1);
          if (Math.max(g0, g1) > y0 + 0.02) quadN(Pt(l0, 0.04, y0 - 0.1), Pt(l1, 0.04, y0 - 0.1), Pt(l1, 0.04, g1), Pt(l0, 0.04, g0), m, tf * 0.35, tl);
        }
        return;
      }
      // interior, in depth slices: the light falls off into the hill
      const S = 8, lum = (o) => Math.max(0.015, 0.32 * Math.pow(1 - o / D, 1.6));
      for (let k = 0; k < S; k++) {
        const o0 = -(D * k) / S, o1 = -(D * (k + 1)) / S, c0 = lum(-o0), c1 = lum(-o1);
        quadN(Pt(-h, o0, yf), Pt(h, o0, yf), Pt(h, o1, yf), Pt(-h, o1, yf), [0, 1, 0], [c0 * 0.7, c0 * 0.7, c1 * 0.7, c1 * 0.7], tl);
        quadN(Pt(-h, o0, yo), Pt(h, o0, yo), Pt(h, o1, yo), Pt(-h, o1, yo), [0, -1, 0], [c0 * 0.8, c0 * 0.8, c1 * 0.8, c1 * 0.8], tl);
        quadN(Pt(-h, o0, y0), Pt(-h, o1, y0), Pt(-h, o1, yo), Pt(-h, o0, yo), U, [c0, c1, c1, c0], tl);
        quadN(Pt(h, o0, y0), Pt(h, o1, y0), Pt(h, o1, yo), Pt(h, o0, yo), Um, [c0, c1, c1, c0], tl);
        // a light strip on the ceiling every slice
        const om = (o0 + o1) / 2, L = Math.max(0.5, 1.6 * lum(-om) / 0.32 + 0.35);
        quadN(Pt(-0.5, om - 0.4, yo - 0.02), Pt(0.5, om - 0.4, yo - 0.02), Pt(0.5, om + 0.4, yo - 0.02), Pt(-0.5, om + 0.4, yo - 0.02), [0, -1, 0], L, tl);
      }
      quadN(Pt(-h, -D, y0), Pt(h, -D, y0), Pt(h, -D, yo), Pt(-h, -D, yo), n, 0.01, tl);
      if (ow > 3) barrier(Pt, h, y0, n, U);
    }
  });
  return { position: new Float32Array(o.P), normal: new Float32Array(o.N), uv: new Float32Array(o.U), color: new Float32Array(o.C), wall: new Float32Array(o.W), ends: new Uint16Array(o.E),
    index: o.v > 65535 ? new Uint32Array(o.I) : new Uint16Array(o.I) };
}


export default {
  name: 'walls',
  async load(ctx) {
    const { THREE, scene } = ctx;
    const root = new THREE.Group();
    root.name = 'layer:walls';
    scene.add(root);
    let walls = [];
    try {
      walls = asMeasured(parseWalls(await ctx.assets.loadJSON(WALLS_FILE)));
    } catch (err) {
      console.warn('[walls] no data', err);
    }
    walls = withFront(withOpenings(walls, await loadWallRooms(ctx.assets)));
    const shadows = ctx.quality?.shadows !== false, ends = leafEnds(walls), on = new Map(walls.map((w, k) => [w, ends[k]])); // (over all walls: the next one may be of another stone)
    const meshes = [];
    const make = async (list, color, rough, setName, wear, tint = [1, 1, 1]) => {
      if (!list.length) return null;
      const a = buildWallArrays(list, ctx.heightfield ? (x, z) => ctx.heightfield.getHeight(x, z) : null, list.map((w) => on.get(w)));
      if (!a.index.length) return null;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(a.position, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(a.normal, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(a.uv, 2));
      g.setAttribute('color', new THREE.BufferAttribute(a.color, 3));
      g.setAttribute('aWall', new THREE.BufferAttribute(a.wall, 3));
      g.setAttribute('aEnds', new THREE.BufferAttribute(a.ends, 2));
      g.setIndex(new THREE.BufferAttribute(a.index, 1));
      const m = weather(new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, vertexColors: true }), wear);
      const mesh = new THREE.Mesh(g, m);
      mesh.name = `walls:${setName}`;
      mesh.castShadow = shadows; mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      await run(cellSteps(mesh));   // the walls of the whole town: only those in the picture are drawn
      root.add(mesh);
      meshes.push(mesh);
      // CC0 maps after `ready`; plain 1 px ones until then: the shader program is the same before and after
      const load = pbrMaps(ctx, m, setName, {
        slots: ['map', 'normalMap', 'roughnessMap'], // no uv1 for AO; metalness stays 0
        start: false,
        apply: () => { m.color.setRGB(...tint); m.roughness = 1.25; }, // (a factor on the map: weathered, no shine)
      });
      if (typeof window !== 'undefined') setTimeout(load, 3000);
      return mesh;
    };
    const of = (kind) => walls.filter((w) => w.mat === kind);
    await make(of(BLOCKS), 0x7f7c70, 0.92, 'hero-stfrancois-ashlar', { tile: TILE[BLOCKS], kind: BLOCKS });
    await make(of(RUBBLE), 0x7b7a77, 0.92, 'walls-rubble', { tile: TILE[RUBBLE], kind: RUBBLE });
    await make(of(CONCRETE), 0x8a8984, 0.9, 'road-concrete', { tile: TILE[CONCRETE], kind: CONCRETE }, [1.48, 1.6, 2.1]);
    const tris = meshes.reduce((s, m) => s + m.geometry.index.count / 3, 0);
    return {
      root, count: walls.length, triangles: tris,
      update() {},
      dispose() {
        scene.remove(root);
        for (const m of meshes) { m.geometry.dispose(); m.material.dispose(); }
      },
    };
  },
};
