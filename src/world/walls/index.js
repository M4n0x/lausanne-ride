// Retaining walls (Wave 9): OSM barrier=retaining_wall, way-edge banks and drops found in the heightfield,
// road tunnel portals (pipeline/walls/build.py). Owner: walls (ground agent).
// Geometry per wall: a vertical face on the low side from the buried foot to the coping, a coping slab
// (lip, top, back lip) and a back face buried in the high ground; end caps. Terrain stage 12
// (pipeline/terrain/condition_corridors.py) makes the ground step at the wall line.
// Two merged meshes = 2 draw calls: stone ashlar (old town, OSM walls, paths, stairs; tinted molasse or
// limestone per wall) and grey concrete (road walls, portals). World-space UVs, vertex colours for the
// per-wall tone, a damp darker foot and the dark portal openings.
import { parseWalls, WALLS_FILE, THICK, COPING } from './format.js';
import { loadPbrSet } from '../../core/pbr.js';

const TILE_STONE = 1.6, TILE_CONC = 2.5; // m per texture repeat

function hash(n) { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }

/** Build {position, normal, uv, color, index} arrays for a list of walls. */
export function buildWallArrays(walls) {
  const P = [], N = [], U = [], C = [], I = [];
  let v = 0;
  let tint = [1, 1, 1];
  const quad = (a, b, c, d, n, uv, col) => { // a,b,c,d counter-clockwise seen from n
    for (const [p, t, k] of [[a, uv[0], col[0]], [b, uv[1], col[1]], [c, uv[2], col[2]], [d, uv[3], col[3]]]) {
      P.push(p[0], p[1], p[2]); N.push(n[0], n[1], n[2]); U.push(t[0], t[1]); C.push(k * tint[0], k * tint[1], k * tint[2]);
    }
    I.push(v, v + 1, v + 2, v, v + 2, v + 3); v += 4;
  };
  walls.forEach((w, wi) => {
    // stone: between grey-green molasse and grey-beige limestone, darker than the raw scan; concrete: grey
    const h = hash(wi + w.pts[0].x * 0.13), h2 = hash(wi * 3.1 + w.pts[0].z * 0.07);
    const tone = w.mat === 1 ? 0.5 + 0.12 * h : 0.44 + 0.14 * h;
    tint = w.mat === 1 ? [1, 1, 0.98] : (h2 < 0.55 ? [0.92, 0.97, 0.9] : [1.04, 1.0, 0.9]);
    const tile = w.mat === 1 ? TILE_CONC : TILE_STONE;
    const T = w.kind === 'portal' ? 0.8 : THICK;
    let s0 = 0;
    for (let k = 0; k + 1 < w.pts.length; k++) {
      const a = w.pts[k], b = w.pts[k + 1];
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      const s1 = s0 + len;
      const ua = s0 / tile, ub = s1 / tile;
      const foot = (yb, y) => tone * (0.72 + 0.28 * Math.min(1, Math.max(0, (y - yb) / 1.2)));
      const n = [(a.nx + b.nx) / 2, 0, (a.nz + b.nz) / 2];
      const nl = Math.hypot(n[0], n[2]) || 1; n[0] /= nl; n[2] /= nl;
      const at = (p, off, y) => [p.x + p.nx * off, y, p.z + p.nz * off];
      // front face (seen from the low side: +n). Points ordered so the winding faces +n for side ±1.
      const fl = w.side > 0 ? [a, b] : [b, a], ul = w.side > 0 ? [ua, ub] : [ub, ua];
      const [p, q] = fl, [up, uq] = ul;
      const cp = p.yt - COPING, cq = q.yt - COPING;
      quad(at(p, 0, p.yb), at(q, 0, q.yb), at(q, 0, cq), at(p, 0, cp), n,
        [[up, p.yb / tile], [uq, q.yb / tile], [uq, cq / tile], [up, cp / tile]],
        [foot(p.yb, p.yb), foot(q.yb, q.yb), foot(q.yb, cq), foot(p.yb, cp)]);
      // coping lip (front), top, back lip
      const o1 = 0.06, o2 = -(T + 0.06);
      const ct = tone * 1.06;
      quad(at(p, o1, cp), at(q, o1, cq), at(q, o1, q.yt), at(p, o1, p.yt), n,
        [[up, cp / tile], [uq, cq / tile], [uq, q.yt / tile], [up, p.yt / tile]], [ct, ct, ct, ct]);
      quad(at(p, o1, p.yt), at(q, o1, q.yt), at(q, o2, q.yt), at(p, o2, p.yt), [0, 1, 0],
        [[up, 0], [uq, 0], [uq, (T + 0.12) / tile], [up, (T + 0.12) / tile]], [ct, ct, ct, ct]);
      const m = [-n[0], 0, -n[2]];
      quad(at(q, o2, cq), at(p, o2, cp), at(p, o2, p.yt), at(q, o2, q.yt), m,
        [[uq, cq / tile], [up, cp / tile], [up, p.yt / tile], [uq, q.yt / tile]], [ct, ct, ct, ct]);
      // back face, buried ~1 m into the high ground (or down to the way behind a parapet)
      const bp = cp - 1.3, bq = cq - 1.3;
      quad(at(q, -T, bq), at(p, -T, bp), at(p, -T, cp), at(q, -T, cq), m,
        [[uq, bq / tile], [up, bp / tile], [up, cp / tile], [uq, cq / tile]], [tone, tone, tone, tone]);
      s0 = s1;
    }
    // end caps
    const ends = [[w.pts[0], w.pts[1]], [w.pts[w.pts.length - 1], w.pts[w.pts.length - 2]]];
    for (const [e, o] of ends) {
      const dx = e.x - o.x, dz = e.z - o.z, L = Math.hypot(dx, dz) || 1;
      const d = [dx / L, 0, dz / L]; // outward along the wall
      // corners: front (off 0.06) and back (-(T+0.06)); winding seen from +d
      const f = [e.x + e.nx * 0.06, e.z + e.nz * 0.06], bk = [e.x - e.nx * (T + 0.06), e.z - e.nz * (T + 0.06)];
      // right of +d is (-dz, dx); choose order so the quad faces +d
      const rx = -d[2], rz = d[0];
      const fr = (f[0] - e.x) * rx + (f[1] - e.z) * rz > 0;
      const [r, l] = fr ? [bk, f] : [f, bk]; // f on the +(rx, rz) side = the viewer's left
      const yb = e.yb, yt = e.yt, c0 = tone * 0.9;
      quad([l[0], yb, l[1]], [r[0], yb, r[1]], [r[0], yt, r[1]], [l[0], yt, l[1]], d,
        [[0, yb / tile], [(T + 0.12) / tile, yb / tile], [(T + 0.12) / tile, yt / tile], [0, yt / tile]], [c0, c0, c0, c0]);
    }
    // portal opening: a dark arch-topped panel 3 cm proud of the face
    if (w.kind === 'portal' && w.open) {
      const [ow, oh] = w.open, a = w.pts[0], b = w.pts[w.pts.length - 1];
      const cx = (a.x + b.x) / 2 + a.nx * 0.03, cz = (a.z + b.z) / 2 + a.nz * 0.03, y0 = a.yb + 0.6;
      const tx = (b.x - a.x), tz = (b.z - a.z), tl = Math.hypot(tx, tz) || 1;
      const ux = tx / tl, uz = tz / tl, h = ow / 2;
      const n = [a.nx, 0, a.nz];
      const seg = 8, dark = 0.035;
      for (let k = 0; k < seg; k++) { // vertical strips, top follows a flat arch
        const t0 = -1 + (2 * k) / seg, t1 = -1 + (2 * (k + 1)) / seg;
        const top = (t) => y0 + oh - 0.6 * oh * 0.25 * t * t;
        const p0 = [cx + ux * h * t0, cz + uz * h * t0], p1 = [cx + ux * h * t1, cz + uz * h * t1];
        const [L, R] = w.side > 0 ? [p0, p1] : [p1, p0];
        const [tL, tR] = w.side > 0 ? [t0, t1] : [t1, t0];
        quad([L[0], y0, L[1]], [R[0], y0, R[1]], [R[0], top(tR), R[1]], [L[0], top(tL), L[1]], n,
          [[0, 0], [0, 0], [0, 0], [0, 0]], [dark, dark, dark, dark]);
      }
    }
  });
  return { position: new Float32Array(P), normal: new Float32Array(N), uv: new Float32Array(U), color: new Float32Array(C), index: v > 65535 ? new Uint32Array(I) : new Uint16Array(I) };
}

export default {
  name: 'walls',
  async load(ctx) {
    const { THREE, scene } = ctx;
    const root = new THREE.Group();
    root.name = 'layer:walls';
    scene.add(root);
    let walls = [];
    try {
      walls = parseWalls(await ctx.assets.loadJSON(WALLS_FILE));
    } catch (err) {
      console.warn('[walls] no data', err);
    }
    const shadows = ctx.quality?.shadows !== false;
    const meshes = [];
    const make = (list, color, rough, setName) => {
      if (!list.length) return null;
      const a = buildWallArrays(list);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(a.position, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(a.normal, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(a.uv, 2));
      g.setAttribute('color', new THREE.BufferAttribute(a.color, 3));
      g.setIndex(new THREE.BufferAttribute(a.index, 1));
      g.computeBoundingSphere(); g.computeBoundingBox();
      const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, vertexColors: true });
      const mesh = new THREE.Mesh(g, m);
      mesh.name = `walls:${setName}`;
      mesh.castShadow = shadows; mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      root.add(mesh);
      meshes.push(mesh);
      // CC0 maps after `ready` (flat colour until then)
      setTimeout(() => loadPbrSet(ctx, setName).then((set) => {
        if (!set) return;
        const maps = { ...set.maps };
        delete maps.aoMap; delete maps.metalnessMap; // no uv1; metalness stays 0
        Object.assign(m, maps);
        m.color.set(0xffffff);
        m.needsUpdate = true;
      }).catch(() => {}), 3000);
      return mesh;
    };
    make(walls.filter((w) => w.mat !== 1), 0x7f7c70, 0.92, 'hero-stfrancois-ashlar');
    make(walls.filter((w) => w.mat === 1), 0x8a8984, 0.9, 'props-limestone');
    const tris = meshes.reduce((s, m) => s + m.geometry.index.count / 3, 0);
    return {
      root, count: walls.length, triangles: tris,
      update() {},
      dispose() {
        scene.remove(root);
        for (const m of meshes) { m.geometry.dispose(); m.material.dispose(); }
      },
    };
  },
};
