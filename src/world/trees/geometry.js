// Low-poly archetypes, unit height (y 0..1), base at origin. Attributes: position, normal, color, crown.
import * as THREE from 'three';

const TRUNK = new THREE.Color('#6b5340');
const PLANE_TRUNK = new THREE.Color('#9a907a');

function builder() {
  const pos = [], nor = [], col = [], crown = [];
  /** Append a primitive; `centre` rounds the facet normals, `shade(y)` gives vertex brightness. */
  function add(geo, { color = null, centre = null, radial = false, shade = () => 1 } = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.computeVertexNormals();
    const p = g.attributes.position, n = g.attributes.normal;
    const v = new THREE.Vector3(), f = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      f.fromBufferAttribute(n, i);
      if (centre) f.multiplyScalar(0.7).add(v.clone().sub(centre).normalize()).normalize();
      if (radial) f.set(v.x, 0, v.z).normalize();
      pos.push(v.x, v.y, v.z);
      nor.push(f.x, f.y, f.z);
      if (color) col.push(color.r, color.g, color.b);
      else { const s = shade(v.y); col.push(s, s, s); }
      crown.push(color ? 0 : 1);
    }
  }
  function build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('crown', new THREE.Float32BufferAttribute(crown, 1));
    return g;
  }
  return { add, build };
}

const gradient = (y0, y1) => (y) => 0.74 + 0.22 * Math.min(1, Math.max(0, (y - y0) / (y1 - y0)));

/** Tapered round trunk with smooth radial normals; `flare` widens the foot (near LOD). */
function trunk(b, r, top, sides, color, flare = sides >= 6) {
  const rings = flare ? [[-0.02, r * 1.7], [0.045, r], [top, r * 0.6]] : [[-0.02, r * 1.15], [top, r * 0.65]];
  const g = new THREE.LatheGeometry(rings.map(([y, x]) => new THREE.Vector2(x, y)), sides);
  b.add(g, { color, radial: true });
}

/** Clustered blob crown. blobs: [x, y, z, rx, ry] */
function blobs(b, list, detail, shade, centre) {
  list.forEach(([x, y, z, rx, ry], i) => {
    const g = new THREE.IcosahedronGeometry(1, detail);
    g.rotateY(i * 1.7);
    g.rotateX(i * 0.9);
    g.scale(rx, ry, rx);
    g.translate(x, y, z);
    b.add(g, { shade, centre: centre ?? new THREE.Vector3(x, y - 0.05, z) });
  });
}

function conifer(b, tiers, sides) {
  for (let i = 0; i < tiers; i++) {
    const t = i / tiers;
    const h = (0.88 / tiers) * 1.75, y = 0.12 + t * 0.88;
    const r = 0.25 * (1 - t * 0.68);
    const g = new THREE.ConeGeometry(r, Math.min(h, 1 - y), sides, 1, true);
    g.rotateY(i * 0.6);
    g.translate(0, y + Math.min(h, 1 - y) / 2, 0);
    b.add(g, { shade: (yy) => 0.55 + 0.45 * yy + (yy - y < 0.02 ? -0.08 : 0.04) });
  }
}

function solid(b, rx, ry, cy, sides, shade) {
  const g = new THREE.SphereGeometry(1, sides, 2); // bipyramid: 2 × sides triangles
  g.scale(rx, ry, rx);
  g.translate(0, cy, 0);
  b.add(g, { shade, centre: new THREE.Vector3(0, cy, 0) });
}

/** lod 0 = near, 1 = mid, 2 = far. Returns one geometry per TYPE; null = reuse ROUND at that LOD. */
export function createArchetypes(lod) {
  const out = [];
  { // round deciduous (plane, chestnut)
    const b = builder(), shade = gradient(0.3, 0.95);
    if (lod === 0) {
      trunk(b, 0.03, 0.55, 8, TRUNK);
      blobs(b, [[0, 0.68, 0, 0.3, 0.27]], 1, shade);
      blobs(b, [[0.21, 0.56, 0.05, 0.2, 0.17], [-0.19, 0.6, 0.11, 0.21, 0.18], [-0.04, 0.55, -0.22, 0.2, 0.17],
        [0.08, 0.84, -0.05, 0.18, 0.16], [-0.12, 0.79, -0.08, 0.17, 0.15], [0.12, 0.67, 0.2, 0.19, 0.17]], 0, shade);
    } else if (lod === 1) {
      trunk(b, 0.03, 0.45, 5, TRUNK);
      blobs(b, [[0, 0.66, 0, 0.34, 0.3], [0.18, 0.57, 0.08, 0.22, 0.19], [-0.14, 0.77, -0.08, 0.22, 0.2]], 0, shade);
    } else solid(b, 0.4, 0.36, 0.6, 5, shade);
    out.push(b.build());
  }
  { // conifer
    const b = builder();
    if (lod === 0) { trunk(b, 0.028, 0.25, 7, TRUNK); conifer(b, 5, 9); }
    else if (lod === 1) conifer(b, 3, 6);
    else { const g = new THREE.ConeGeometry(0.23, 0.95, 5, 1, true); g.translate(0, 0.525, 0); b.add(g, { shade: (y) => 0.6 + 0.45 * y }); }
    out.push(b.build());
  }
  { // columnar poplar
    const b = builder(), shade = gradient(0.15, 0.98);
    if (lod === 0) {
      trunk(b, 0.024, 0.25, 7, TRUNK);
      blobs(b, [[0, 0.52, 0, 0.14, 0.34]], 1, shade);
      blobs(b, [[0.05, 0.34, 0.04, 0.11, 0.18], [-0.05, 0.66, -0.03, 0.11, 0.2], [0.01, 0.83, 0.01, 0.075, 0.17]], 0, shade);
    } else if (lod === 1) blobs(b, [[0, 0.46, 0, 0.14, 0.34], [0, 0.74, 0, 0.1, 0.26]], 0, shade);
    else solid(b, 0.15, 0.47, 0.52, 4, shade);
    out.push(b.build());
  }
  { // small ornamental
    const b = builder(), shade = gradient(0.35, 1);
    if (lod === 0) {
      trunk(b, 0.028, 0.5, 7, TRUNK);
      blobs(b, [[0, 0.7, 0, 0.3, 0.28], [0.2, 0.6, 0.06, 0.2, 0.18], [-0.18, 0.66, -0.1, 0.22, 0.2], [-0.04, 0.6, 0.2, 0.19, 0.17]], 0, shade);
    } else if (lod === 1) {
      trunk(b, 0.028, 0.5, 5, TRUNK);
      blobs(b, [[-0.05, 0.66, 0, 0.32, 0.27], [0.14, 0.76, 0.06, 0.22, 0.2]], 0, shade);
    } else solid(b, 0.38, 0.32, 0.62, 4, shade);
    out.push(b.build());
  }
  { // plane tree: broad, flat-topped crown on a pale, forked trunk (quays, avenues)
    const b = builder(), shade = gradient(0.5, 0.95);
    if (lod === 0) {
      trunk(b, 0.034, 0.64, 8, PLANE_TRUNK);
      blobs(b, [[0, 0.76, 0, 0.36, 0.17], [0.3, 0.72, 0.06, 0.24, 0.13], [-0.28, 0.74, 0.12, 0.25, 0.14], [-0.06, 0.73, -0.3, 0.25, 0.13],
        [0.08, 0.74, 0.3, 0.23, 0.13], [0.17, 0.86, -0.12, 0.23, 0.11], [-0.17, 0.87, -0.02, 0.24, 0.11]], 0, shade);
    } else if (lod === 1) {
      trunk(b, 0.034, 0.64, 5, PLANE_TRUNK);
      blobs(b, [[0, 0.77, 0, 0.42, 0.18], [0.22, 0.73, 0.12, 0.28, 0.14], [-0.2, 0.82, -0.12, 0.3, 0.13]], 0, shade);
    }
    out.push(lod < 2 ? b.build() : null);
  }
  { // lime: dense egg-shaped crown
    const b = builder(), shade = gradient(0.3, 0.95);
    if (lod === 0) {
      trunk(b, 0.028, 0.4, 8, TRUNK);
      blobs(b, [[0, 0.63, 0, 0.27, 0.34]], 1, shade);
      blobs(b, [[0.1, 0.47, 0.08, 0.18, 0.15], [-0.13, 0.52, -0.06, 0.18, 0.17], [0.02, 0.86, 0.01, 0.14, 0.14]], 0, shade);
    }
    out.push(lod === 0 ? b.build() : null);
  }
  return out;
}
