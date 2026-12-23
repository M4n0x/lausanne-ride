// Tree models, unit size: height 1 (y 0..1), crown radius 0.5. One indexed geometry per species and LOD with
// position, normal, uv (atlas), color (baked ambient occlusion) and leaf (1 = leaf card, 0 = wood).
import * as THREE from 'three';
import { CROWN_BASE, LIFT, SPECIES_COUNT } from './format.js';

const BARK = { plane: 9, furrow: 10, birch: 11, conifer: 12 };
const bell = (t, c, k) => Math.sqrt(Math.max(0, 1 - ((t - c) * k) ** 2));
// radius(t) = crown profile 0..1 up the crown; clumps = leaf masses, card = leaf-cluster half size
const SPECIES = [
  // quay plane: pale trunk, low-domed umbrella with a flat underside
  { bark: 'plane', trunk: 0.016, limbs: 8, clumps: 34, card: 0.085, radius: (t) => bell(t, 0.3, 1.35) },
  { bark: 'furrow', trunk: 0.019, limbs: 7, clumps: 38, card: 0.08, radius: (t) => bell(t, 0.4, 1.62) },
  { bark: 'furrow', trunk: 0.022, limbs: 7, clumps: 42, card: 0.09, radius: (t) => bell(t, 0.46, 1.75) },
  { bark: 'furrow', trunk: 0.019, limbs: 7, clumps: 34, card: 0.085, radius: (t) => bell(t, 0.48, 1.8) },
  { bark: 'birch', trunk: 0.017, limbs: 6, clumps: 24, card: 0.07, radius: (t) => 0.9 * bell(t, 0.4, 1.6) },
  { bark: 'furrow', trunk: 0.024, limbs: 6, clumps: 30, card: 0.13, radius: (t) => bell(t, 0.42, 1.7) },
  { bark: 'conifer', trunk: 0.024, limbs: 0, cards: 300, card: 0.14, radius: (t) => (1 - t) ** 0.85, tiers: 11 },
  { bark: 'conifer', trunk: 0.022, limbs: 6, clumps: 20, card: 0.085, radius: (t) => bell(t, 0.35, 1.5) },
  { bark: 'conifer', trunk: 0.026, limbs: 0, cards: 340, card: 0.13, radius: (t) => (1 - t) ** 0.5 * (0.75 + 0.25 * Math.sin(t * 19)), tiers: 7 },
  // recently planted: thin stem, small airy crown with sky through it
  { bark: 'furrow', leaf: 3, trunk: 0.018, limbs: 5, clumps: 17, card: 0.062, radius: (t) => bell(t, 0.42, 1.65) },
].map((s, i) => ({ ...s, base: CROWN_BASE[i], leaf: s.leaf ?? i }));
export const VARIANTS = 2;

const tileUV = (tile, u, v) => {
  const g = tile >= BARK.plane ? 0.04 : 0.01;
  return [(tile % 4 + g + u * (1 - 2 * g)) / 4, (3 - Math.floor(tile / 4) + g + v * (1 - 2 * g)) / 4];
};

function builder() {
  const pos = [], nor = [], uv = [], col = [], leaf = [], index = [];
  const vert = (p, n, t, ao, isLeaf) => {
    pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); uv.push(t[0], t[1]); col.push(ao, ao, ao); leaf.push(isLeaf);
    return pos.length / 3 - 1;
  };
  /** Tapered tube along points with radii; the bark tile repeats (mirrored) about every `tile` units.
   *  Neighbouring segments share their ring, so joints have no slit, and the bark keeps one scale along the tube. */
  function tube(points, radii, sides, bark, ao, tile = Infinity) {
    const dirs = points.slice(1).map((p, i) => p.clone().sub(points[i]).normalize());
    const lengths = points.slice(1).map((p, i) => p.distanceTo(points[i]));
    const period = Number.isFinite(tile) ? tile : lengths.reduce((a, l) => a + l, 0);
    const ring = (k, f, d) => { // at fraction f of segment k, d = distance along the tube
      const axis = dirs[k].clone();
      if (f === 0 && k > 0) axis.add(dirs[k - 1]).normalize();
      if (f === 1 && k + 1 < dirs.length) axis.add(dirs[k + 1]).normalize();
      const side = new THREE.Vector3(1, 0, 0).addScaledVector(axis, -axis.x).normalize();
      const other = axis.clone().cross(side);
      const c = points[k].clone().lerp(points[k + 1], f), r = radii[k] + (radii[k + 1] - radii[k]) * f;
      const m = (d / period) % 2, tv = m > 1 ? 2 - m : m;
      const row = [];
      for (let i = 0; i <= sides; i++) {
        const th = (i / sides) * Math.PI * 2;
        const n = side.clone().multiplyScalar(Math.cos(th)).addScaledVector(other, Math.sin(th));
        row.push(vert(c.clone().addScaledVector(n, r), n, tileUV(bark, 1 - Math.abs(2 * i / sides - 1), tv), ao, 0));
      }
      return row;
    };
    let d = 0, last = ring(0, 0, 0);
    for (let k = 0; k < dirs.length; k++) {
      const end = d + lengths[k];
      while (true) {
        const turn = (Math.floor(d / period + 1e-6) + 1) * period; // where the mirrored tile turns around
        const stop = Math.min(turn, end), f = stop >= end - 1e-9 ? 1 : (stop - (end - lengths[k])) / lengths[k];
        const next = ring(k, f, stop);
        for (let i = 0; i < sides; i++) index.push(last[i], last[i + 1], next[i], last[i + 1], next[i + 1], next[i]);
        last = next;
        d = stop;
        if (f === 1) break;
      }
      d = end;
    }
  }
  function card(centre, right, up, normal, tile, ao) {
    const ids = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, w]) =>
      vert(centre.clone().addScaledVector(right, u).addScaledVector(up, w), normal, tileUV(tile, (u + 1) / 2, (w + 1) / 2), ao, 1));
    index.push(ids[0], ids[1], ids[2], ids[0], ids[2], ids[3]);
  }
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
  return { tube, card, build };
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
  const bend = () => V((rnd() - 0.5) * 0.05, 0, (rnd() - 0.5) * 0.05);

  // trunk: flared foot, slight bends; one bark tile is about a tenth of the tree (~1.2 m)
  const mid = bend().setY(s.base * 0.9 + 0.04), end = bend().setY(top);
  if (near) b.tube([V(0, -0.02, 0), V(0, 0.035, 0), mid, end], [s.trunk * 1.55, s.trunk, s.trunk * 0.6, s.trunk * 0.04], 10, bark, 0.9, 0.11);
  else b.tube([V(0, -0.02, 0), mid, end], [s.trunk * 1.1, s.trunk * 0.8, s.trunk * 0.04], 5, bark, 0.8, 0.2);

  // leaf masses on and inside the crown shell: they make the lumpy outline, the gaps and the light and shade
  const clumps = [];
  if (!conical) {
    const n = s.clumps;
    for (let i = 0; i < n; i++) {
      const t = 0.06 + 0.83 * ((i + rnd()) / n), a = i * 2.39996 + rnd();
      const R = 0.5 * s.radius(t);
      const r = R * (i % 5 === 4 ? 0.35 : 0.55 + 0.27 * rnd()) * (near ? 1 : 0.9);
      clumps.push({ c: V(Math.cos(a) * r, s.base + crown * t, Math.sin(a) * r), size: (0.13 + 0.07 * rnd()) * (type === 7 ? 1.1 : 1), t });
    }
  }
  if (near) {
    // limbs leave the trunk at staggered heights and sweep upward; even side counts keep the mirrored bark whole
    const curve = (from, via, to, radii, sides, ao, tile) => {
      const points = radii.map((_, i) => {
        const f = i / (radii.length - 1);
        return from.clone().multiplyScalar((1 - f) ** 2).addScaledVector(via, 2 * f * (1 - f)).addScaledVector(to, f * f);
      });
      b.tube(points, radii, sides, bark, ao, tile);
    };
    for (let i = 0; i < s.limbs; i++) {
      const a = (i / s.limbs) * Math.PI * 2 + rnd() * 0.7;
      const rise = (i * 0.618) % 1;
      const t = Math.min(0.85, 0.15 + rise * 0.6 + rnd() * 0.15), r = 0.5 * s.radius(t) * (0.55 + rnd() * 0.25);
      const from = V(0, s.base * (0.85 + rnd() * 0.1) + crown * rise * 0.3, 0);
      const to = V(Math.cos(a) * r, s.base + crown * t, Math.sin(a) * r);
      // out first, then up
      const via = V(to.x * (0.6 + rnd() * 0.3), from.y + (to.y - from.y) * (0.15 + rnd() * 0.2), to.z * (0.6 + rnd() * 0.3));
      curve(from, via, to, [0.46, 0.31, 0.21, 0.12, 0.02].map((k) => k * s.trunk), 6, 0.55, 0.12);
    }
    // a twig into every leaf mass: nothing floats, and the gaps show wood
    for (const k of clumps) {
      const from = V(0, s.base + (k.c.y - s.base) * 0.45, 0);
      const via = V(k.c.x * (0.4 + rnd() * 0.3), from.y + (k.c.y - from.y) * 0.3, k.c.z * (0.4 + rnd() * 0.3));
      curve(from, via, k.c, [0.2, 0.11, 0.02].map((q) => q * s.trunk), 4, 0.5, 0.2);
    }
  }

  const shade = (p, sunward) => {
    // ambient occlusion: dark deep inside and on the underside, open on the outer shell
    const h = Math.min(1, Math.max(0, (p.y - s.base) / crown));
    const rad = Math.min(1, Math.hypot(p.x, p.z) / (0.5 * s.radius(Math.min(0.98, h)) + 0.03));
    const depth = Math.max(rad, Math.abs(h - 0.45) * 1.7);
    return Math.min(1, 0.45 + 0.36 * depth * depth + 0.16 * h + 0.1 * sunward + (rnd() - 0.5) * 0.1);
  };
  const leafCard = (p, n, k, ao, up, right) => {
    right.multiplyScalar(k);
    up.multiplyScalar(k);
    // instances are about 0.75 as wide as tall: pre-squash so leaf clusters don't stretch into streaks
    right.y *= 0.75;
    up.y *= 0.75;
    b.card(p, right, up, n, s.leaf, ao);
  };

  if (conical) {
    const count = near ? s.cards : Math.round(s.cards / 7);
    const size = s.card * (near ? 1 : 2.2);
    for (let i = 0; i < count; i++) {
      // whorls of drooping (spruce) or flat (cedar) boughs
      let t = (i + rnd()) / count;
      t = Math.min(0.99, Math.floor(t ** 1.25 * s.tiers) / s.tiers + rnd() * 0.85 / s.tiers); // ragged whorls, not discs
      const a = i * 2.39996 + rnd() * 0.8, f = 0.2 + 0.8 * Math.sqrt(rnd());
      const R = 0.5 * s.radius(Math.min(0.99, t)) * (1 + 0.22 * Math.sin(a * 3 + t * 23 + variant));
      const out = V(Math.cos(a), 0, Math.sin(a));
      const p = out.clone().multiplyScalar(Math.max(0, R * f - size * 0.4)).setY(s.base + crown * t);
      const n = out.clone().multiplyScalar(0.85).setY(0.5).normalize();
      const up = out.clone().setY((type === 6 ? -0.4 : 0.05) + (rnd() - 0.5) * 0.4).normalize();
      const right = V(-out.z, (rnd() - 0.5) * 0.5, out.x).normalize();
      leafCard(p, n, size * (0.75 + rnd() * 0.5) * (1 - 0.55 * t), Math.min(1, 0.45 + 0.45 * f * f + 0.15 * t), up, right);
    }
    for (let k = 0; k < 2; k++) b.card(V(0, 0.955, 0), V(k ? 0 : 0.035, 0, k ? 0.035 : 0), V(0, 0.055, 0), V(0, 1, 0), type, 0.9);
  } else {
    const per = near ? (type === 9 ? 9 : Math.round(330 / s.clumps)) : 1;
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
        const size = near ? s.card * (0.75 + rnd() * 0.45) : k.size * 1.15;
        leafCard(p, n, size, shade(p, d.y), up, right);
        if (!near) leafCard(p, n, size, shade(p, d.y), up.clone().cross(right).normalize(), V(rnd() - 0.5, 0, rnd() - 0.5).normalize());
      }
    });
  }
  return b.build();
}

/** Height of the lowest leaf vertex, in tree heights. */
export function leafBottom(g) {
  const p = g.attributes.position, leaf = g.attributes.leaf;
  let y = 1;
  for (let i = 0; i < p.count; i++) if (leaf.getX(i)) y = Math.min(y, p.getY(i));
  return y;
}

/** Stretch the stem and squeeze the crown so that no leaf sits below `base`. */
function raise(g, base) {
  const p = g.attributes.position, leaf = g.attributes.leaf, lowest = leafBottom(g);
  if (lowest >= base) return g;
  const low = Math.max(lowest, 0.08); // poplar boughs reach the ground: the foot of the trunk must stay there
  g.computeBoundingBox();
  const top = g.boundingBox.max.y;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    if (y > low) p.setY(i, base + (y - low) * (top - base) / (top - low));
    else if (leaf.getX(i)) p.setY(i, base);
    else if (y > 0) p.setY(i, y * base / low);
  }
  return g;
}

/** lod 0 = near, 1 = mid → one geometry per species and variant: index = species * VARIANTS + variant, then the same again per lift level. */
export const createModels = (lod) =>
  LIFT.flatMap((base) => Array.from({ length: SPECIES_COUNT * VARIANTS }, (_, i) => {
    const g = model(Math.floor(i / VARIANTS), lod, i % VARIANTS);
    return base ? raise(g, base) : g;
  }));
