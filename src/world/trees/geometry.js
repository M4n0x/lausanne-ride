// Tree models, unit size: height 1 (y 0..1), crown radius 0.5. One indexed geometry per species and LOD with
// position, normal, uv (leaf atlas; wood points at its opaque patch), color (r = baked ambient occlusion; wood: gb = bark
// coordinates: turn 0..1 and distance along the tube) and leaf (1 = leaf card, wood = −(bark layer + tube radius)).
import * as THREE from 'three';
import { CROWN_BASE, SPECIES_COUNT } from './format.js';

export const BARK = { plane: 0, furrow: 1, flaky: 2, birch: 3, pine: 4, cedar: 5 }; // layers of materials/trees-bark
export const ATLAS = [4, 3]; // columns, rows of materials/trees-foliage; the last tile is an opaque patch
const bell = (t, c, k) => Math.sqrt(Math.max(0, 1 - ((t - c) * k) ** 2));
// radius(t) = crown profile 0..1 up the crown; clumps = leaf masses, card = leaf-cluster half size
// cards = leaf cards per tree (broadleaves), wide = usual crown width / height (keeps leaves from stretching)
// foot > 1: more of the leaf masses near the ground; core = dense evergreens nobody sees through: a closed lumpy body of needles this share of the crown wide carries the leaves (mid = their half size in the medium model); tone darkens a pale leaf tile
// medium models: airy = small leaves with gaps between them, a third card per leaf mass; skirt = boughs per whorl of a conifer
const SPECIES = [
  // quay plane: camouflage bark, low-domed umbrella with a flat underside
  { bark: 'plane', trunk: 0.025, limbs: 8, clumps: 34, cards: 470, card: 0.073, wide: 0.8, radius: (t) => bell(t, 0.3, 1.35) },
  { bark: 'furrow', trunk: 0.024, limbs: 7, clumps: 38, cards: 520, card: 0.071, wide: 0.6, radius: (t) => bell(t, 0.4, 1.62) },
  { bark: 'flaky', trunk: 0.027, limbs: 7, clumps: 42, cards: 440, card: 0.086, wide: 0.6, radius: (t) => bell(t, 0.46, 1.75) },
  { bark: 'furrow', trunk: 0.023, limbs: 7, clumps: 34, cards: 480, card: 0.078, wide: 0.6, radius: (t) => bell(t, 0.48, 1.8) },
  { bark: 'birch', trunk: 0.019, limbs: 6, clumps: 24, cards: 400, card: 0.07, airy: true, wide: 0.7, radius: (t) => 0.9 * bell(t, 0.4, 1.6) },
  { bark: 'furrow', trunk: 0.025, limbs: 6, clumps: 34, cards: 640, card: 0.085, airy: true, wide: 0.6, radius: (t) => bell(t, 0.42, 1.7) },
  { bark: 'flaky', trunk: 0.026, limbs: 14, cards: 300, card: 0.14, wide: 0.6, radius: (t) => (1 - t) ** 0.65, tiers: 11, skirt: 5 },
  { bark: 'pine', trunk: 0.026, limbs: 6, clumps: 20, cards: 400, card: 0.08, wide: 0.6, radius: (t) => bell(t, 0.35, 1.5) },
  { bark: 'cedar', trunk: 0.034, limbs: 12, cards: 340, card: 0.13, wide: 0.6, radius: (t) => (1 - t) ** 0.5 * (0.75 + 0.25 * Math.sin(t * 19)), tiers: 7, skirt: 8 },
  // recently planted: thin stem, small airy crown with sky through it
  { bark: 'flaky', leaf: 3, trunk: 0.02, limbs: 5, clumps: 17, cards: 190, card: 0.055, wide: 0.45, radius: (t) => bell(t, 0.42, 1.65) },
  // cypress, columnar yew, thuja: a dense dark column down to the ground (w19)
  { bark: 'furrow', leaf: 6, trunk: 0.02, limbs: 0, core: 0.78, cards: 640, card: 0.062, mid: 0.151, wide: 0.3, radius: (t) => bell(t, 0.34, 1.46) },
  // the same kinds grown broad (most yews, an old thuja): a closed dark egg down to the ground, of finer boughs (w36)
  { bark: 'furrow', leaf: 8, tone: 0.68, trunk: 0.026, limbs: 0, core: 0.82, cards: 1200, card: 0.035, mid: 0.13, wide: 0.64, radius: (t) => bell(t, 0.27, 1.37) * (1 - 0.3 * t ** 3) },
].map((s, i) => ({ ...s, base: CROWN_BASE[i], leaf: s.leaf ?? i }));
export const VARIANTS = 2;
/** Crown width / height each kind's leaves are made for. */
export const WIDE = SPECIES.map((s) => s.wide);

const tileUV = (tile, u, v) => {
  const g = 0.01;
  return [((tile % ATLAS[0]) + g + u * (1 - 2 * g)) / ATLAS[0], (ATLAS[1] - 1 - Math.floor(tile / ATLAS[0]) + g + v * (1 - 2 * g)) / ATLAS[1]];
};
const OPAQUE = tileUV(ATLAS[0] * ATLAS[1] - 1, 0.5, 0.5); // wood: solid in the shadow pass

function builder() {
  const pos = [], nor = [], uv = [], col = [], leaf = [], index = [];
  const vert = (p, n, t, ao, kind, bark = [ao, ao]) => {
    pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); uv.push(t[0], t[1]); col.push(ao, bark[0], bark[1]); leaf.push(kind);
    return pos.length / 3 - 1;
  };
  const stitch = (a, b, sides) => { for (let i = 0; i < sides; i++) index.push(a[i], a[i + 1], b[i], a[i + 1], b[i + 1], b[i]); };
  /** Tapered tube along points with radii. Neighbouring segments share their ring, so joints have no slit. */
  function tube(points, radii, sides, bark, ao) {
    const dirs = points.slice(1).map((p, i) => p.clone().sub(points[i]).normalize());
    const kind = -(bark + radii[0] * 0.7);
    let along = 0, last = null;
    points.forEach((c, k) => {
      const axis = (dirs[k] || dirs[k - 1]).clone();
      if (k > 0 && k < dirs.length) axis.add(dirs[k - 1]).normalize();
      if (k > 0) along += c.distanceTo(points[k - 1]);
      const side = Math.abs(axis.x) < 0.95 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
      side.addScaledVector(axis, -side.dot(axis)).normalize();
      const other = axis.clone().cross(side), row = [];
      for (let i = 0; i <= sides; i++) {
        const th = (i / sides) * Math.PI * 2;
        const n = side.clone().multiplyScalar(Math.cos(th)).addScaledVector(other, Math.sin(th));
        row.push(vert(c.clone().addScaledVector(n, radii[k]), n, OPAQUE, ao, kind, [i / sides, along]));
      }
      if (last) stitch(last, row, sides);
      last = row;
    });
  }
  /** The stem: rings at heights ys around axis(y), radius(y, angle) with root flare and flutes, so its normals come from
   *  the surface itself. */
  function stem(ys, sides, axis, radius, bark, ao) {
    const kind = -(bark + radius(0.12, 0));
    const at = (y, th) => { const c = axis(y), r = radius(y, th); return new THREE.Vector3(c.x + Math.cos(th) * r, y, c.z - Math.sin(th) * r); };
    let last = null;
    for (const y of ys) {
      const row = [];
      for (let i = 0; i <= sides; i++) {
        const th = (i / sides) * Math.PI * 2, e = 2e-3;
        const n = at(y, th + 0.05).sub(at(y, th - 0.05)).cross(at(y + e, th).sub(at(y - e, th))).normalize();
        row.push(vert(at(y, th), n, OPAQUE, ao(y), kind, [i / sides, y]));
      }
      if (last) stitch(last, row, sides);
      last = row;
    }
  }
  function card(centre, right, up, normal, tile, ao) {
    const ids = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, w]) =>
      vert(centre.clone().addScaledVector(right, u).addScaledVector(up, w), normal, tileUV(tile, (u + 1) / 2, (w + 1) / 2), ao, 1));
    index.push(ids[0], ids[1], ids[2], ids[0], ids[2], ids[3]);
  }
  /** A closed body in the leaves' material: rings at heights ys around the stem, radius(y, angle), light(y, angle). Every face shows the dense middle of the leaf tile, turned over beside its neighbour; faces come in pairs like the leaf cards. */
  function body(ys, sides, radius, light, tile) {
    const at = (y, th) => { const r = radius(y, th); return new THREE.Vector3(Math.cos(th) * r, y, Math.sin(th) * r); }, first = index.length, e = 0.02;
    const rows = ys.map((y, j) => Array.from({ length: sides + 1 }, (_, i) => {
      const th = (i % sides) / sides * Math.PI * 2, p = at(y, th), n = at(y + e, th).sub(at(y - e, th)).cross(at(y, th + e * 4).sub(at(y, th - e * 4))).normalize();
      return vert(p, n.multiplyScalar(0.6).addScaledVector(p.clone().setY(1.4 * (y - 0.5)).normalize(), 0.4).normalize(), tileUV(tile, i % 2 ? 0.74 : 0.26, j % 2 ? 0.74 : 0.26), light(y, th), 1);
    }));
    rows.forEach((row, j) => { if (j) for (let i = 0; i < sides; i++) { const [a, b] = [rows[j - 1], row]; index.push(a[i], b[i], b[i + 1], a[i], b[i + 1], a[i + 1]); } });
    return [first, index.length];
  }
  const count = () => pos.length / 3;
  function build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('leaf', new THREE.Float32BufferAttribute(leaf, 1));
    g.setIndex(index);
    return g;
  }
  return { tube, stem, card, body, count, build };
}

const V = (x, y, z) => new THREE.Vector3(x, y, z);

function model(type, lod, variant) {
  const s = SPECIES[type];
  let seed = 97 + type * 1009 + variant * 7919;
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const b = builder(), bark = BARK[s.bark], near = lod === 0;
  const crown = 1 - s.base, centre = V(0, s.base + crown * 0.45, 0);
  const conical = !!s.tiers;
  const top = conical ? 0.97 : s.base + crown * 0.55;

  // stem: root flare with a few buttresses, a slightly fluted section, a lean and a lazy S-bend; both levels share it
  const lean = [(rnd() - 0.5) * 0.07, (rnd() - 0.5) * 0.07], sway = [(rnd() - 0.5) * 0.03, (rnd() - 0.5) * 0.03];
  const lobes = conical ? 5 : 4 + variant, turn = rnd() * 6.283, uneven = rnd() * 6.283;
  const axis = (y) => { const q = Math.max(0, y); return V(lean[0] * q ** 1.4 + sway[0] * Math.sin(q * 7), y, lean[1] * q ** 1.4 + sway[1] * Math.sin(q * 5.3)); };
  const fork = conical ? top : s.base + crown * 0.12; // the stem holds its girth up to the first limbs
  const radius = (y, th) => {
    const q = Math.max(0, y);
    const taper = conical ? (1 - Math.min(1, q / top)) ** 0.9 + 0.03
      : q < fork ? 1 - 0.3 * q / fork : 0.7 * Math.max(0, 1 - (q - fork) / (top - fork)) ** 0.8 + 0.04;
    const lobe = (0.5 + 0.5 * Math.cos(lobes * th + turn)) * (0.7 + 0.3 * Math.cos(th + uneven));
    const flare = 0.32 * Math.exp(-q / 0.03) + 0.95 * lobe * Math.exp(-q / 0.011);
    return s.trunk * taper * (1 + flare + 0.05 * Math.cos(3 * th + uneven + q * 8) + 0.03 * Math.cos(5 * th + turn - q * 13));
  };
  const woodShade = (y) => 0.95 - 0.4 * Math.min(1, Math.max(0, (y - s.base * 0.8) / 0.2));
  if (near) b.stem([-0.03, 0, 0.007, 0.016, 0.03, 0.055, 0.11, fork * 0.6, fork, (fork + top) / 2, top].sort((p, q) => p - q), 20, axis, radius, bark, woodShade);
  else b.stem([-0.03, 0.005, 0.03, fork, top], 6, axis, radius, bark, woodShade);
  const ownStem = b.count();

  let body = null;
  // leaf masses on and inside the crown shell: they make the lumpy outline, the gaps and the light and shade
  const clumps = [];
  if (s.clumps) {
    const n = s.clumps;
    for (let i = 0; i < n; i++) {
      const t = s.foot ? 0.01 + 0.88 * ((i + rnd()) / n) ** s.foot : 0.06 + 0.83 * ((i + rnd()) / n), a = i * 2.39996 + rnd();
      const R = 0.5 * s.radius(t);
      const r = R * (i % 5 === 4 ? 0.35 : 0.55 + 0.27 * rnd()) * (near ? 1 : 0.9);
      clumps.push({ c: V(Math.cos(a) * r, s.base + crown * t, Math.sin(a) * r), size: (0.13 + 0.07 * rnd()) * (type === 7 ? 1.1 : 1), t });
    }
  }
  if (near) {
    // limbs leave the trunk at staggered heights and sweep upward; they start on the stem's own axis
    const curve = (from, via, to, radii, sides, ao) => {
      const points = radii.map((_, i) => {
        const f = i / (radii.length - 1);
        return from.clone().multiplyScalar((1 - f) ** 2).addScaledVector(via, 2 * f * (1 - f)).addScaledVector(to, f * f);
      });
      b.tube(points, radii, sides, bark, ao);
    };
    for (let i = 0; i < s.limbs && !conical; i++) {
      const a = (i / s.limbs) * Math.PI * 2 + rnd() * 0.7;
      const rise = (i * 0.618) % 1;
      const t = Math.min(0.85, 0.15 + rise * 0.6 + rnd() * 0.15), r = 0.5 * s.radius(t) * (0.55 + rnd() * 0.25);
      const from = axis(s.base * (0.85 + rnd() * 0.1) + crown * rise * 0.3);
      const to = V(Math.cos(a) * r, s.base + crown * t, Math.sin(a) * r);
      // out first, then up
      const via = V(to.x * (0.6 + rnd() * 0.3), from.y + (to.y - from.y) * (0.15 + rnd() * 0.2), to.z * (0.6 + rnd() * 0.3));
      curve(from, via, to, [0.5, 0.33, 0.22, 0.13, 0.03].map((k) => k * s.trunk), 6, 0.6);
    }
    // a twig into every leaf mass: nothing floats, and the gaps show wood
    for (const k of clumps) {
      const from = axis(s.base + (k.c.y - s.base) * 0.45);
      const via = V(k.c.x * (0.4 + rnd() * 0.3), from.y + (k.c.y - from.y) * 0.3, k.c.z * (0.4 + rnd() * 0.3));
      curve(from, via, k.c, [0.2, 0.11, 0.02].map((q) => q * s.trunk), 3, 0.5);
    }
    // conifers: boughs seen from below, spreading (cedar) or drooping (spruce)
    for (let i = 0; i < s.limbs && conical; i++) {
      const t = 0.02 + 0.7 * (i + rnd() * 0.6) / s.limbs, a = i * 2.39996 + rnd(), r = 0.5 * s.radius(t) * 0.75;
      const from = axis(s.base + crown * t);
      const to = V(from.x + Math.cos(a) * r, from.y + (type === 6 ? -0.03 : 0.03), from.z + Math.sin(a) * r);
      curve(from, from.clone().lerp(to, 0.5).setY(from.y + 0.02), to, [0.34, 0.2, 0.03].map((q) => q * s.trunk * (1.1 - t)), 4, 0.5);
    }
  }

  const shade = (p, sunward) => {
    // ambient occlusion: dark deep inside and on the underside, open on the outer shell
    const h = Math.min(1, Math.max(0, (p.y - s.base) / crown));
    const rad = Math.min(1, Math.hypot(p.x, p.z) / (0.5 * s.radius(Math.min(0.98, h)) + 0.03));
    const depth = Math.max(rad, Math.abs(h - 0.45) * 1.7);
    return Math.min(1, 0.22 + 0.48 * depth * depth + 0.24 * h + 0.14 * sunward + (rnd() - 0.5) * 0.1);
  };
  const leafCard = (p, n, k, ao, up, right) => {
    right.multiplyScalar(k);
    up.multiplyScalar(k);
    // instances are taller than wide: pre-squash so leaf clusters don't stretch into streaks
    right.y *= s.wide;
    up.y *= s.wide;
    b.card(p, right, up, n, s.leaf, ao * (s.tone ?? 1));
  };
  if (conical && !near) {
    // whorl by whorl a skirt of boughs, steep enough to hide the stem from the side (w20: the flat boughs of the near model, a seventh of them, left it bare from 60 m on)
    const per = s.skirt, step = crown / s.tiers;
    for (let i = 0; i < s.tiers * per; i++) {
      const row = Math.floor(i / per), t = Math.min(0.97, (row + 0.15 + 0.5 * rnd()) / s.tiers), a = (i % per + 0.5 * (row % 2) + 0.5 * (rnd() - 0.5)) / per * 2 * Math.PI;
      const R = 0.5 * s.radius(t) * (0.88 + 0.3 * rnd()), out = V(Math.cos(a), 0, Math.sin(a));
      const drop = step * (type === 6 ? 1.35 : i % 2 ? 0.95 : 0.1);
      const right = V(-out.z, (rnd() - 0.5) * 0.25, out.x).multiplyScalar(1.25 * R * Math.tan(Math.PI / per));
      b.card(out.clone().multiplyScalar(0.52 * R).setY(s.base + crown * t), right, out.clone().multiplyScalar(0.56 * R).setY(-0.5 * drop), out.clone().multiplyScalar(0.85).setY(0.5).normalize(), s.leaf, Math.min(1, 0.62 + 0.2 * rnd() + 0.15 * t));
    }
    for (let k = 0; k < 2; k++) b.card(V(0, 0.955, 0), V(k ? 0 : 0.035, 0, k ? 0.035 : 0), V(0, 0.055, 0), V(0, 1, 0), type, 0.9);
  } else if (conical) {
    const count = s.cards;
    const size = s.card;
    for (let i = 0; i < count; i++) {
      // whorls of drooping (spruce) or flat (cedar) boughs
      let t = (i + rnd()) / count;
      t = Math.min(0.99, Math.floor(t ** 1.25 * s.tiers) / s.tiers + rnd() * 0.85 / s.tiers); // ragged whorls, not discs
      const a = i * 2.39996 + rnd() * 0.8, f = 0.2 + 0.8 * Math.sqrt(rnd());
      const R = 0.5 * s.radius(Math.min(0.99, t)) * (1 + 0.22 * Math.sin(a * 3 + t * 23 + variant));
      const out = V(Math.cos(a), 0, Math.sin(a));
      const p = out.clone().multiplyScalar(Math.max(0, R * f - size * 0.4 * (1 - 0.75 * t))).setY(s.base + crown * t);
      const n = out.clone().multiplyScalar(0.85).setY(0.5).normalize();
      const up = out.clone().setY((type === 6 ? -0.4 : 0.05) + (rnd() - 0.5) * 0.4).normalize();
      const right = V(-out.z, (rnd() - 0.5) * 0.5, out.x).normalize();
      leafCard(p, n, size * (0.75 + rnd() * 0.5) * (1 - 0.55 * t), Math.min(1, 0.45 + 0.45 * f * f + 0.15 * t), up, right);
    }
    for (let k = 0; k < 2; k++) b.card(V(0, 0.955, 0), V(k ? 0 : 0.035, 0, k ? 0.035 : 0), V(0, 0.055, 0), V(0, 1, 0), type, 0.9);
  } else if (s.core) {
    // a body of needles with humps and hollows, closed below; short boughs stand off all over it and make its ragged outline
    const lump = (y, th) => 0.55 * Math.sin(4 * th + 11 * y + uneven) * Math.sin(14 * y - th + turn) + 0.45 * Math.sin(7 * th - 17 * y + turn) * Math.sin(23 * y + 2 * th + uneven);
    const shell = (y, th) => 0.5 * s.radius((y - s.base) / crown) * s.core * (1 + 0.13 * lump(y, th)), foot = s.base + 0.04 * crown, tip = s.base + 0.982 * crown, rows = near ? 15 : 7;
    const light = (y, th) => (0.42 + 0.2 * lump(y, th) + 0.16 * (y - s.base) / crown) * (s.tone ?? 1);
    body = b.body([foot, ...Array.from({ length: rows }, (_, i) => foot + (tip - foot) * i / (rows - 1)), tip].map((y, i, Y) => y + (i === 0 ? 1e-4 : i === Y.length - 1 ? 0.008 : 0)), near ? 14 : 8, (y, th) => (y < foot + 2e-4 && y > foot || y > tip + 0.004 ? 0.012 : shell(Math.min(y, tip), th)), light, s.leaf);
    for (let i = 0, n = near ? s.cards : Math.round(s.cards / 11); i < n;) {
      const t = 0.03 + 0.95 * rnd(), a = rnd() * 6.2832; if (rnd() > s.radius(t) + 0.15) continue; i++;
      const y = s.base + crown * t, k = lump(y, a), out = V(Math.cos(a), 0, Math.sin(a)), p = out.clone().multiplyScalar(shell(Math.min(y, tip), a) + 0.004 + 0.075 * rnd() ** 2).setY(y);
      const n0 = p.clone().sub(centre).multiply(V(1, 1.4, 1)).normalize().addScaledVector(V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5), 0.7).normalize();
      const face = n0.clone().addScaledVector(V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5), 1.3).normalize(), right = V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).cross(face).normalize();
      leafCard(p, n0, near ? s.card * 1.25 * (0.7 + 0.6 * rnd()) : s.mid, Math.min(1, 0.56 + 0.2 * k + 0.28 * t + 0.12 * (rnd() - 0.5)), face.clone().cross(right), right);
    }
  } else {
    const per = near ? Math.round(s.cards / s.clumps) : 1;
    clumps.forEach((k) => {
      for (let j = 0; j < per; j++) {
        const d = V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize();
        const p = k.c.clone().addScaledVector(d, near ? k.size * (0.3 + 0.5 * rnd()) : 0);
        if (near) { p.x -= (p.x - k.c.x) * 0.2; p.z -= (p.z - k.c.z) * 0.2; }
        // shading normal: the crown as one volume, broken up by the clump it belongs to
        const n = p.clone().sub(centre);
        n.y *= 1.4;
        n.normalize().multiplyScalar(0.65).addScaledVector(d, near ? 0.55 : 0.2).add(V(0, 0.1, 0)).normalize();
        const face = n.clone().add(V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(1.5)).normalize();
        const right = V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).cross(face).normalize();
        const up = face.clone().cross(right);
        const size = near ? s.card * 1.25 * (0.75 + rnd() * 0.45) : k.size * 1.3;
        leafCard(p, n, size, shade(p, d.y), up, right);
        if (!near) leafCard(p, n, size, shade(p, d.y), up.clone().cross(right).normalize(), V(rnd() - 0.5, 0, rnd() - 0.5).normalize());
        if (!near && s.airy) leafCard(p.clone().multiplyScalar(0.8).setY(p.y + (rnd() - 0.5) * k.size), n, size, shade(p, d.y), V(0, 1, 0), V(rnd() - 0.5, 0, rnd() - 0.5).normalize());
      }
    });
  }
  const g = b.build();
  g.userData.body = body;                       // where in the index the closed body of a dense evergreen lies
  g.userData.stem = ownStem;                    // its first corners are the stem's, then boughs, twigs and leaves
  return g;
}

/** Height of the lowest leaf vertex, in tree heights. */
export function leafBottom(g) {
  const p = g.attributes.position, leaf = g.attributes.leaf;
  let y = 1;
  for (let i = 0; i < p.count; i++) if (leaf.getX(i) > 0) y = Math.min(y, p.getY(i));
  return y;
}

/** What the vertex shader needs to raise the crown (format.js `raised`): the lowest leaf, + 1 for boughs and twigs, + 2 for leaves. Those of a poplar reach the ground: some of its trunk stays. */
function setRise(g) {
  const low = Math.max(leafBottom(g), 0.08), leaf = g.attributes.leaf, rise = new Float32Array(leaf.count);
  for (let i = 0; i < leaf.count; i++) rise[i] = low + (leaf.getX(i) > 0 ? 2 : i >= g.userData.stem ? 1 : 0);
  g.setAttribute('rise', new THREE.BufferAttribute(rise, 1));
  g.userData.low = low;
  return g;
}

/** lod 0 = near, 1 = mid -> one geometry per species and variant: index = species * VARIANTS + variant. */
export const createModels = (lod) => Array.from({ length: SPECIES_COUNT * VARIANTS }, (_, i) => setRise(model(Math.floor(i / VARIANTS), lod, i % VARIANTS)));

/** Directions a crown is seen from (viewOrders). */
export const SIDES = 6;
/** Which of them the camera at local (x, z) from the stem is nearest to. */
export const sideOf = (x, z) => (Math.round(Math.atan2(z, x) / (2 * Math.PI) * SIDES) + SIDES) % SIDES;

/**
 * The triangles of a model in SIDES orders, one after the other (w19): leaves on the camera's side first, seen from a little below. Behind them
 * the graphics card finds the place taken and does not shade it. The nearest leaf wins either way: same picture.
 */
export function viewOrders(g) {
  const I = g.index.array, P = g.attributes.position.array, leaf = g.attributes.leaf.array, parts = [];
  for (let t = 0; t < I.length;) {
    const n = leaf[I[t]] > 0.5 ? 6 : 3, c = [0, 0, 0];             // a leaf card is two triangles
    for (let k = 0; k < n; k++) for (let e = 0; e < 3; e++) c[e] += P[I[t + k] * 3 + e] / n;
    parts.push({ t, n, c }); t += n;
  }
  const out = new Uint32Array(I.length * SIDES);
  for (let s = 0, o = 0; s < SIDES; s++) {
    const a = s / SIDES * 2 * Math.PI, x = Math.cos(a), z = Math.sin(a);
    for (const p of parts) p.key = p.c[0] * x + p.c[2] * z - 0.15 * p.c[1];
    parts.sort((p, q) => q.key - p.key);
    for (const p of parts) for (let k = 0; k < p.n; k++) out[o++] = I[p.t + k];
  }
  return out;
}
