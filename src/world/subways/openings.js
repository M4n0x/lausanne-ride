// Openings of the subways in walls that stand there already (w19): a wall across or along a subway becomes a wall on its left, one on its right and
// one over it. Only for what is drawn and what holds riders back; the ground stays cut along the whole wall. Node-safe. Owner: subways.
import { parseSubways, SUBWAYS_FILE } from './layout.js';
import { roomsOf, through } from './cut.js';
import { THICK } from '../walls/format.js';
import { opening } from '../roads/vault.js';
import { wallBodies, houseBodies } from '../hero-palud/car-parks-plan.js';

/** The rooms of all subways (cut.js), [] without data */
export const loadRooms = (assets) => assets.loadJSON(SUBWAYS_FILE).then((j) => roomsOf(parseSubways(j)), () => []);
/** ... with the feet of their stairs: for the houses */
export const loadHouseRooms = (assets) => assets.loadJSON(SUBWAYS_FILE).then((j) => roomsOf(parseSubways(j), true), () => []).then((r) => [...r, ...houseBodies()]);   // (w20: and the mouths of two car parks)
/** ... and the open vault of the Pont Bessières: for the walls only (the bridge itself is built round it, it would lose its face) */
export const loadWallRooms = (assets) => loadRooms(assets).then((r) => [...r, opening(), ...wallBodies()]);   // (w20: and the mouths of the car parks)

/** walls: of parseWalls(); rooms: of roomsOf() */
export const withOpenings = (walls, rooms) => (rooms.length ? walls.flatMap((w) => part(w, rooms)) : walls);

const SILL = 1.5; // m of wall under an opening from which on it stays
const SLIVER = 0.45; // m: no post this narrow stays between two openings or at the end of a wall

function part(w, rooms) {
  if (w.kind === 'portal' || w.kind === 'barrel') return [w];
  const P = w.pts, S = [0], cuts = [];
  for (let k = 1; k < P.length; k++) S.push(S[k - 1] + Math.hypot(P[k].x - P[k - 1].x, P[k].z - P[k - 1].z));
  for (let k = 0; k + 1 < P.length; k++) {
    const a = P[k], b = P[k + 1], l = S[k + 1] - S[k];
    // (its back too: a wall that runs aslant to the subway stood in it with the corner of its cut end)
    const back = l > 0.01 ? [(b.z - a.z) / l * THICK, -(b.x - a.x) / l * THICK] : [0, 0], sg = a.nx !== undefined && a.nx * back[0] + a.nz * back[1] > 0 ? -1 : 1;
    for (const { f, g, floor, top } of [0, sg].flatMap((e) => through(rooms, a.x + e * back[0], a.z + e * back[1], b.x + e * back[0], b.z + e * back[1]))) {
      const m = (f + g) / 2, yb = a.yb + (b.yb - a.yb) * m, yt = a.yt + (b.yt - a.yt) * m;
      if (yb < top - 0.05 && yt > floor + 0.1) cuts.push([S[k] + f * l, S[k] + g * l, top, floor]);
    }
  }
  if (!cuts.length) return [w];
  const at = (s) => {
    let k = 0; while (k + 2 < P.length && s > S[k + 1]) k++;
    const f = Math.min(1, Math.max(0, (s - S[k]) / (S[k + 1] - S[k]))), a = P[k], b = P[k + 1], q = { ...(f < 0.5 ? a : b) };
    for (const c of ['x', 'z', 'yb', 'yt', 'back']) q[c] = a[c] + (b[c] - a[c]) * f;
    return q;
  };
  const run = (a, b) => [at(a), ...P.filter((_, k) => S[k] > a + 0.02 && S[k] < b - 0.02), at(b)], out = [];
  let s = 0;
  const end = S[S.length - 1], plain = (to) => { if (to - s > 0.05) out.push({ ...w, pts: run(s, to) }); };
  for (let [a, b, top, floor] of cuts.sort((p, q) => p[0] - q[0])) {
    if (b < s + 0.02) continue;
    if (s ? a - s < SLIVER : a < SLIVER) a = s; else plain(a);
    if (end - b < SLIVER) b = end;
    const over = run(Math.max(a, s), b).map((p) => ({ ...p, yb: Math.min(p.yt - 0.05, Math.max(p.yb, top + 0.12)) }));
    if (over.some((p) => p.yt - p.yb > 0.1)) out.push({ ...w, pts: over, over: true });
    const under = run(Math.max(a, s), b).map((p) => ({ ...p, yt: Math.min(p.yt, floor - 0.02) }));   // (a footbridge leads on from it: the wall goes on below)
    if (Math.max(...under.map((p) => p.yt - p.yb)) > SILL) out.push({ ...w, pts: under, under: true });
    s = b;
  }
  plain(end);
  return out;
}
