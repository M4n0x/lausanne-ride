// Retaining wall colliders (Wave 9). Node-safe: no three.js, no DOM. Owner: walls.
// One wall segment per wall piece. Through-tunnel portals (w13) are open over the road; barrels give a
// tunnel floor and side walls (CollisionWorld.addTunnel). Bank / OSM walls stop just under their coping, so a rider on the high
// ground rolls over the edge (and drops); drop walls carry a parapet and block from both sides.
import { parseWalls, asMeasured, WALLS_FILE } from './format.js';
import { neighbours, outside } from './junction.js';
import { loadWallRooms, withOpenings } from '../subways/openings.js';
import { withFront, frontColliders } from '../riponne/parking.js';

export async function registerColliders(world, { assets }) {
  let walls;
  try {
    walls = asMeasured(parseWalls(await assets.loadJSON(WALLS_FILE)));
  } catch {
    return { walls: 0 };
  }
  let n = 0, tunnels = 0;
  for (const w of withFront(withOpenings(walls, await loadWallRooms(assets)))) {
    if (w.hero) continue;
    if (w.kind === 'front') { n += frontColliders(world); continue; }
    if (w.kind === 'barrel') { // w13: a rideable floor under the hill, solid side walls (physics/collision.js addTunnel)
      const room = neighbours(w, walls);
      if (world.addTunnel) {
        const axis = tunnelAxis(w.pts, world.hf);
        world.addTunnel(axis, w.open?.[0] ?? 7, { id: 'walls:tunnel', wallCut: [axis[0].ext, axis[axis.length - 1].ext], parts: room.length ? (...s) => outside(...s, room) : null });
        tunnels++;
      }
      continue;
    }
    const lip = w.lip ?? (w.kind === 'drop' || w.kind === 'portal' ? 0 : 0.25);
    // it is drawn down to the ground before it (index.js skirts): it holds back there, too
    const foot = (p) => (w.spans || w.over || !world.hf ? p.yb : Math.min(p.yb, world.hf.getHeight(p.x + p.nx * 0.1, p.z + p.nz * 0.1)));
    if (w.kind === 'portal' && w.thru && w.open && w.y0 != null) { n += portalPieces(world, w); continue; }
    for (let k = 0; k + 1 < w.pts.length; k++) {
      const a = w.pts[k], b = w.pts[k + 1];
      world.addWall(a.x, a.z, b.x, b.z, {
        yMin: Math.min(foot(a), foot(b)), yMax: Math.min(a.yt, b.yt) - lip, kind: 'wall', id: `walls:${w.kind}`,
      });
      n++;
    }
  }
  return { walls: n, tunnels };
}

// The barrel runs face to face; its floor reaches TUN_EXT beyond each end, out onto the approach road, as
// far as the ground shader cuts the terrain ramp out of the mouth (ground-shader.js uHoleC: 2.9 m).
export const TUN_EXT = 2.9, STAIR_EXT = 0.15;

/** Barrel points → tunnel axis [{x, z, y: floor, top: ceiling}], each end extended TUN_EXT outwards, there down (or up) to
 *  the street (`ground`), as the drawn road runs (roads/build.js mouthField); along its own slope without ground. Where a stair begins right at the
 *  mouth the floor ends there (w20, report 138: at the Escaliers du Marché it ran on under the steps, and one stood before 1.3 m of stone).
 *  ext: how far an end was carried on. */
export function tunnelAxis(pts, ground = null) {
  const P = pts.map((p) => ({ x: p.x, z: p.z, y: p.yb, top: p.yt }));
  const ext = (a, b) => { // a: end point, b: its neighbour
    const L = Math.hypot(a.x - b.x, a.z - b.z) || 1, out = (e) => { const f = e / L; return { x: a.x + (a.x - b.x) * f, z: a.z + (a.z - b.z) * f, y: a.y + (a.y - b.y) * f, top: a.top + (a.top - b.top) * f, ext: e }; };
    const p = out(TUN_EXT), over = (e) => { const q = out(e); return ground.getHeight(q.x, q.z) - q.y; }, g = ground ? over(TUN_EXT) : NaN;
    if (Math.abs(g) < 0.6) p.y += g;
    else if (ground && Math.abs(over(0.3)) < 0.15) return out(STAIR_EXT);
    return p;
  };
  const n = P.length;
  return [ext(P[0], P[1]), ...P, ext(P[n - 1], P[n - 2])];
}

/** Headwall of a through-barrel portal: solid beside and above the road opening (centred, open = [w, h]). */
function portalPieces(world, w) {
  const a = w.pts[0], b = w.pts[w.pts.length - 1];
  const L = Math.hypot(b.x - a.x, b.z - a.z) || 1, ux = (b.x - a.x) / L, uz = (b.z - a.z) / L;
  const cx = (a.x + b.x) / 2, cz = (a.z + b.z) / 2, h = Math.min(w.open[0] / 2, L / 2), y0 = w.y0;
  const yMin = Math.min(a.yb, b.yb), yMax = Math.min(a.yt, b.yt);
  const o = (l) => [cx + ux * l, cz + uz * l];
  const id = 'walls:portal';
  let n = 0;
  if (L / 2 - h > 0.05) {
    world.addWall(a.x, a.z, ...o(-h), { yMin, yMax, kind: 'wall', id }); n++;
    world.addWall(...o(h), b.x, b.z, { yMin, yMax, kind: 'wall', id }); n++;
  }
  if (yMax > y0 + w.open[1]) { world.addWall(...o(-h), ...o(h), { yMin: y0 + w.open[1], yMax, kind: 'wall', id }); n++; }
  return n;
}
