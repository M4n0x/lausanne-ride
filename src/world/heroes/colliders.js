// Heroes colliders — owned by the "heroes" agent. Node-safe (no three / DOM).
// - Escaliers du Marché: one deck per stair piece along the smoothed stair profile (riders push the bike up a
//   smooth ramp that touches every tread nosing), thin circles for the roof posts.
// - Fontaine de la Justice: the octagonal basin (the props layer's generic fountain sits inside it).
import { stairStations, RISE } from './profile.js';
import { POST_SPACING, POST_OFFSET, ROOF_CLEAR } from './layout.js';
import { roofSections, postXZ } from './roof.js';
import { parapetPoints, PARAPET_H, PARAPET_HALF } from './parapets.js';

export const MF_OPEN = 6.6, MF_PIER = 1.05, MF_DEPTH = 1.6; // Montfalcon porch (builders.js MF)
export const PORCH_DEPTH = 1.25; // the Portail peint porch screen stands this far in front of the LOD2 porch face (m)

export const HEROES_FILE = 'heroes/heroes.json';
const SIDE_DECKS = [1493604426]; // footway beside the first upper flight (robot: deck-gap at 31.2, −919.9)

export async function registerColliders(world, { assets, heightfield }) {
  let data;
  try { data = await assets.loadJSON(HEROES_FILE); } catch { return { decks: 0, posts: 0 }; }
  const counts = { decks: 0, posts: 0, fountains: 0 };
  const layout = stairLayout(data.escaliers?.pieces ?? [], heightfield, data.escaliers?.clear ?? []);
  for (const { piece, st, posts } of layout) {
    const pts = [];
    const step = 4; // ~1 m
    for (let i = 0; i < st.n; i += step) pts.push({ x: st.x[i], z: st.z[i], y: st.deck[i] });
    if ((st.n - 1) % step) pts.push({ x: st.x[st.n - 1], z: st.z[st.n - 1], y: st.deck[st.n - 1] });
    world.addDeck(pts, piece.width - 0.2, { kind: 'stairs', id: `escaliers:${piece.id}`, railings: false });
    counts.decks++;
    for (const p of posts) {
      world.addCircle(p.x, p.z, 0.09, { yMin: p.y - 0.3, yMax: p.y + ROOF_CLEAR, kind: 'prop', id: 'escaliers-post' });
      counts.posts++;
    }
  }
  // side footways running right beside the flights: a deck on their own ground line so a rider leaving the
  // stairs landing onto them (or riding down them) never drops off the stair deck edge
  for (const w of data.escaliers?.clear ?? []) {
    if (!SIDE_DECKS.includes(w.id)) continue;
    const pts = [];
    for (let i = 0; i + 3 < w.pts.length; i += 2) {
      const ax = w.pts[i], az = w.pts[i + 1], bx = w.pts[i + 2], bz = w.pts[i + 3];
      const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.5));
      for (let k = i ? 1 : 0; k <= n; k++) {
        const x = ax + ((bx - ax) * k) / n, z = az + ((bz - az) * k) / n;
        let y = -Infinity;
        for (const [dx, dz] of [[0, 0], [0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4]]) y = Math.max(y, heightfield.getHeight(x + dx, z + dz));
        pts.push({ x, z, y: y + 0.02 });
      }
    }
    world.addDeck(pts, 1.4, { kind: 'stairs', id: `escaliers:side-${w.id}`, railings: false });
    counts.decks++;
  }
  // the Portail peint porch screen stands PORCH_DEPTH in front of the LOD2 porch face (builders.js porch())
  for (const f of data.cathedral?.features ?? []) {
    if (f.t !== 'portal') continue;
    const l = Math.hypot(f.n[0], f.n[1]) || 1, nx = f.n[0] / l, nz = f.n[1] / l, tx = nz, tz = -nx;
    const fw = Math.max(f.face, f.w + 2.6) / 2, c1 = PORCH_DEPTH + 0.35;
    const P = (a, c) => [f.o[0] + tx * a + nx * c, f.o[2] + tz * a + nz * c];
    world.addPolygon([P(-fw, -0.3), P(fw, -0.3), P(fw, c1), P(-fw, c1)], { yMin: f.o[1] - 2, yMax: f.o[1] + 12, kind: 'building', id: 'cathedral:porch' });
    counts.porch = 1;
  }
  // the Montfalcon porch piers (builders.js montfalcon(), dimensions in MF)
  for (const f of data.cathedral?.features ?? []) {
    if (f.t !== 'montfalcon') continue;
    const l = Math.hypot(f.n[0], f.n[1]) || 1, nx = f.n[0] / l, nz = f.n[1] / l, tx = nz, tz = -nx;
    const P = (a, c) => [f.o[0] + tx * a + nx * c, f.o[2] + tz * a + nz * c];
    for (const s of [-1, 1]) {
      const a0 = s * (MF_OPEN / 2), a1 = s * (MF_OPEN / 2 + MF_PIER);
      world.addPolygon([P(a0, -0.3), P(a1, -0.3), P(a1, MF_DEPTH + 0.1), P(a0, MF_DEPTH + 0.1)], { yMin: f.o[1] - 2, yMax: f.o[1] + 14, kind: 'building', id: 'cathedral:montfalcon' });
    }
    counts.montfalcon = 1;
  }
  // terrace parapets (cathedral terrace, Esplanade du Château): one wall per segment, terrace-top high
  for (const p of data.parapets ?? []) {
    const P = parapetPoints(p);
    // the drawn stone is 0.54 m thick with the coping (builders.js parapet(): T = 0.22 + 0.05): each segment is a
    // solid strip of that width (+3 cm), not a line on the centre, so the bike can't overlap the visible stone
    // (visual QA oldtown-w12-05) and insideSolid() sees the parapet (push-out after a teleport)
    const W = PARAPET_HALF + 0.03;
    for (let i = 0; i + 1 < P.length; i++) {
      const a = P[i], b = P[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z);
      if (l < 1e-3) continue;
      const nx = -(b.z - a.z) / l, nz = (b.x - a.x) / l;
      world.addPolygon([[a.x - nx * W, a.z - nz * W], [b.x - nx * W, b.z - nz * W], [b.x + nx * W, b.z + nz * W], [a.x + nx * W, a.z + nz * W]],
        { yMin: Math.min(a.low, b.low) - 1, yMax: Math.max(a.y, b.y) + PARAPET_H, kind: 'wall', id: 'heroes:parapet' });
    }
    counts.parapets = (counts.parapets ?? 0) + 1;
  }
  for (const f of data.fountains ?? []) {
    const y = heightfield.getHeight(f.x, f.z);
    world.addCircle(f.x, f.z, (f.r + 0.05) * Math.cos(Math.PI / 8), { yMin: y - 1, yMax: y + 1, kind: 'prop', id: `fountain:${f.id}` });
    counts.fountains++;
  }
  return counts;
}

/**
 * Stations + roof posts of every stair piece. Posts that would stand in another piece's walking corridor
 * (where the Rue Viret branch meets the main flights) or within CLEAR m of a side way joining the stairs
 * (heroes.json escaliers.clear: OSM footways, the Rue Viret crossing) are dropped.
 */
const CLEAR = 1.1, JUNCTION = 2.3;
export function stairLayout(pieces, heightfield, clear = []) {
  const all = pieces.map((piece) => ({ piece, st: stairStations(piece, heightfield) }));
  // junctions: side-way ends on a stair line — riders turn there, keep 2.3 m around them free of posts
  const junctions = [];
  for (const w of clear) for (const k of [0, w.pts.length - 2]) {
    const x = w.pts[k], z = w.pts[k + 1];
    if (pieces.some((pc) => nearPolyline(pc.pts, x, z, 0.6))) junctions.push([x, z]);
  }
  const ok = (a, x, z) => !all.some((b) => b !== a && nearLine(b.st, x, z, b.piece.width / 2 + 0.6))
    && !clear.some((w) => nearPolyline(w.pts, x, z, CLEAR))
    && !nearPolyline(a.piece.pts, x, z, 1.0) // outside of sharp bends: the raw OSM line runs there
    && !junctions.some(([jx, jz]) => (jx - x) ** 2 + (jz - z) ** 2 < JUNCTION * JUNCTION);
  for (const a of all) {
    const { st } = a;
    a.sections = roofSections(st);
    a.posts = [];
    for (const p of roofPosts(st)) {
      // a post in the way slides along the stairs (≤ 2 m) to the nearest free spot, else it is dropped
      for (const d of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6, 7, -7, 8, -8]) {
        const i = p.i + d;
        if (i < 0 || i >= st.n || !st.roof[i]) continue;
        const [x, z] = postXZ(a.sections, st, i, p.side); // on the straight roof section's eave line
        if (!ok(a, x, z)) continue;
        if (a.posts.some((q) => q.side === p.side && Math.abs(st.s[q.i] - st.s[i]) < 1.2)) break;
        a.posts.push({ i, side: p.side, x, z, y: st.deck[i] - RISE });
        break;
      }
    }
  }
  return all;
}

function nearPolyline(P, x, z, r) {
  for (let i = 0; i + 3 < P.length; i += 2) {
    const ax = P[i], az = P[i + 1], dx = P[i + 2] - ax, dz = P[i + 3] - az, l2 = dx * dx + dz * dz;
    const t = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0;
    if ((x - ax - dx * t) ** 2 + (z - az - dz * t) ** 2 < r * r) return true;
  }
  return false;
}

function nearLine(st, x, z, r) {
  for (let i = 0; i < st.n; i += 2) if ((st.x[i] - x) ** 2 + (st.z[i] - z) ** 2 < r * r) return true;
  return false;
}

/** Roof post positions (both sides, every POST_SPACING m along the covered stations). */
export function roofPosts(st, half = POST_OFFSET) {
  const out = [];
  let next = -1;
  for (let i = 0; i < st.n; i++) {
    if (!st.roof[i]) { next = -1; continue; }
    if (next < 0) next = st.s[i] + 0.3;
    // the last covered station of a run also gets posts
    const endOfRun = i === st.n - 1 || !st.roof[i + 1];
    if (st.s[i] >= next || endOfRun) {
      for (const side of [1, -1]) {
        const x = st.x[i] + st.nx[i] * half * side, z = st.z[i] + st.nz[i] * half * side;
        out.push({ i, side, x, z, y: st.deck[i] - RISE });
      }
      next = st.s[i] + POST_SPACING;
    }
  }
  return out;
}
