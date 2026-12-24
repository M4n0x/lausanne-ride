// Ground that other layers occupy and no trunk may stand on: open metro/tram track, the railway track field and
// platforms, stop shelters, stop poles and traffic lights. Used by build.mjs and test/trees.test.js.
import assets from '../../src/core/assets.js';
import { CollisionWorld, pointInRing } from '../../src/physics/collision.js';
import { Heightfield } from '../../src/core/heightfield.js';
import { decodePoly } from '../../src/world/rail/format.js';
import { parseProps } from '../../src/world/props/format.js';

const CELL = 16;

/** → (x, z) => 'metro' | 'stairwell' | 'tram' | 'rail' | 'platform' | 'shelter' | 'stop' | 'signal' | 'deck' | 'hero' | null */
export async function loadExclusions() {
  const grid = new Map(), rings = [];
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
        add(line.kind === 'tram' ? 'tram' : 'metro', t.pts[3 * i], t.pts[3 * i + 1], t.pts[3 * i + 3], t.pts[3 * i + 4], 3);
      }
    }
  }
  // open stairs down to the metro and the underpasses (w15): no trunk in the cut or against its parapet
  for (const s of (await assets.loadJSON('metro/metro.json')).stairwells) if (s.underpass) add('stairwell', s.a[0], s.a[1], s.b[0], s.b[1], s.w / 2 + 0.5);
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
  for (const [kind, list, r] of [['shelter', props.shelters, 2.4], ['stop', props.stops, 1.5], ['signal', props.signals, 1.2]])
    for (const p of list) add(kind, p.x, p.z, p.x, p.z, r);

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

  // the Terrasse Jean-Monnet slab itself (its deck colliders only cover the walkways)
  const { terrace } = await assets.loadJSON('hero-flon/flon.json');
  for (const t of terrace?.tris || []) solids.push([t[0], t[2], t[3], t[5], t[6], t[8]]);
  return (x, z) => {
    for (const s of grid.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) || []) {
      const dx = s.x1 - s.x0, dz = s.z1 - s.z0, l2 = dx * dx + dz * dz;
      const u = l2 ? Math.max(0, Math.min(1, ((x - s.x0) * dx + (z - s.z0) * dz) / l2)) : 0;
      if (Math.hypot(x - s.x0 - dx * u, z - s.z0 - dz * u) < s.r) return s.kind;
    }
    if (rings.some((ring) => pointInRing(x, z, ring))) return 'platform';
    return solids.some((ring) => pointInRing(x, z, ring)) ? 'hero' : null;
  };
}
