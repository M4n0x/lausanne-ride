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
import { buildChurch } from './church.js';

/** Real albedo (sRGB) per building. */
export const PALETTE = {
  church: { wall: '#7f7b6e', reveal: '#747063', roof: '#906c51', roof2: '#745d4e', roofN: '#735c4e', frame: '#3d3a35', glass: '#4a5350', door: '#3b2b21' },
  poste: { wall: '#aca496', reveal: '#9b917e', roof: '#7c8678', flat: '#7d7e77', frame: '#dcd8cf', glass: '#2a3337', door: '#3a2b22' },
  bcv: { wall: '#ada493', reveal: '#9d9079', roof: '#869189', flat: '#8b9685', frame: '#e2ded5', glass: '#283135', door: '#2d2a26' },
  ubs: { wall: '#aea594', reveal: '#a09887', roof: '#856d5c', flat: '#7d7d7e', frame: '#e6e2da', glass: '#273034', door: '#2b2420' },
};
const FLAT = '#6b6a66'; // where nothing else is known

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
    if (bd.key === 'church') buildChurch(B, env);   // built on its measured plan; the data holds no walls of it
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
    // stone strips where two LOD2 walls stop short of each other (sky and roof undersides showed through slits
    // beside the church's buttresses, visual QA stfrancois-w13-18)
    B.use(wallMat);
    for (const { a, b, y0, y1 } of lod === 'far' ? [] : wallGaps(bd.facets)) {
      const A0 = [a[0], y0, a[1]], B0 = [b[0], y0, b[1]], B1 = [b[0], y1, b[1]], A1 = [a[0], y1, a[1]];
      B.quad(A0, B0, B1, A1, base);
      B.quad(B0, A0, A1, B1, base);
    }
    // roofs
    const rt = bd.roofs.tris, kinds = bd.roofs.kind;
    const tileCol = rgb(pal.roof), slateCol = rgb(pal.roof), flatCol = rgb(pal.flat ?? FLAT);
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

/** Slits between wall facets: the vertical end of one facet 2 – 60 cm from the end or the face of another, over the
 *  height both have.
 *  → [{ a: [x, z], b: [x, z], y0, y1 }] */
export function wallGaps(facets, min = 0.02, max = 0.6) {
  const covers = facets.map((f) => makeCoverage(f.tris.map((v) => v / 100)));
  const ends = [];
  facets.forEach((f, i) => {
    const [nx, nz] = f.n, t = f.tris;
    // upright edges with wall on one side only (a facet can consist of several pieces)
    for (let k = 0; k < t.length; k += 6) for (let e = 0; e < 3; e++) {
      const p = k + e * 2, q = k + ((e + 1) % 3) * 2;
      const s = (t[p] + t[q]) / 200, y0 = Math.min(t[p + 1], t[q + 1]) / 100, y1 = Math.max(t[p + 1], t[q + 1]) / 100;
      if (Math.abs(t[p] - t[q]) > 10 || y1 - y0 < 1) continue;
      if (covers[i].inside(s - 0.08, (y0 + y1) / 2) && covers[i].inside(s + 0.08, (y0 + y1) / 2)) continue;
      const at = [nx * f.d + nz * s, nz * f.d - nx * s];
      // (LOD2 corners are made of several slivers: one end per corner point and height is enough)
      if (!ends.some((o) => Math.hypot(o.p[0] - at[0], o.p[1] - at[1]) < min && o.y0 <= y0 + 0.1 && o.y1 >= y1 - 0.1)) ends.push({ i, p: at, y0, y1 });
    }
  });
  const out = [];
  for (let i = 0; i < ends.length; i++) for (let j = i + 1; j < ends.length; j++) {
    const a = ends[i], b = ends[j];
    if (a.i === b.i) continue;
    const g = Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1]), y0 = Math.max(a.y0, b.y0), y1 = Math.min(a.y1, b.y1);
    if (g >= min && g <= max && y1 - y0 > 1) out.push({ a: a.p, b: b.p, y0, y1 });
  }
  // … and the end of a wall just short of another wall's face: a strip straight across to that face
  facets.forEach((f, i) => {
    const [nx, nz] = f.n, cov = covers[i];
    for (const e of ends) {
      const c = e.p[0] * nx + e.p[1] * nz - f.d, s = e.p[0] * nz - e.p[1] * nx;
      if (e.i === i || Math.abs(c) < min || Math.abs(c) > max || s < f.s[0] + min || s > f.s[1] - min) continue;
      const top = cov.topAt(s);
      let low = f.y[0];
      while (top !== null && low < top && !cov.inside(s, low)) low += 0.25;
      const y0 = Math.max(e.y0, low), y1 = Math.min(e.y1, top ?? -Infinity);
      if (y1 - y0 > 1) out.push({ a: e.p, b: [e.p[0] - nx * c, e.p[1] - nz * c], y0, y1 });
    }
  });
  // one strip per slit: the widest and tallest first, then only those that add something
  const near = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.12;
  const size = (g) => Math.hypot(g.a[0] - g.b[0], g.a[1] - g.b[1]) * (g.y1 - g.y0);
  const kept = [];
  for (const g of out.sort((a, b) => size(b) - size(a))) {
    if (!kept.some((k) => k.y0 <= g.y0 + 0.3 && k.y1 >= g.y1 - 0.3 && ((near(k.a, g.a) && near(k.b, g.b)) || (near(k.a, g.b) && near(k.b, g.a))))) kept.push(g);
  }
  return kept;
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
