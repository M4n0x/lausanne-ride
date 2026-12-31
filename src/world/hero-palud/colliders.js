// hero-palud colliders (Node-safe: no three.js, no DOM). Owner: hero-palud agent.
// The generic footprint colliders of both buildings stay (ARCHITECTURE §5.6). Added where the models differ:
//   - Palais de Rumine: the columns and the sill of the colonnades along the wings' terraces, the piers at their ends, the two columns
//     with the beasts; terrace, landings, flight and side stairs of the forecourt as decks, their parapets (perron.js).
//   - Hôtel de Ville: nothing (an overlay within 0.3 m of the LOD2 façade; the arcades are shallow).
//   - Château Saint-Maire: the monument in front of it (the model stands on its footprint; turrets and eaves are > 10 m up).
//   - Notre-Dame du Valentin: columns, front wall, shop and railings of its forecourt, the portico's steps as a deck (notredame.js).
//   - Synagogue: round terrace, strip and stairs before its front as decks, the balustrade (synagogue.js).
//   - Palais de justice de Montbenon: landing and stairs as decks, lions, column bases, lamps (justice.js).
//   - Tribunal fédéral: stairs and floor of the portico as a deck, its columns, the pedestals beside the stairs (tribunal.js).
//   - Piscine de Mon-Repos: hall, low wing and porch, the terrace of the restaurant and its steps as decks, railings (piscine.js).
//   - Piscine de Montchoisi: the decks round the basins (the ground under them is lower), fences, chains round the water, tubs, deck chairs (montchoisi.js).
//   - Casino de Montbenon: terrace and its west flight as decks, rotunda, railings, canopy posts, the portal to the esplanade (casino.js).
//   - Capitole: pavement under the canopy, entrance hall and recess as decks, two columns (capitole.js).
//   - Parlement: columns, walls and steps of the front to the Esplanade du Château, which stands behind the surveyed outline (parlement.js).
//   - CHUV: posts and round door of the main entrance, low glass roof in the yard (chuv.js); Rue du Bugnon 44: steps and columns of its entrance under the hanging storey (bugnon44.js); children's hospital: terrace and porch, the walls behind them, lift towers (enfants.js); piers of the porch of the Hôpital Nestlé (nestle.js).
//   - Avenue d'Ouchy 6: the pavement under the deck as strips of floor under the terrain, the front, columns and parapet of the deck (rasude.js); 3: terrace on the low house, its walls, the restaurant's front (ouchy3.js).
//   - Temple de la Croix-d'Ouchy: piers of the porch, the two side porches, the round end of its hall (croix.js).
//   - Place de la Riponne 4: floor and steps of the walk behind the arches as decks, piers, low walls and shop fronts (arcade.js).
//   - Église Saint-Laurent: the stair across the west front (up to 0.9 m above the square) → a deck (ramp).
//   - Escaliers des Grandes-Roches: the landings as decks, parapets, railings, masonry and the wall of the terrace (roches-plan.js); the flights are those of src/world/stairs.
//   - North side of the museums' square: walls, railings, red porch, letter boxes, lift tower (arcades-plan.js); its stairs are an opening in the ground (`arcadesPool()`, src/world/shore/layout.js).
//   - Houses with `colliders` in known.js bring their own, each in its module: Hôtel Alpha-Palmiers, back of the Opéra, music school, Grand-Pont 1 and others.
import { rochesColliders } from './roches-plan.js';
import { arcadesColliders, vaultsColliders, railsideColliders } from './arcades-plan.js';
import { makeFrame } from './geom.js';
import { stLaurentSteps, SL_PLAN } from './landmarks.js';
import { ndColliders } from './notredame.js';
import { syColliders } from './synagogue.js';
import { pjColliders } from './justice.js';
import { tfColliders } from './tribunal.js';
import { pmColliders } from './piscine.js';
import { moColliders } from './montchoisi.js';
import { cmColliders } from './casino.js';
import { cpColliders } from './capitole.js';
import { evColliders } from './eveche.js';
import { pvColliders } from './parlement.js';
import { chuvColliders } from './chuv.js';
import { buColliders } from './bugnon44.js';
import { heColliders } from './enfants.js';
import { rsColliders } from './rasude.js';
import { tbColliders } from './treyblanc.js';
import { dmColliders } from './montriond.js';
import { o3Colliders } from './ouchy3.js';
import { nsColliders } from './nestle.js';
import { chColliders } from './churches.js';
import { coColliders } from './croix.js';
import { KNOWN } from './known.js';
import { parkColliders } from './car-parks.js';
import { PLAN, SPHINX_U, SPHINX_C, BALLS } from './rumine.js';
import { perronColliders, COLONNADE, colonnadeFrame, columnsOf } from './perron.js';

export const PALUD_FILE = 'hero-palud/palud.json';

export async function registerColliders(world, { assets }) {
  let data;
  try { data = await assets.loadJSON(PALUD_FILE); } catch { return { columns: 0 }; }
  const R = data.rumine, T = R.terrace;
  const F = makeFrame(R.frame.o, R.frame.t, R.frame.n);
  const xz = (u, c) => { const p = F(u, 0, c); return [p[0], p[2]]; };
  const counts = { columns: 0, sphinx: 0, parapets: 0, stairs: 0 };
  for (const run of COLONNADE.runs) {
    const { F: f, L } = colonnadeFrame(F, run), q = (u, c) => { const p = f(u, 0, c); return [p[0], p[2]]; }, w = COLONNADE.half;
    for (const u of columnsOf(L)) { world.addCircle(...q(u, 0), 0.36, { yMin: T - 0.5, yMax: T + 4.8, kind: 'prop', id: 'rumine:colonnade' }); counts.columns++; }
    world.addPolygon([q(0, -w), q(L, -w), q(L, w), q(0, w)], { yMin: T - 5, yMax: T + COLONNADE.sill, kind: 'wall', id: 'rumine:sill' });
    counts.parapets++;
  }
  for (const [u, c] of COLONNADE.piers) world.addCircle(...xz(u, c), COLONNADE.pier + 0.1, { yMin: T - 6, yMax: T + 6.5, kind: 'prop', id: 'rumine:pier' });
  for (const u of SPHINX_U) {
    const [x, z] = xz(u, SPHINX_C);
    world.addCircle(x, z, 1.4, { yMin: T - 5.5, yMax: T + 18.3, kind: 'prop', id: 'rumine:sphinx' });
    counts.sphinx++;
  }
  // the central pavilion, the centre block and the rear wing behind it: closed (visual QA oldtown-w11-11). The
  // indoor OSM footways/steps through the hall (744363588 …) led riders through the closed portal into the hollow
  // model over the raw DTM slope (506 → 514 m); the portal at the top of the perron is the end of the ride.
  for (const [x, z] of BALLS.at) world.addCircle(x, z, 0.38, { yMin: BALLS.post[0], yMax: BALLS.top, kind: 'prop', id: 'rumine:ball' });
  world.addPolygon([xz(PLAN.pav.u0, -36.0), xz(PLAN.pav.u1, -36.0), xz(PLAN.pav.u1, PLAN.pav.c1), xz(PLAN.pav.u0, PLAN.pav.c1)], { yMin: T - 4, yMax: T + 30, kind: 'building', id: 'rumine:hall' });
  counts.hall = 1;
  const { decks, solids } = perronColliders(world.hf ? (u, c) => world.hf.getHeight(...xz(u, c)) : undefined);
  for (const d of decks) world.addDeck(d.pts.map(([u, c, y]) => { const [x, z] = xz(u, c); return { x, z, y }; }), d.width, { kind: 'deck', id: 'rumine:perron' });
  for (const [a, b, c, d, y0, y1] of solids) world.addPolygon([xz(a, c), xz(b, c), xz(b, d), xz(a, d)], { yMin: y0, yMax: y1, kind: 'wall', id: 'rumine:parapet' });
  counts.stairs = decks.length; counts.parapets += solids.length;
  if (data.stmaire) {      // the monument in front of the castle
    const M = data.stmaire.frame, p = makeFrame(M.o, M.t, M.n)(0.36 * M.len, 0, 0.75), y = data.stmaire.ground[0];
    world.addCircle(p[0], p[2], 0.9, { yMin: y - 1, yMax: y + 11, kind: 'prop', id: 'stmaire:monument' });
  }
  const S = data.stlaurent;
  if (S) {
    const G = makeFrame(S.frame.o, S.frame.t, S.frame.n);
    const st = stLaurentSteps(), um = (st.u0 + st.u1) / 2, W = SL_PLAN.screen, C = S.front;
    const P = (c, y) => { const p = G(um, 0, c); return { x: p[0], z: p[2], y }; }, rect = (a, b, c, d) => [[a, c], [b, c], [b, d], [a, d]].map(([u, v]) => { const p = G(u, 0, v); return [p[0], p[2]]; });
    world.addDeck([P(st.c1, st.foot), P(st.c0, st.T), P(W.c - 0.1, st.T)], st.u1 - st.u0, { kind: 'deck', id: 'stlaurent:steps' });
    // the front stands 1.7 m before the footprint, its centre 2.4 m
    for (const ring of [rect(W.u0, W.u1, W.back, W.c), rect(C[0], C[1], W.back, SL_PLAN.fc)]) world.addPolygon(ring, { yMin: S.ground[0] - 1, yMax: SL_PLAN.eave, kind: 'building', id: 'stlaurent:front' });
    counts.stlaurentSteps = st.n;
  }
  for (const [id, C] of [['notredame', data.notredame && ndColliders()], ['rasude', data.rasude && rsColliders()], ['ouchy3', data.ouchy3 && o3Colliders()], ['treyblanc', data.treyblanc && tbColliders()], ['montchoisi', data.montchoisi && moColliders()], ['montriond', data.montriond && dmColliders()], ['synagogue', data.synagogue && syColliders()], ['justice', data.justice && pjColliders()], ['tribunal', data.tribunal && tfColliders()], ['piscine', data.piscine && pmColliders()], ['valentin', data.valentin && chColliders()], ['croixouchy', data.croixouchy && coColliders()], ['casino', data.casino && cmColliders()], ['capitole', data.capitole && cpColliders()], ['eveche', data.eveche && evColliders()], ['parlement', data.parlement && pvColliders()], ['chuv', data.chuv && chuvColliders()], ['bugnon44', data.bugnon44 && buColliders()], ['enfants', data.enfants && heColliders()], ['nestle', data.nestle && nsColliders()], ...Object.entries(KNOWN).map(([k, h]) => [k, data[k] && h.colliders?.()]), ['roches', rochesColliders()], ['arcades', arcadesColliders()], ['vaults', vaultsColliders()], ['railside', railsideColliders()]]) {
    if (!C) continue;
    for (const s of C.strips ?? []) world.addTunnel(s.pts, s.width, { id: `${id}:floor`, walls: false });
    for (const d of C.decks) world.addDeck(d.pts, d.width, { kind: 'deck', id: `${id}:deck` });
    for (const c of C.circles ?? []) world.addCircle(c.p[0], c.p[1], c.r, { yMin: c.y0, yMax: c.y1, kind: 'prop', id });
    for (const s of C.solids ?? []) world.addPolygon(s.ring, { yMin: s.y0, yMax: s.y1, kind: s.kind ?? 'building', id });
    for (const r of C.rails ?? []) world.addWall(...r.a, ...r.b, { yMin: r.y0, yMax: r.y1, kind: 'railing', id });
    counts[id] = C.decks.length + (C.circles?.length ?? 0) + (C.solids?.length ?? 0) + (C.rails?.length ?? 0);
  }
  Object.assign(counts, parkColliders(world)); // mouths of car parks (car-parks.js)
  return counts;
}
