// Low-poly models, vertex coloured. All face -z at rotation 0, origin at ground level.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SHELTER } from './format.js';

function paint(geo, hex) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.deleteAttribute('uv');
  const c = new THREE.Color(hex), n = g.attributes.position.count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(col, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
const box = (w, h, d, x, y, z, hex) => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), hex);
const cyl = (rt, rb, h, seg, y, hex, open = false) => paint(new THREE.CylinderGeometry(rt, rb, h, seg, 1, open).translate(0, y, 0), hex);

const POST = '#35393d';

export function lampGeometry() {
  return mergeGeometries([
    cyl(0.13, 0.16, 0.9, 8, 0.45, POST),
    cyl(0.055, 0.085, 4.5, 6, 3.1, POST, true),
    box(0.07, 0.07, 0.8, 0, 5.34, -0.36, POST),
    box(0.34, 0.11, 0.56, 0, 5.32, -0.82, POST),
    box(0.24, 0.04, 0.42, 0, 5.245, -0.82, '#fff0c4'),
  ]);
}

export function benchGeometry() {
  const wood = '#9a6a3c', wood2 = '#8a5c33', parts = [];
  for (let i = 0; i < 3; i++) parts.push(box(1.8, 0.045, 0.13, 0, 0.45, -0.16 + i * 0.15, i % 2 ? wood2 : wood));
  for (let i = 0; i < 2; i++) parts.push(box(1.8, 0.13, 0.04, 0, 0.64 + i * 0.17, 0.24 + i * 0.035, i % 2 ? wood2 : wood));
  for (const x of [-0.75, 0.75]) {
    parts.push(box(0.07, 0.43, 0.42, x, 0.215, -0.01, POST));
    parts.push(box(0.07, 0.5, 0.05, x, 0.68, 0.25, POST));
  }
  return mergeGeometries(parts);
}

const STONE = '#c4bcaa', STONE_D = '#a69e8c', WATER = '#4f93a8';

/** Stone fountain, outer radius 1 (scaled in x/z per instance). */
function ringBasin(inner, rimH, seg) {
  const profile = [[1.0, -0.7], [1.0, rimH - 0.1], [1.04, rimH - 0.08], [1.04, rimH], [inner, rimH], [inner, 0.2]]
    .map(([r, y]) => new THREE.Vector2(r, y));
  // lathe normals face outward when the profile runs bottom-up
  const wall = paint(new THREE.LatheGeometry(profile, seg).toNonIndexed(), STONE);
  wall.computeVertexNormals();
  const water = paint(new THREE.CircleGeometry(inner, seg).rotateX(-Math.PI / 2).translate(0, rimH - 0.14, 0), WATER);
  return [wall, water];
}

export function fountainGeometry() {
  return mergeGeometries([
    ...ringBasin(0.8, 0.72, 12),
    cyl(0.17, 0.22, 1.7, 8, 0.85, STONE_D),
    cyl(0.27, 0.2, 0.16, 8, 1.76, STONE),
    paint(new THREE.SphereGeometry(0.15, 8, 5).translate(0, 1.96, 0), STONE_D),
    box(0.62, 0.06, 0.06, 0, 1.3, 0, '#8d7a45'),
  ]);
}

export function basinGeometry() {
  return mergeGeometries([
    ...ringBasin(0.91, 0.5, 24),
    cyl(0.07, 0.09, 0.62, 8, 0.45, STONE_D),
    cyl(0.012, 0.045, 0.9, 6, 1.2, '#dcecf0', true),
  ]);
}

export function shelterFrameGeometry() {
  const { width: w, depth: d } = SHELTER, parts = [];
  for (const x of [-w / 2, w / 2]) for (const z of [-d / 2, d / 2]) parts.push(box(0.08, 2.4, 0.08, x, 1.2, z, POST));
  parts.push(box(w + 0.3, 0.1, d + 0.3, 0, 2.45, 0, '#4a4f54'));
  parts.push(box(w, 0.06, 0.06, 0, 0.25, d / 2, POST), box(w, 0.06, 0.06, 0, 2.05, d / 2, POST));
  parts.push(box(w * 0.6, 0.06, 0.36, -w * 0.12, 0.48, d / 2 - 0.25, '#9a6a3c'));
  parts.push(box(0.09, 0.48, 0.3, -w * 0.3, 0.24, d / 2 - 0.25, POST));
  parts.push(box(0.55, 0.8, 0.04, w / 2 - 0.45, 1.3, d / 2 - 0.05, '#e9e4d8'));
  parts.push(box(0.45, 0.45, 0.05, -w / 2 - 0.02, 2.72, -d / 2, '#f2c230')); // stop sign
  return mergeGeometries(parts);
}

export function shelterGlassGeometry() {
  const { width: w, depth: d } = SHELTER;
  const pane = (pw, ry, x, z) => new THREE.PlaneGeometry(pw, 1.75).rotateY(ry).translate(x, 1.15, z);
  return mergeGeometries([pane(w, 0, 0, d / 2), pane(d, Math.PI / 2, -w / 2, 0), pane(d, Math.PI / 2, w / 2, 0)]);
}
