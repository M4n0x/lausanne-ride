// hero-palud colliders (Node-safe: no three.js, no DOM). Owner: hero-palud agent.
// The generic footprint colliders of both buildings stay (ARCHITECTURE §5.6). Added where the models differ:
//   - Palais de Rumine: the portico columns, the two sphinx columns and the terrace parapets in front of the
//     wings (the portico walkways and the footways to the perron stay open: see PLAN in rumine.js).
//   - the perron: the modelled flight sits up to 1.5 m above the DTM bank, so it gets a deck (rideable, as a
//     ramp). The cheek walls get no collider: the OSM steps ways (342267474/5) cross them.
//   - Hôtel de Ville: nothing (an overlay within 0.3 m of the LOD2 façade; the arcades are shallow).
//   - Château Saint-Maire: nothing (the model stands on its footprint; turrets and eaves are > 10 m up).
//   - Église Saint-Laurent: the stair across the west front (up to 0.9 m above the square) → a deck (ramp).
import { makeFrame } from './geom.js';
import { stLaurentSteps } from './landmarks.js';
import { PLAN, SPHINX_U, SPHINX_C, porticoColumns, stairLine, STAIR } from './rumine.js';

export const PALUD_FILE = 'hero-palud/palud.json';

export async function registerColliders(world, { assets }) {
  let data;
  try { data = await assets.loadJSON(PALUD_FILE); } catch { return { columns: 0 }; }
  const R = data.rumine, T = R.terrace;
  const F = makeFrame(R.frame.o, R.frame.t, R.frame.n);
  const xz = (u, c) => { const p = F(u, 0, c); return [p[0], p[2]]; };
  const counts = { columns: 0, sphinx: 0, parapets: 0, stairs: 0 };
  for (const run of [PLAN.porticoN, PLAN.porticoS]) {
    for (const u of porticoColumns(run)) {
      const [x, z] = xz(u, PLAN.portico.col);
      world.addCircle(x, z, 0.4, { yMin: T - 0.5, yMax: T + 4.8, kind: 'prop', id: 'rumine:portico' });
      counts.columns++;
    }
  }
  for (const u of SPHINX_U) {
    const [x, z] = xz(u, SPHINX_C);
    world.addCircle(x, z, 1.0, { yMin: T - 0.6, yMax: T + 18.3, kind: 'prop', id: 'rumine:sphinx' });
    counts.sphinx++;
  }
  // the central pavilion, the centre block and the rear wing behind it: closed (visual QA oldtown-w11-11). The
  // indoor OSM footways/steps through the hall (744363588 …) led riders through the closed portal into the hollow
  // model over the raw DTM slope (506 → 514 m); the portal at the top of the perron is the end of the ride.
  world.addPolygon([xz(39.2, -36.0), xz(68.3, -36.0), xz(68.3, PLAN.pav.c1 - 0.3), xz(39.2, PLAN.pav.c1 - 0.3)], { yMin: T - 4, yMax: T + 30, kind: 'building', id: 'rumine:hall' });
  counts.hall = 1;
  const pc = PLAN.parapetC;
  for (const [u0, u1] of [PLAN.parapetN, PLAN.parapetS]) {
    world.addPolygon([xz(u0, pc - 0.45), xz(u1, pc - 0.45), xz(u1, pc), xz(u0, pc)], { yMin: T - 0.3, yMax: T + 0.75, kind: 'wall', id: 'rumine:parapet' });
    counts.parapets++;
  }
  if (world.hf) {
    const line = stairLine(T, (u, c) => { const [x, z] = xz(u, c); return world.hf.getHeight(x, z); });
    const [u0, u1] = PLAN.steps, um = (u0 + u1) / 2;
    const [ca, ya] = line[0], [cb, yb] = line[line.length - 1];
    const pa = xz(um, ca), pb = xz(um, cb);
    world.addDeck([{ x: pa[0], z: pa[1], y: ya }, { x: pb[0], z: pb[1], y: yb }], u1 - u0 + 3.4, { kind: 'deck', id: 'rumine:perron' }); // + the cheek walls: the OSM steps ways run along the edges
    counts.stairs = line.length - 1;
    // The flight stands up to 1.9 m above the DTM bank, beyond one step-up (groundAt: deck ≤ yRef + 0.6). Anyone
    // placed on the bank under it (walkers spawned on the steps ways with their baked terrain height) would stay
    // inside it, so 6 strips across the flight get two intermediate ramps each, at 1/3 and 2/3 of the way from the
    // bank to the treads: from the bank the surface is reached in ≤ 3 small step-ups.
    const strips = 6, n = 6, gU = (u, c) => world.hf.getHeight(...xz(u, c));
    const treadAt = (c) => { const k = Math.max(0, Math.floor((c - ca) / STAIR.run)); return Math.max(yb, ya - k * STAIR.rise); };
    for (let s = 0; s < strips; s++) {
      const sa = u0 - 1.7 + ((u1 - u0 + 3.4) * s) / strips, sb = u0 - 1.7 + ((u1 - u0 + 3.4) * (s + 1)) / strips, sm = (sa + sb) / 2;
      for (const f of [1 / 3, 2 / 3]) {
        const pts = [];
        for (let k = 0; k <= n; k++) {
          const c = ca + ((cb - ca) * k) / n;
          let ter = Infinity; for (let u = sa; u <= sb + 1e-6; u += (sb - sa) / 4) ter = Math.min(ter, gU(u, c));
          const yt = treadAt(Math.min(c + STAIR.run / 2, cb));
          const [x, z] = xz(sm, c);
          pts.push({ x, z, y: Math.min(yt, ter + f * Math.max(0, yt - ter)) });
        }
        world.addDeck(pts, sb - sa, { kind: 'deck', id: 'rumine:perron' });
        counts.stairs++;
      }
    }
  }
  const S = data.stlaurent;
  if (S) {
    const G = makeFrame(S.frame.o, S.frame.t, S.frame.n);
    const st = stLaurentSteps(S), um = S.frame.len / 2;
    const P = (c, y) => { const p = G(um, 0, c); return { x: p[0], z: p[2], y }; };
    world.addDeck([P(st.c1, S.steps[0]), P(st.c0, st.T), P(0.2, st.T)], S.frame.len + 1.2, { kind: 'deck', id: 'stlaurent:steps' });
    counts.stlaurentSteps = st.n;
  }
  return counts;
}
