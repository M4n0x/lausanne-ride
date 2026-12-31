// Ground that other layers occupy and no trunk may stand on: open metro/tram track, the railway track field and
// platforms, stop shelters, stop poles and traffic lights. Used by build.mjs and test/trees.test.js.
import assets from '../../src/core/assets.js';
import { CollisionWorld, pointInRing } from '../../src/physics/collision.js';
import { Heightfield } from '../../src/core/heightfield.js';
import { decodePoly } from '../../src/world/rail/format.js';
import { parseProps } from '../../src/world/props/format.js';
import { parkSolids } from '../../src/world/props/parks.js';
import { footprint as olympicFountain } from '../../src/world/shore/olympic-plan.js';
import { POOLS } from '../../src/world/water/pools-plan.js';
import { shelterLine } from '../../src/world/props/shelter-plan.js';

const CELL = 16;

/** → (x, z) => 'metro' | 'viaduct' | 'stairwell' | 'tram' | 'rail' | 'platform' | 'shelter' | 'stop' | 'signal' | 'park' | 'bed' | 'deck' | 'pool' | 'hero' | null */
export async function loadExclusions({ stems = false } = {}) {     // stems: of trees, which reach up past a deck; a bush may grow under its edge
  const grid = new Map(), rings = [], blocks = [], beds = [];
  const add = (kind, x0, z0, x1, z1, r) => {
    for (let i = Math.floor((Math.min(x0, x1) - r) / CELL); i <= Math.floor((Math.max(x0, x1) + r) / CELL); i++)
      for (let j = Math.floor((Math.min(z0, z1) - r) / CELL); j <= Math.floor((Math.max(z0, z1) + r) / CELL); j++) {
        const k = `${i},${j}`;
        if (!grid.has(k)) grid.set(k, []);
        grid.get(k).push({ kind, x0, z0, x1, z1, r });
      }
  };

  // metro.json points are [x, z, y] metres; flag 1 = open air. 3 m either side.
  for (const line of (await assets.loadJSON('metro/metro.json')).lines) {
    for (const t of line.tracks) {
      for (let i = 0; i + 1 < t.flags.length; i++) {
        if (!((t.flags[i] | t.flags[i + 1]) & 1)) continue;
        // (w19) the deck of the m1's viaduct reaches 3 m out (metro/structures.js), and a stem is no line and leans
        const deck = stems && (t.flags[i] & t.flags[i + 1]) & 2;
        add(deck ? 'viaduct' : line.kind === 'tram' ? 'tram' : 'metro', t.pts[3 * i], t.pts[3 * i + 1], t.pts[3 * i + 3], t.pts[3 * i + 4], deck ? 3.7 : 3);
      }
    }
  }
  // open stairs down to the metro and the underpasses (w15): no trunk in the cut or against its parapet
  for (const s of (await assets.loadJSON('metro/metro.json')).stairwells) add('stairwell', s.a[0], s.a[1], s.b[0], s.b[1], s.w / 2 + 0.5);
  // rail: the fenced bed is 3.3 m either side of every axis, plus the platforms
  const rail = await assets.loadJSON('rail/rail.json.gz');
  for (const t of rail.tracks) {
    const P = decodePoly(t.p);
    for (let i = 0; i + 5 < P.length; i += 3) add('rail', P[i], P[i + 1], P[i + 3], P[i + 4], 3.3);
  }
  for (const p of rail.platforms) {
    const L = decodePoly(p.L), R = decodePoly(p.R), ring = [];
    for (let i = 0; i < L.length; i += 3) ring.push(L[i], L[i + 1]);
    for (let i = R.length - 3; i >= 0; i -= 3) ring.push(R[i], R[i + 1]);
    rings.push(ring);
  }
  const props = parseProps(await assets.loadJSON('props/props.json'));
  for (const s of props.shelters) add('shelter', ...shelterLine(s), s.w / 2 + 0.45);
  for (const [kind, list, r] of [['stop', props.stops, 1.5], ['signal', props.signals, 1.2]])
    for (const p of list) add(kind, p.x, p.z, p.x, p.z, r);
  // play equipment, tables and sculptures (w19): the trees come after them, a slide stood in a trunk
  for (const it of props.park) for (const { circle, ring, outline, bed } of parkSolids(it)) {
    if (circle) { add('park', circle[0], circle[1], circle[0], circle[1], circle[2] + 0.6); continue; }
    if (outline) {      // a planter: its planks all round, and what is inside but for the soil
      ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length]; add('park', a[0], a[1], b[0], b[1], 0.35); });
      blocks.push(ring.flat()); if (bed) beds.push(bed.flat());
      continue;
    }
    const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], l = Math.hypot(ring[1][0] - ring[0][0], ring[1][1] - ring[0][1]), w = Math.hypot(ring[2][0] - ring[1][0], ring[2][1] - ring[1][1]);
    const [a, b] = l > w ? [mid(ring[3], ring[0]), mid(ring[1], ring[2])] : [mid(ring[0], ring[1]), mid(ring[2], ring[3])];
    add('park', a[0], a[1], b[0], b[1], Math.min(l, w) / 2 + 0.6);
  }

  // hero models: nothing grows under their decks or inside their solids
  const hf = await Heightfield.load();
  const world = new CollisionWorld(hf);
  const solids = [];
  world.addPolygon = (ring) => solids.push(ring.flat());
  world.addDeck = (points, width) => {
    for (let i = 0; i + 1 < points.length; i++) add('deck', points[i][0], points[i][1], points[i + 1][0], points[i + 1][1], width / 2 + 0.5);
  };
  for (const layer of ['hero-flon', 'hero-gare', 'hero-lakeside', 'hero-ouchy', 'hero-palud', 'hero-stfrancois', 'heroes']) {
    const { registerColliders } = await import(`../../src/world/${layer}/colliders.js`);
    await registerColliders(world, { assets, heightfield: hf });
  }

  // station houses, and the hall of Ours: no trunk through their roofs (w19)
  for (const e of (await assets.loadJSON('metro/metro.json')).entrances) if (e.ring) solids.push(e.ring.flat());
  // the Terrasse Jean-Monnet (build.mjs plants its own trees on it, at its level)
  const { terrace } = await assets.loadJSON('hero-flon/flon.json');
  if (terrace) solids.push(terrace.outline.flat());
  // the fountain of the Olympic Museum: the crowns behind it hang over its basins, the trunks stand behind its wall
  solids.push(olympicFountain(0.4).flat());
  // the open-air pools (w24) and their edge stones
  for (const { ring } of POOLS) { solids.push(ring.flat()); ring.forEach(([x, z], i) => { const [x1, z1] = ring[(i + 1) % ring.length]; add('pool', x, z, x1, z1, 0.6); }); }
  // each ring with its extent: most points are far from all of them
  const boxed = (list) => list.map((ring) => { const b = [Infinity, Infinity, -Infinity, -Infinity]; for (let i = 0; i < ring.length; i += 2) { b[0] = Math.min(b[0], ring[i]); b[1] = Math.min(b[1], ring[i + 1]); b[2] = Math.max(b[2], ring[i]); b[3] = Math.max(b[3], ring[i + 1]); } return { ring, b }; });
  const inside = (list, x, z) => list.some(({ ring, b }) => x >= b[0] && z >= b[1] && x <= b[2] && z <= b[3] && pointInRing(x, z, ring)), platforms = boxed(rings), solid = boxed(solids), block = boxed(blocks), soil = boxed(beds);
  return (x, z) => {
    for (const s of grid.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) || []) {
      const dx = s.x1 - s.x0, dz = s.z1 - s.z0, l2 = dx * dx + dz * dz;
      const u = l2 ? Math.max(0, Math.min(1, ((x - s.x0) * dx + (z - s.z0) * dz) / l2)) : 0;
      if (Math.hypot(x - s.x0 - dx * u, z - s.z0 - dz * u) < s.r) return s.kind;
    }
    if (inside(block, x, z)) { if (!inside(soil, x, z)) return 'park'; if (stems) return 'bed'; }      // the soil of a planter: for the small tree planted there, no other is pushed into it
    if (inside(platforms, x, z)) return 'platform';
    return inside(solid, x, z) ? 'hero' : null;
  };
}
