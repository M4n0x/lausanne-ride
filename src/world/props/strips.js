// Walls (stone strips) and fences (posts + rails) following the terrain, triangles grouped by chunk.
import { groundStrip } from './format.js';

const CHUNK = 125;

function builder() {
  const chunks = new Map();
  let cur = null;
  const rgb = (hex) => {
    // sRGB hex -> linear (vertex colours)
    const n = parseInt(hex.slice(1), 16);
    return [16, 8, 0].map((s) => (((n >> s) & 255) / 255) ** 2.2);
  };
  return {
    at(x, z) {
      const cx = Math.floor(x / CHUNK), cz = Math.floor(z / CHUNK), k = `${cx},${cz}`;
      cur = chunks.get(k);
      if (!cur) chunks.set(k, (cur = { x: (cx + 0.5) * CHUNK, z: (cz + 0.5) * CHUNK, pos: [], col: [], nor: [], y: 0 }));
    },
    /** quad a-b-c-d counter-clockwise seen from the normal side */
    quad(a, b, c, d, n, hex, shade = 1) {
      const colour = rgb(hex).map((v) => v * shade);
      for (const p of [a, b, c, a, c, d]) { cur.pos.push(...p); cur.nor.push(...n); cur.col.push(...colour); }
      cur.y = a[1];
    },
    chunks,
  };
}

const joins = (a, b) => !!a && !!b && Math.hypot(a.bx - b.ax, a.bz - b.az) < 0.01;

const STONES = ['#b3aa97', '#a89f8d', '#bbb29e', '#9f9786'];

export function buildWalls(walls, ground) {
  const b = builder();
  walls.forEach((w, wi) => {
    const t = w.height > 2.5 ? 0.3 : 0.17; // half thickness
    const { segments } = groundStrip(w.pts, ground);
    segments.forEach(({ ax, az, ya, bx, bz, yb }, i) => {
      const len = Math.hypot(bx - ax, bz - az) || 1;
      const nx = -(bz - az) / len, nz = (bx - ax) / len;
      const h = w.height;
      const hex = STONES[(wi + (i >> 1)) % STONES.length];
      b.at(ax, az);
      const P = (x, z, s, y) => [x + nx * t * s, y, z + nz * t * s];
      b.quad(P(ax, az, 1, ya - 0.5), P(bx, bz, 1, yb - 0.5), P(bx, bz, 1, yb + h), P(ax, az, 1, ya + h), [nx, 0, nz], hex);
      b.quad(P(bx, bz, -1, yb - 0.5), P(ax, az, -1, ya - 0.5), P(ax, az, -1, ya + h), P(bx, bz, -1, yb + h), [-nx, 0, -nz], hex);
      b.quad(P(ax, az, 1, ya + h), P(bx, bz, 1, yb + h), P(bx, bz, -1, yb + h), P(ax, az, -1, ya + h), [0, 1, 0], '#c9c2b1');
      const first = !joins(segments[i - 1], segments[i]), last = !joins(segments[i], segments[i + 1]);
      for (const [end, x, z, y, s] of [[first, ax, az, ya, -1], [last, bx, bz, yb, 1]]) {
        if (!end) continue;
        const n = [(bx - ax) / len * s, 0, (bz - az) / len * s];
        b.quad(P(x, z, -s, y - 0.5), P(x, z, s, y - 0.5), P(x, z, s, y + h), P(x, z, -s, y + h), n, hex);
      }
    });
  });
  return b.chunks;
}

/** Double-sided material expected: rails are single quads, posts two crossed quads. */
export function buildFences(fences, ground) {
  const b = builder();
  const METAL = '#8b9294';
  for (const f of fences) {
    const { segments } = groundStrip(f.pts, ground);
    segments.forEach(({ ax, az, ya, bx, bz, yb }, i) => {
      const len = Math.hypot(bx - ax, bz - az) || 1;
      const ux = (bx - ax) / len, uz = (bz - az) / len, n = [-uz, 0.6, ux];
      const h = f.height;
      b.at(ax, az);
      for (const [lo, hi] of [[h - 0.08, h], [h * 0.42, h * 0.42 + 0.05]]) {
        b.quad([ax, ya + lo, az], [bx, yb + lo, bz], [bx, yb + hi, bz], [ax, ya + hi, az], n, METAL);
      }
      const posts = Math.max(1, Math.round(len / 0.6));
      for (let p = 0; p <= posts; p++) {
        if (p === posts && joins(segments[i], segments[i + 1])) break;
        const t = p / posts, x = ax + (bx - ax) * t, z = az + (bz - az) * t, y = ya + (yb - ya) * t;
        const main = p === 0 || p === posts;
        const r = main ? 0.035 : 0.011, top = y + h + (main ? 0.05 : -0.04);
        b.quad([x - ux * r, y - 0.3, z - uz * r], [x + ux * r, y - 0.3, z + uz * r], [x + ux * r, top, z + uz * r], [x - ux * r, top, z - uz * r], n, METAL);
      }
    });
  }
  return b.chunks;
}
