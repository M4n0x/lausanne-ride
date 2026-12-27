// What the bike stands on along the shore: piers, landing stages, the bathing deck, the flush coping of the promenades and the
// steps of the long basin (a slope, as on every stair). The quay's parapet, rims of raised fountains, the pedal boats and the light masts block. Node-safe.
import { OF, olympicColliders } from './olympic-plan.js';
import { SHORE_FILE, deckFrame, copingPoints, parapets, cheeks, basinCurve, rimGround, pairs, deckSteps, pedaloRing } from './layout.js';

export async function registerColliders(world, { assets, heightfield }) {
  let data;
  try { data = await assets.loadJSON(SHORE_FILE); } catch { return { decks: 0 }; }
  const lake = data.lake, ground = (x, z) => heightfield?.getHeight?.(x, z) ?? lake + 1;
  const first = world.decks.length;
  for (const d of data.decks) {
    const F = deckFrame(d, lake), id = `shore:${d.id}`;
    const p = (u) => { const [x, z] = F.P(u, 0); return { x, z, y: F.y(u) }; };
    world.addDeck([p(0), p(F.L)], d.w, { kind: 'pier', id });
    for (const s of deckSteps(d, lake, ground) ?? []) {
      const m = [(s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2];
      world.addDeck([{ x: m[0] + s.t[0] * s.from, z: m[1] + s.t[1] * s.from, y: s.y }, { x: m[0] + s.t[0] * s.to, z: m[1] + s.t[1] * s.to, y: s.y }],
        Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]), { kind: 'pier', id });
    }
    if (d.id === 'bain') for (const v of [-F.half, F.half]) { // railings at both ends of the bathing deck
      const a = F.P(0.4, v), b = F.P(F.L, v);
      world.addWall(a[0], a[1], b[0], b[1], { yMin: F.y(F.L) - 0.3, yMax: F.y(0) + 1.0, kind: 'railing', id });
    }
  }
  for (const s of data.shores) {
    const P = copingPoints(s, lake, ground);
    for (let i = 0; i + 1 < P.length; i++) {
      const q = (p) => ({ x: p.x - p.nx * s.cope / 2, z: p.z - p.nz * s.cope / 2, y: p.top });
      world.addDeck([q(P[i]), q(P[i + 1])], s.cope, { kind: 'quay', id: 'shore:coping' });
    }
  }
  for (const { w, high, pts: P } of parapets(data)) {        // the quay's parapet: both faces and the ends at its openings
    const wall = (a, d, b, e) => world.addWall(a.x + a.nx * d, a.z + a.nz * d, b.x + b.nx * e, b.z + b.nz * e, { yMin: Math.min(a.top, b.top) - high - 0.6, yMax: Math.max(a.top, b.top), kind: 'wall', id: 'shore:parapet' });
    for (let i = 0; i + 1 < P.length; i++) for (const d of [0, -w]) wall(P[i], d, P[i + 1], d);
    for (const p of [P[0], P.at(-1)]) wall(p, 0, p, -w);
  }
  for (const { a, b, w } of cheeks(data)) {                  // beside the steps there
    const L = Math.hypot(b.x - a.x, b.z - a.z), nx = -(b.z - a.z) / L * w / 2, nz = (b.x - a.x) / L * w / 2;
    for (const s of [1, -1]) world.addWall(a.x + nx * s, a.z + nz * s, b.x + nx * s, b.z + nz * s, { yMin: b.top - 1.6, yMax: a.top, kind: 'wall', id: 'shore:parapet' });
  }
  const B = data.basin, C = basinCurve(B, lake), W = B.tread * B.treads;
  for (let i = 0; i + 1 < C.length; i++) {
    const a = C[i], b = C[i + 1], x = (a.x + b.x) / 2, z = (a.z + b.z) / 2, nx = (a.nx + b.nx) / 2, nz = (a.nz + b.nz) / 2;
    world.addDeck([{ x, z, y: lake + B.water }, { x: x + nx * W, z: z + nz * W, y: (a.top + b.top) / 2 }], Math.hypot(b.x - a.x, b.z - a.z) + 0.7, { kind: 'steps', id: 'shore:basin' });
  }
  for (const f of data.fountains) {
    if (f.osm === OF.osm) { olympicColliders(world); continue; }
    if (f.rim < 0.25) continue;
    const g = rimGround(f, ground);
    world.addPolygon(pairs(f.ring).flat(), { yMin: g.lo - 0.5, yMax: g.hi + f.rim, kind: 'prop', id: 'fountain' });
  }
  for (const p of data.pedalos) {
    const ring = pedaloRing(p), y = ring.map(([x, z]) => ground(x, z));
    world.addPolygon(ring, { yMin: Math.min(...y) - 0.3, yMax: Math.max(...y) + 1, kind: 'prop', id: 'shore:pedalo' });
  }
  for (const [x, z] of data.masts.at) world.addCircle(x, z, 0.5, { yMin: ground(x, z) - 0.5, yMax: ground(x, z) + data.masts.top, kind: 'pole', id: 'shore:mast' });
  return { decks: world.decks.length - first };
}
