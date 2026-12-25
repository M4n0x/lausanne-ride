// Tour de l'Ale (w19), the last round tower of the town wall, Rue de la Tour. Owner: hero-palud.
// Axis, radius, eaves and the cone: 2025 laser survey. Slits, holes under the eaves, the door with its new stones: free photos from the west and the south-west;
// the side to the north-east is on no photo: it has the same two slits as the front.
import { box, revolve, planeFan, archOutline, bandAlong, makeFrame, rgb } from './geom.js';

export const TA = { o: [-475.05, -1090.77], r: 4.03, foot: 4.5, y0: 500.8, batter: 507.2, wall: 524.95, eave: { r: 4.4, y: 525.2 }, kink: [3.55, 525.5], apex: 530.65, top: 533.0, door: { deg: 125, y0: 504.0, y1: 507.3, w: 1.75 } };
const K = { stone: rgb('#8c8370'), dark: rgb('#15161a'), fresh: rgb('#a8977a'), tile: rgb('#8a5a44'), edge: rgb('#54493f'), oak: rgb('#4a3829'), copper: rgb('#6d9182') };
/** Frame on the wall at `deg` (from north over east), its u to the right when you look at it. */
const at = (deg, r = TA.r) => { const a = (deg * Math.PI) / 180, n = [Math.sin(a), -Math.cos(a)]; return makeFrame([TA.o[0] + r * n[0], TA.o[1] + r * n[1]], [n[1], -n[0]], n); };

export function buildAle(B, { lod = 'near' } = {}) {
  const near = lod === 'near', [x, z] = TA.o, n = near ? 56 : 24; B.F = null; B.use('stone'); B.pat = near ? 1 : 0;
  // ashlar runs round the tower: u of the masonry = the way round
  B.uvp = (p) => { let a = Math.atan2(p[2] - z, p[0] - x); return [a * TA.r, p[1]]; };
  const rings = [[TA.foot, TA.y0], [TA.foot - 0.05, 503.4], [TA.r + 0.12, 505.6], [TA.r, TA.batter], [TA.r, TA.wall]];
  for (let k = 0; k < n; k++) for (let i = 0; i + 1 < rings.length; i++) {
    const a0 = (k * 2 * Math.PI) / n - Math.PI, a1 = ((k + 1) * 2 * Math.PI) / n - Math.PI, P = (r, y, a) => [x + r * Math.cos(a), y, z + r * Math.sin(a)], [r0, y0] = rings[i], [r1, y1] = rings[i + 1];
    B.uvp = (p) => { let a = Math.atan2(p[2] - z, p[0] - x); if (a < a0 - 1) a += 2 * Math.PI; return [a * TA.r, p[1]]; }; B.np = (p) => { const l = Math.hypot(p[0] - x, p[2] - z); return [(p[0] - x) / l, 0, (p[2] - z) / l]; };
    B.quad(P(r0, y0, a1), P(r0, y0, a0), P(r1, y1, a0), P(r1, y1, a1), K.stone);
  }
  B.uvp = null; B.np = null; B.pat = 0;
  B.use('paint'); revolve(B, x, z, [[TA.r - 0.05, TA.wall - 0.02], [TA.eave.r, TA.eave.y - 0.17], [TA.eave.r, TA.eave.y]], n, K.edge, { cap: false });
  B.use('roof'); revolve(B, x, z, [[TA.eave.r, TA.eave.y], TA.kink, [1.8, 528.35], [0.06, TA.apex]], n, K.tile, { cap: false });
  B.use('paint'); revolve(B, x, z, [[0.28, TA.apex - 0.45], [0.1, TA.apex + 0.1], [0.05, 531.6], [0.2, 531.8], [0.2, 531.95], [0.04, 532.1], [0.015, TA.top]], near ? 8 : 4, K.copper, { cap: false });
  // openings: a dark plane just before the wall, framed by its stones
  const slot = (deg, y0, y1, w, frame = true) => { const F = at(deg); B.F = F; B.use('paint'); planeFan(B, F, [[-w / 2, y0], [w / 2, y0], [w / 2, y1], [-w / 2, y1]], 0.012, K.dark); if (near && frame) { B.use('stone'); for (const s of [-1, 1]) box(B, F, s * (w / 2 + 0.09) - 0.09, s * (w / 2 + 0.09) + 0.09, y0 - 0.15, y1 + 0.15, -0.1, 0.03, K.stone, 'flrt'); box(B, F, -w / 2, w / 2, y1, y1 + 0.18, -0.1, 0.03, K.stone, 'fd'); box(B, F, -w / 2, w / 2, y0 - 0.18, y0, -0.1, 0.03, K.stone, 'ft'); } };
  for (const d of [212, 262, 32, 82]) slot(d, 519.2, 520.45, 0.28); for (const d of [237, 57]) slot(d, 514.9, 516.2, 0.2);
  for (const d of [218, 230, 256, 286, 38, 76, 106]) slot(d, 523.7, 524.05, 0.4, false);
  // the door, its arch and the new stones below it
  const D = TA.door, F = at(D.deg), r = D.w / 2, h = archOutline(-r, r, D.y0, D.y1 - r, near ? 10 : 5); B.F = F; B.use('paint'); planeFan(B, F, h, 0.17, K.oak);
  if (near) { for (const u of [-0.45, 0, 0.45]) box(B, F, u - 0.012, u + 0.012, D.y0, D.y1 - 0.4, 0.17, 0.18, K.dark, 'f'); B.use('stone'); bandAlong(B, F, [[-r, D.y0], ...h.slice(2).reverse(), [r, D.y0]], 0.34, 0.26, K.fresh); box(B, F, -r - 0.6, r + 0.5, D.y0 - 0.45, D.y0, -0.3, 0.42, K.fresh, 'flrt'); box(B, F, -r - 0.9, r + 0.2, D.y0 - 1.0, D.y0 - 0.45, -0.3, 0.5, K.fresh, 'flrt'); }
  B.F = null; B.use('stone'); return B;
}
