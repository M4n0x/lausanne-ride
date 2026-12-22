// Roads colliders — bridge decks (with railings), piers and abutment walls. Owner: roads agent.
// Node-safe: no three.js, no DOM (the headless robot and the unit tests load this).
//
// bridges.json (pipeline/roads/build_roads.py):
//   decks[]       { id, name, railings, pts: [[x,z,y,width?], ...], width? }
//                 'outline/…' / 'chain/…' = whole structure (outer parapets → railings along the
//                                            structure's edges, open at its `gaps`),
//                 'way/<osm id>'          = the riding surface of each OSM bridge way (no railings,
//                                            so you can move between carriageway and pavement).
//   structures[]  piers { x,z,tx,tz,u0,u1,t,y0,y1 }: solid from the ground (y0) to the deck
//                 underside (y1) → riders under the bridge hit them, riders on top don't.
import { stationChain, abutmentRanges, railRuns, railPoints, inGap } from './build.js';
import { bridgeLayout } from './bridges.js';

export async function registerColliders(world, { assets, heightfield }) {
  let data;
  try {
    data = await assets.loadJSON('roads/bridges.json');
  } catch {
    return { decks: 0, piers: 0 };
  }
  let decks = 0, piers = 0, walls = 0, rails = 0;
  const structs = new Map((data.structures || []).map((s) => [s.id, s]));
  for (const d of data.decks || []) {
    const pts = d.pts;
    if (!pts || pts.length < 2) continue;
    // structure decks: the railings follow the structure's stations and skip its gaps (same as the
    // renderer, build.js railRuns), so they are added below instead of by addDeck
    const struct = d.railings ? structs.get(d.id) : null;
    if (struct) {
      const chain = stationChain(struct.stations);
      if (chain.S.length >= 2) {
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
      // per-station widths: one deck piece per segment (width = mean of its two stations)
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        world.addDeck([{ x: a[0], z: a[1], y: a[2] }, { x: b[0], z: b[1], y: b[2] }], (a[3] + b[3]) / 2,
          { kind: 'bridge', id: d.id, railings });
        decks++;
      }
    } else {
      world.addDeck(pts.map((p) => ({ x: p[0], z: p[1], y: p[2] })), d.width,
        { kind: 'bridge', id: d.id, railings });
      decks++;
    }
  }
  for (const s of data.structures || []) {
    // the big named bridges (Grand-Pont, Chauderon, Bessières) are drawn with their real pier layout
    const lay = heightfield ? bridgeLayout(s, stationChain(s.stations), heightfield) : null;
    for (const o of lay?.posts || []) {
      world.addCircle(o.x, o.z, o.r, { yMin: o.y0, yMax: o.y1, kind: 'wall', id: `${s.id}/obelisk` });
      piers++;
    }
    for (const p of lay ? lay.piers.filter((q) => q.y1 - q.y0 > 1.6) : s.piers || []) {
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
  return { decks, piers, walls, rails };
}
