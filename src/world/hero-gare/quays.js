// What stands and hangs on the platforms of the station: here the glass lifts from the central underpass; signs, clocks and departure boards in quay-signs.js, rooms, benches and bins in quay-things.js, platform 1 in one-things.js.
// Places: quay-plan.js. Metal, glass and lit pictures as in the halls (index.js MATS).
import { rgb } from './geom.js';
import { platformAt } from './layout.js';
import { lamp, pipe } from './canopy.js';
import { LIFTS } from './quay-plan.js';
import { buildSignsOver } from './quay-signs.js';
import { buildThings, pane } from './quay-things.js';
import { buildOne } from './one-things.js';

const QC = { steel: rgb('#33383a'), frame: rgb('#8f9596'), rail: rgb('#a9aeae'), panel: rgb('#4a4f50'), box: rgb('#7f8483'), cabin: rgb('#5d7468'), floor: rgb('#3b3d3e'), yellow: rgb('#c9a227'), tube: rgb('#c3c8c8') };
const PLAIN = 2;

export function buildQuays(B, D, lod = 'near') {
  const near = lod === 'near'; B.uvFn = null; B.use('metal'); B.jt = PLAIN;
  for (const L of LIFTS) lift(B, L, platformAt(D, L.row)(L.u)[2], near);
  buildSignsOver(B, D, near); buildThings(B, D, near); buildOne(B, D, near);
  B.use('metal'); B.jt = 0;
}

/** One lift (photos of 2011 and 2019): a frame of dark steel posts, glass on all sides; its front to the east has from the south a pane, the door in a light frame with a tube of light over it, a pane and a closed
 *  panel at the corner; the cabin stands up here with its box of machinery on the roof (a greenish band); three bars at the height of the knees along the south and the west side. */
function lift(B, L, y, near) {
  const [u0, u1, v0, v1] = [L.u - L.w / 2, L.u + L.w / 2, L.v - L.d / 2, L.v + L.d / 2], T = L.top, H = T - 0.14, p = 0.1, box = (a, b, c, d, e, f, col, faces = 'xXzZ') => B.box(a, b, c, d, e, f, col, faces);
  const door = [v1 - 1.45, v1 - 0.6], south = v1 - 0.52, north = v1 - 1.53, shut = v0 + 0.28, back = u1 - 0.68, m = (u0 + back) / 2;
  // the posts at the corners and on both sides of the door; the closed panel round the north-east corner; beam and lid on top
  for (const [a, b] of [[u0, v0], [u0, v1 - p], [u1 - p, v1 - p]]) box(a, a + p, y, H, b, b + p, QC.steel);
  box(back, u1, y, H, v0, shut, QC.panel); box(u1 - p, u1, y, H, door[1], south, QC.steel); box(u1 - p, u1, y, H, north, door[0], QC.steel);
  box(u0, u1, H, T, v0, v1, QC.steel, 'xXzZyY');
  // glass
  const [y0, y1] = [y + 0.05, H]; for (const [a, b, c] of [[south, v1 - p, 0.05], [shut, north, 0.05], [door[0], door[1], 0.1]]) pane(B, [u1 - c, a], [u1 - c, b], y0, y1, [1, 0, 0]);
  pane(B, [u0 + 0.05, v0 + p], [u0 + 0.05, v1 - p], y0, y1, [-1, 0, 0]); pane(B, [u0 + p, v0 + 0.05], [back, v0 + 0.05], y0, y1, [0, 0, -1]); pane(B, [u0 + p, v1 - 0.05], [u1 - p, v1 - 0.05], y0, y1, [0, 0, 1]);
  // the cabin: its floor, the box on its roof
  box(u0 + 0.22, u1 - 0.2, 450.13, 450.85, v0 + 0.3, v1 - 0.22, QC.cabin, 'xXzZyY'); if (!near) return;
  box(u0 + 0.22, u1 - 0.2, y, y + 0.03, v0 + 0.3, v1 - 0.22, QC.floor, 'xXzZY'); box(u0 + 0.24, u0 + 0.29, y + 0.03, 450.13, v0 + 0.3, v1 - 0.22, QC.panel, 'xX');
  // posts in the middle of the other sides; the door: its light frame, two leaves, a yellow strip on the edge; frames of light metal round the glass
  for (const v of [v0, v1 - 0.08]) box(m - 0.04, m + 0.04, y, H, v, v + 0.08, QC.steel); box(u0, u0 + 0.08, y, H, L.v - 0.04, L.v + 0.04, QC.steel);
  const s = (door[0] + door[1]) / 2; for (const [a, b] of [[door[0], door[0] + 0.05], [s - 0.045, s - 0.005], [s + 0.005, s + 0.045], [door[1] - 0.05, door[1]]]) box(u1 - 0.12, u1 - 0.07, y, 449.95, a, b, QC.frame, 'xXzZ');
  box(u1 - 0.13, u1 - 0.04, 449.95, 450.04, door[0], door[1], QC.frame, 'xXyY'); box(u1 - 0.125, u1 - 0.065, y, y + 0.09, door[0], door[1], QC.frame, 'xXY'); box(u1 - 0.066, u1 - 0.064, 448.76, 449.73, door[0] + 0.055, door[0] + 0.13, QC.yellow, 'X');
  for (const h of [450.5, 451.75]) { box(u1 - 0.075, u1 - 0.035, h - 0.03, h + 0.03, south, v1 - p, QC.frame, 'xXyY'); box(u1 - 0.075, u1 - 0.035, h - 0.03, h + 0.03, shut, north, QC.frame, 'xXyY'); box(u0 + p, back, h - 0.03, h + 0.03, v0 + 0.035, v0 + 0.075, QC.frame, 'zZyY'); box(u0 + p, u1 - p, h - 0.03, h + 0.03, v1 - 0.075, v1 - 0.035, QC.frame, 'zZyY'); }
  // guide rails and pipes in the shaft; the grey box at the foot of the panel, the call button, the light over the door
  for (const [u, v, r] of [[u0 + 0.16, v0 + 0.2, 0.035], [u0 + 0.16, v1 - 0.17, 0.035], [u1 - 0.3, v1 - 0.16, 0.03], [u1 - 0.24, shut + 0.12, 0.03]]) pipe(B, [[u, y, v], [u, H, v]], r, QC.tube, 6);
  box(u1, u1 + 0.02, y + 0.02, y + 0.62, v0 + 0.03, shut - 0.02, QC.box, 'XzZY'); box(u1, u1 + 0.025, y + 0.98, y + 1.2, north + 0.01, door[0] - 0.01, QC.frame, 'XzZyY'); lamp(B, u1 + 0.08, T - 0.1, s, 1.2, QC.steel, [1.5, 1.5, 1.48], true);
  // the bars, on short feet
  const w = 0.014, o = 0.1; for (const h of [0.34, 0.51, 0.69]) { box(u0 - o - w, u1, y + h - w, y + h + w, v1 + o - w, v1 + o + w, QC.rail, 'xXzZyY'); box(u0 - o - w, u0 - o + w, y + h - w, y + h + w, v0, v1 + o - w, QC.rail, 'xXzyY'); }
  for (const [u, v] of [[u1 - 0.05, v1 + o], [u0 - o, v1 + o], [u0 - o, v0 + 0.05]]) box(u - w, u + w, y, y + 0.69 - w, v - w, v + w, QC.rail);
}
