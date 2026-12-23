// Builds the Place Saint-François hero models from stfrancois.json (Node-safe: triangle soups, no three).
// Each building: its LOD2 wall facets re-drawn with real openings and the facade style of each facet
// (styles.js), LOD2 roofs in tiles / slate / flat, and the special pieces (church.js tower and spire,
// palace domes, chimneys, portico …). Two levels of detail share one code path: 'near' (openings with reveals,
// frames, mouldings, columns, balustrades …) and 'far' (whole walls, flat panes, the big cornices and the
// silhouette pieces only).
import { Builder, rgb, hash } from './geom.js';
import { buildFacetWall, buildOpening, makeCoverage } from './wall.js';
import { STYLES, facetKit } from './styles.js';
import { EXTRAS } from './extras.js';

/** Real albedo (sRGB) per building. */
export const PALETTE = {
  church: { wall: '#8a8b7c', reveal: '#818274', roof: '#9b5b43', frame: '#3d3a35', glass: '#45504c', door: '#4a2e22' },
  poste: { wall: '#aaa598', reveal: '#9c978b', roof: '#4b4f57', frame: '#dcd8cf', glass: '#2a3337', door: '#3a2b22' },
  bcv: { wall: '#c0b49f', reveal: '#b0a590', roof: '#474c56', frame: '#e2ded5', glass: '#283135', door: '#2d2a26' },
  ubs: { wall: '#c3bdb1', reveal: '#b3ada2', roof: '#7a5a4a', frame: '#e6e2da', glass: '#273034', door: '#2b2420' },
};
const FLAT = '#6b6a66';

/** → { builder, stats: { [key]: triangles } } */
export function buildStFrancois(data, { lod = 'near', only = null } = {}) {
  const B = new Builder('stone');
  const stats = {};
  for (const bd of data.buildings) {
    if (only && !only.includes(bd.key)) continue;
    const t0 = B.triangles;
    const pal = PALETTE[bd.key] ?? PALETTE.bcv;
    const wallMat = bd.key === 'church' ? 'molasse' : 'stone';
    const base = rgb(pal.wall);
    // dirt and splash near the ground, a slightly lighter, washed top
    const wallCol = (y) => {
      const k = Math.min(1, Math.max(0, (y - bd.ground) / 2.2));
      const m = 0.8 + 0.2 * k;
      return [base[0] * m, base[1] * m, base[2] * m * (0.97 + 0.03 * k)];
    };
    const env = { bd, pal, lod, wallMat, wallCol, rgb, hash, data };
    for (const f of bd.facets) {
      const [nx, nz] = f.n, d = f.d;
      const W = (s, y, c) => [nx * (d + c) + nz * s, y, nz * (d + c) - nx * s];
      const tris = f.tris.map((v) => v / 100);
      const kit = facetKit(B, W, f, tris, env);
      const style = f.style && STYLES[f.style.kind];
      if (style) style(kit, f.style, env);
      // wall + openings, then decorations (they may overlap the wall plane outward)
      B.uvp = (p) => [p[0] * nz - p[2] * nx, p[1]];
      buildFacetWall(B, W, tris, kit.openings, { lod, wallMat: kit.wallMat ?? wallMat, wallCol: kit.wallCol ?? wallCol });
      for (const o of kit.openings) {
        buildOpening(B, W, o, { lod, revealMat: kit.wallMat ?? wallMat, revealCol: o.revealCol ?? rgb(pal.reveal), frameCol: o.frameCol ?? rgb(pal.frame),
          glassCol: rgb(pal.glass), doorCol: rgb(pal.door), darkCol: rgb('#151515') });
      }
      B.uvp = null;
      for (const fn of kit.decos) fn(B, W, lod);
    }
    // roofs
    const rt = bd.roofs.tris, kinds = bd.roofs.kind;
    const tileCol = rgb(pal.roof), slateCol = rgb(pal.roof), flatCol = rgb(FLAT);
    for (let i = 0, k = 0; i < rt.length; i += 9, k++) {
      const kind = kinds[k];
      const a = [rt[i] / 100, rt[i + 1] / 100, rt[i + 2] / 100], b = [rt[i + 3] / 100, rt[i + 4] / 100, rt[i + 5] / 100], c = [rt[i + 6] / 100, rt[i + 7] / 100, rt[i + 8] / 100];
      const v = 0.93 + 0.12 * hash(k * 7.1 + i);
      if (kind === 't') { B.use('tiles'); B.uvp = roofUv(a, b, c); B.tri(a, b, c, tileCol.map((q) => q * v)); }
      else if (kind === 's') { B.use('slate'); B.uvp = roofUv(a, b, c); B.tri(a, b, c, slateCol.map((q) => q * v)); }
      else { B.use('slate'); B.uvp = null; B.tri(a, b, c, flatCol.map((q) => q * v)); }
      B.uvp = null;
    }
    for (const ex of bd.extras ?? []) {
      const fn = EXTRAS[ex.kind];
      if (fn) fn(B, ex, env);
    }
    stats[bd.key] = B.triangles - t0;
  }
  // roof skirts that close open LOD2 roof edges of generic buildings (pipeline SKIRTS); drawn both ways
  if (!only || only.includes('skirts')) for (const sk of data.skirts ?? []) {
    const t0 = B.triangles;
    B.use('slate');
    const col = rgb(sk.color ?? '#5a4c46');
    for (const [a, b, c, d] of sk.quads) { B.uvp = roofUv(a, b, c); B.quad(a, b, c, d, col); B.quad(a, d, c, b, col); }
    B.uvp = null;
    stats[`skirt${sk.id}`] = B.triangles - t0;
  }
  B.use('stone');
  return { builder: B, stats };
}

/** UVs on a roof plane: u along the eaves (horizontal), v up the slope (metres), so tile courses run level. */
export function roofUv(a, b, c) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  const L = Math.hypot(nx, ny, nz) || 1; nx /= L; ny /= L; nz /= L;
  let hx = -nz, hz = nx; // horizontal direction in the plane
  const hl = Math.hypot(hx, hz);
  if (hl < 1e-3) return null;
  hx /= hl; hz /= hl;
  // up-slope direction = n × h
  const sx = ny * hz, sy = nz * hx - nx * hz, sz = -ny * hx;
  return (p) => [p[0] * hx + p[2] * hz, p[0] * sx + p[1] * sy + p[2] * sz];
}

export { makeCoverage };
