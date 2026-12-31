// Roads colliders — bridge decks (with railings), piers and abutment walls. Owner: roads agent.
// Node-safe: no three.js, no DOM (the headless robot and the unit tests load this).
//
// bridges.json (pipeline/roads/build_roads.py):
//   decks[]       { id, name, railings, pts: [[x,z,y,width?], ...], width? }
//                 'outline/…' / 'chain/…' = whole structure (outer parapets → railings along the
//                                            structure's edges, open at its `gaps`),
//                 'way/<osm id>'          = the riding surface of each OSM bridge way (no railings,
//                                            so you can move between carriageway and pavement).
//                                            `exact`: surveyed, no width floor.
//   solids[]      { id, ring, y0, y1 }: the tower a stair winds round.
//   structures[]  `ends`: a closed end ('door' / 'gate'), a wall across the deck;
//                 piers { x,z,tx,tz,u0,u1,t,y0,y1 }: solid from the ground (y0) to the deck
//                 underside (y1) → riders under the bridge hit them, riders on top don't.
import { stationChain, abutmentRanges, railRuns, railPoints, inGap, closedEnds, deckWalks, deckBeams, onDeckStreet, offStreet, polyline } from './build.js';
import { bridgeLayout } from './bridges.js';
import { roomFloors } from './grandpont.js';
import { archedColliders } from './arched.js';
import { vaultColliders } from './vault.js';
import { OWN } from '../europe/bridge-plan.js';
import { domeOf } from '../../physics/domes.js';

const WAY_DECK_MIN = 3.5;   // m, collider width floor of the railing-less way decks (see registerColliders)

/** Deck pieces are rectangles, so the outer side of every bend in a deck had a wedge-shaped hole (up to
 *  ~1 m wide on a 13 m deck turning 10°): riders fell through it onto the ground under the bridge and then
 *  rode into the piers. A short piece across the bend, as wide as the deck, fills the wedge (the round join
 *  lies inside the mitred outline) and slopes with the deck. (w20: it was a level disc, half the deck wide;
 *  on a rise its upper side lay under the deck, its lower side stood up to 0.2 m out of it.) At a hairpin,
 *  where no direction lies between the two, it is still that disc: a piece without a length
 *  (collision.js groundAt: t = 0). Only bends over ~1.5° get one. `closed`: points inside one strip, whose bends
 *  the physics closes by itself, exactly and level (collision.js mitre()); only a hairpin needs the disc there. */
function addJoints(world, P, id, closed = null) {
  let n = 0;
  for (let i = 1; i < P.length - 1; i++) {
    const a = P[i - 1], b = P[i], c = P[i + 1];
    const ux = b.x - a.x, uz = b.z - a.z, vx = c.x - b.x, vz = c.z - b.z;
    const lu = Math.hypot(ux, uz), lv = Math.hypot(vx, vz);
    if (lu < 1e-3 || lv < 1e-3) continue;
    if ((ux * vx + uz * vz) / (lu * lv) > 0.9997) continue;
    // on a stair the level disc stands out of the flight below it like a step: where the wedge is narrower than the bike
    // keeps off the railing anyway, none is needed
    const wedge = b.w * Math.tan(Math.acos(Math.max(-1, (ux * vx + uz * vz) / (lu * lv))) / 2);
    if (wedge < 0.3 && Math.max(Math.abs(b.y - a.y) / lu, Math.abs(c.y - b.y) / lv) * b.w / 2 > 0.3) continue;
    const cos = Math.max(-1, Math.min(1, (ux * vx + uz * vz) / (lu * lv))); if (cos > -0.2 && closed?.has(i)) continue;
    const h = cos > -0.2 ? Math.min(lu, lv, b.w / 2 * Math.sqrt((1 - cos) / 2) + 0.05) : 0;
    const ex = ux / lu + vx / lv, ez = uz / lu + vz / lv, le = Math.hypot(ex, ez) || 1, dx = ex / le * h, dz = ez / le * h;
    world.addDeck([{ x: b.x - dx, z: b.z - dz, y: b.y - (b.y - a.y) / lu * h }, ...(h ? [b] : []), { x: b.x + dx, z: b.z + dz, y: b.y + (c.y - b.y) / lv * h }], b.w, { kind: 'bridge', id });
    n++;
  }
  return n;
}

export async function registerColliders(world, { assets, heightfield }) {
  // the low domes of the small roundabouts: ground that one rides over
  for (const q of (await assets.loadJSON('roads/render.json').catch(() => null))?.domes || []) world.addDome(domeOf(q));
  let data;
  try {
    data = await assets.loadJSON('roads/bridges.json');
  } catch {
    return { decks: 0, piers: 0 };
  }
  let decks = 0, piers = 0, walls = 0, rails = 0;
  const structs = new Map((data.structures || []).map((s) => [s.id, s]));
  const roads = await assets.loadJSON('roads/roads.json').catch(() => null), onStreet = roads && onDeckStreet(roads);
  for (const d of data.decks || []) {
    const pts = d.pts;
    if (!pts || pts.length < 2) continue;
    // structure decks: the railings follow the structure's stations and skip its gaps (same as the
    // renderer, build.js railRuns), so they are added below instead of by addDeck
    const struct = d.railings ? structs.get(d.id) : null;
    if (struct) {
      const chain = stationChain(struct.stations);
      const own = heightfield && bridgeLayout(struct, chain, heightfield)?.top;     // (the Pont Bessières: its railing stands inside the deck's edge and goes on beyond its ends)
      for (const r of own?.rails || []) { world.addWall(...r.a, ...r.b, { yMin: r.y0, yMax: r.y1, kind: 'railing', id: d.id }); rails++; }
      if (chain.S.length >= 2 && !own) {
        const runs = railRuns(struct, chain.L);
        for (const side of [-1, 1]) {
          const key = side < 0 ? 'uL' : 'uR';
          for (const run of runs[side]) {
            const rp = railPoints(chain, run);
            for (let i = 0; i < rp.length - 1; i++) {
              const a = rp[i], b = rp[i + 1];
              const ax = a.x + a.nx * a[key], az = a.z + a.nz * a[key];
              const bx = b.x + b.nx * b[key], bz = b.z + b.nz * b[key];
              const len = Math.hypot(bx - ax, bz - az);
              if (len < 1e-3) continue;
              const pieces = Math.max(1, Math.ceil(len / 4));
              for (let p = 0; p < pieces; p++) {
                const t0 = p / pieces, t1 = (p + 1) / pieces;
                const ya = a.y + (b.y - a.y) * t0, yb = a.y + (b.y - a.y) * t1;
                world.addWall(ax + (bx - ax) * t0, az + (bz - az) * t0, ax + (bx - ax) * t1, az + (bz - az) * t1,
                  { yMin: Math.min(ya, yb) - 0.3, yMax: Math.max(ya, yb) + 1.1, kind: 'railing', id: d.id });
                rails++;
              }
            }
          }
        }
      }
    }
    const railings = !!d.railings && !struct;
    if (pts[0].length >= 4) {
      // per-station widths: a segment is as wide as the mean of its two stations. Segments of one width in a row are
      // one strip, whose bends the physics closes level and without a step (collision.js mitre()); w20: pieces laid
      // across them stood 4 cm out of the deck on the outer side of the loop at the Montbenon.
      const P = pts.map((p) => ({ x: p[0], z: p[1], y: p[2], w: p[3] })), wide = (i) => (P[i].w + P[i + 1].w) / 2, inside = new Set();
      for (let i = 0, j; i < P.length - 1; i = j) {
        for (j = i + 1; j < P.length - 1 && Math.abs(wide(j) - wide(i)) < 0.01; j++) inside.add(j);
        world.addDeck(P.slice(i, j + 1), wide(i), { kind: 'bridge', id: d.id, railings });
        decks++;
      }
      decks += addJoints(world, P, d.id, inside);
    } else {
      // way decks (no railings): at least WAY_DECK_MIN wide. The 2 m footbridge decks let a rider 1-2 m off the
      // line drop onto the slope under the bridge and then into its piers (robot w12/w13: Sévelin, Grand-Pont,
      // Chauderon, Vuachère, the footbridge at (21, -1015)); where a structure railing runs alongside it still
      // stops the rider at the drawn edge.
      // (`exact`: a surveyed deck between its own railings is as wide as it is)
      const w = d.exact ? d.width : Math.max(d.width, WAY_DECK_MIN);
      // (what runs on the street of that bridge, its pavements above all, lies on the bridge's own deck)
      const beside = onStreet ? offStreet(polyline(pts.flatMap((p) => [p[0], p[1]]), pts.map((p) => p[2])), onStreet) : null;
      for (const P of beside ? beside.map((q) => q.ys.map((y, i) => ({ x: q.pts[2 * i], z: q.pts[2 * i + 1], y }))) : [pts.map((p) => ({ x: p[0], z: p[1], y: p[2] }))]) {
        world.addDeck(P, w, { kind: 'bridge', id: d.id, railings });
        decks++;
        decks += addJoints(world, P.map((p) => ({ ...p, w })), d.id, new Set(P.keys()));
      }
    }
  }
  // the raised pavements of the streets on them
  for (const q of roads ? deckWalks(roads) : []) { world.addDeck([q.a, q.b], q.width, { kind: 'bridge', id: `way/${q.way}/walk` }); decks++; }
  // stair towers beside a deck
  for (const o of data.solids || []) {
    world.addPolygon(o.ring, { yMin: o.y0, yMax: o.y1, kind: 'wall', id: `${o.id}/tower` });
    walls++;
  }
  for (const s of data.structures || []) {
    // the end at a house door, or a railing across
    for (const { st, kind } of closedEnds(s, stationChain(s.stations))) {
      world.addWall(st.x + st.nx * st.uL, st.z + st.nz * st.uL, st.x + st.nx * st.uR, st.z + st.nz * st.uR,
        { yMin: st.y - 0.3, yMax: st.y + (kind === 'door' ? 2.3 : 1.1), kind: 'railing', id: `${s.id}/end` });
      walls++;
    }
    for (const { a, b, u0, u1, h0, h1 } of deckBeams(s, stationChain(s.stations))) {
      const c = (st, u) => [st.x + st.nx * u, st.z + st.nz * u];
      world.addPolygon([c(a, u0), c(b, u0), c(b, u1), c(a, u1)], { yMin: Math.min(a.y, b.y) - 0.3, yMax: Math.max(a.y, b.y) + Math.max(h0, h1), kind: 'wall', id: `${s.id}/beam` });
      walls++;
    }
    // the big named bridges (Grand-Pont, Chauderon, Bessières) are drawn with their real pier layout
    const lay = heightfield ? bridgeLayout(s, stationChain(s.stations), heightfield) : null;
    for (const w of lay?.walls || []) {
      world.addWall(w.a[0], w.a[1], w.b[0], w.b[1], { yMin: w.y0, yMax: w.y1, kind: 'wall', id: `${s.id}/vault` });
      walls++;
    }
    if (lay?.sides?.some((sd) => sd.open)) vaultColliders(world);
    if (lay?.rooms) roomFloors(world);
    for (const f of lay?.feet || []) world.addPolygon(f.ring, { yMin: f.y0, yMax: f.y1, kind: 'wall', id: `${s.id}/foot` });
    for (const o of lay?.top?.obelisks || []) {
      world.addPolygon(o.ring, { yMin: o.y - 0.2, yMax: o.y + 10.9, kind: 'wall', id: `${s.id}/obelisk` });
      for (const b of o.blocks) world.addPolygon(b.ring, { yMin: b.y - 0.2, yMax: b.y1, kind: 'wall', id: `${s.id}/obelisk` });
      piers++;
    }
    if (lay?.top) world.addPolygon(lay.top.pillar.ring, { yMin: lay.top.pillar.y - 0.6, yMax: lay.top.pillar.y1, kind: 'wall', id: `${s.id}/gate` });
    for (const p of lay ? lay.piers.filter((q) => q.y1 - q.y0 > 1.6) : OWN(s.id) ? [] : s.piers || []) {     // (the tubes of the Passerelle Lucy-Dutoit: src/world/europe)
      const nx = -p.tz, nz = p.tx, h = p.t / 2;
      const opts = { yMin: p.y0, yMax: p.y1, kind: 'wall', id: `${s.id}/pier` };
      const across = p.u1 - p.u0;
      if (across <= p.t * 2.5) {
        const uc = (p.u0 + p.u1) / 2;
        world.addCircle(p.x + nx * uc, p.z + nz * uc, Math.max(across, p.t) / 2, opts);
      } else {
        const c = (u, v) => [p.x + nx * u + p.tx * v, p.z + nz * u + p.tz * v];
        world.addPolygon([c(p.u0, -h), c(p.u1, -h), c(p.u1, h), c(p.u0, h)], opts);
      }
      piers++;
    }
    // abutment walls (where the renderer closes the gap between a low deck and the ground)
    if (heightfield) {
      const chain = stationChain(s.stations);
      const ab = abutmentRanges(s, chain, heightfield);
      const S = chain.S;
      for (let i = 0; i < S.length - 1; i++) {
        if (!(ab[i].wall && ab[i + 1].wall)) continue;
        const a = S[i], b = S[i + 1];
        const yMax = Math.min(ab[i].yb, ab[i + 1].yb);
        if (yMax - Math.min(ab[i].gl, ab[i].gr) < 0.6) continue; // too low to matter (kerb)
        for (const side of ['uL', 'uR']) {
          if (inGap(s, side === 'uL' ? -1 : 1, a.s, b.s)) continue; // a way joins the deck here
          world.addWall(a.x + a.nx * a[side], a.z + a.nz * a[side], b.x + b.nx * b[side], b.z + b.nz * b[side],
            { yMin: Math.min(ab[i].gl, ab[i].gr) - 1, yMax, kind: 'wall', id: `${s.id}/abutment` });
          walls++;
        }
      }
    }
  }
  if (data.structures?.length) archedColliders(world, roads?.ways);     // the pillars beside the Tunnel de la Barre, the pavements at William-Fraisse
  return { decks, piers, walls, rails };
}
