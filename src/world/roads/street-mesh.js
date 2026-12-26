// Roads: from the data to merged vertex arrays, without three.js: runs in street-worker.js, on the main thread where there is
// no worker, and in the tests. Owner: roads agent.
import { buildRoads, decodeAreas } from './build.js';
import { paleness, surfaceOf, toneOf } from './pavement.js';

// rmat = kind: 0 asphalt, 1 sidewalk (concrete pavers), 2 gravel, 3 setts, 4 granite steps, 5 wood,
// 6 granite curb, 7 markings (paint over asphalt), 8 bridge structure (vertex colour + stone detail, no bias)
// 9 ashlar (bridge stone), 10 concrete (bridge), 11 painted steel, 12 cast-iron balustrade (own mesh: discard),
// 13 stone slabs (squares: procedural courses, granite grain; info.x = course direction; + 10: pavers between bands, Place de la Riponne)
export const KIND = { asphalt: 0, sidewalk: 1, gravel: 2, pavers: 3, steps: 4, wood: 5, curb: 6, markings: 7, structure: 8,
  ashlar: 9, concrete: 10, steel: 11, iron: 12, slabs: 13, treads: 4, rails: 11 };
// 15 asphalt of a pavement or path (no wheels on it: finer, with trenches, covers, hairlines). A tag < 0 (pavement.js) says it, whatever the group.
export const WALK = 15, WALKS = [KIND.sidewalk, WALK, KIND.pavers, KIND.gravel];
const ORDER = ['structure', 'ashlar', 'concrete', 'steel', 'treads', 'asphalt', 'sidewalk', 'gravel', 'pavers', 'slabs', 'wood', 'steps', 'curb', 'markings'];
const DETAIL = new Set(['steps', 'curb', 'markings']);
// bridge bodies are one mesh of their own that casts shadows (QA w9 stfrancois-15: car shadows fell through
// the Bessières deck onto the arch); the ground tiles only receive
const STRUCT = ['structure', 'ashlar', 'concrete', 'steel', 'treads'];   // (treads: no ground under them to win against)
// railings of the stairs: bars of 2 to 5 cm, a mesh of their own that casts into the near shadow maps only and is not drawn from afar (w19)
const RAILS = ['rails'];
const GROUND_ORDER = ORDER.filter((g) => !STRUCT.includes(g));
const TILES_X = 3, TILES_Z = 4, X0 = -1250, Z0 = -1500;
const BODY = [3, 3];           // bridges and stairs: tiles of 830 × 1000 m (w19: one mesh, 260,000 triangles, went through every pass of every frame)

/** All groups -> TILES_X × TILES_Z tiles, each one vertex set, index = base groups then detail groups. */
export async function mergeTiles(geos, yieldFn, order = GROUND_ORDER, [nx, nz] = [TILES_X, TILES_Z]) {
  const nTiles = nx * nz, cell = (v, n) => Math.max(0, Math.min(n - 1, Math.floor(v)));
  const tileOf = (x, z) => cell((z - Z0) / 3000 * nz, nz) * nx + cell((x - X0) / 2500 * nx, nx);
  const per = order.map((g) => {
    const a = geos[g].arrays();
    const nt = a.index.length / 3, p = a.position, tiles = new Int32Array(nt), counts = new Int32Array(nTiles);
    for (let t = 0; t < nt; t++) {
      const i0 = a.index[3 * t], i1 = a.index[3 * t + 1], i2 = a.index[3 * t + 2];
      const k = tileOf((p[3 * i0] + p[3 * i1] + p[3 * i2]) / 3, (p[3 * i0 + 2] + p[3 * i1 + 2] + p[3 * i2 + 2]) / 3);
      tiles[t] = k; counts[k]++;
    }
    return { g, a, tiles, counts, remap: new Int32Array(a.position.length / 3) };
  });
  const out = [];
  for (let tile = 0; tile < nTiles; tile++) {
    await yieldFn(); // ≈ 10 ms per tile: keeps the main thread responsive where there is no worker
    let nv = 0, ni = 0;
    for (const q of per) {
      if (!q.counts[tile]) continue;
      q.remap.fill(-1);
      for (let t = 0; t < q.tiles.length; t++) if (q.tiles[t] === tile) {
        for (let c = 0; c < 3; c++) { const v = q.a.index[3 * t + c]; if (q.remap[v] < 0) q.remap[v] = nv++; }
      }
      q.tileRemap = q.remap.slice();
      ni += q.counts[tile] * 3;
    }
    if (!ni) { out.push(null); continue; }
    const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), info = new Float32Array(nv * 4);
    const lvl = new Float32Array(nv), rmat = new Float32Array(nv), col = new Float32Array(nv * 3);
    const index = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    let k = 0, baseCount = 0;
    for (const q of per) {
      if (!q.counts[tile]) continue;
      const a = q.a, rm = q.tileRemap, kind = KIND[q.g];
      for (let v = 0; v < rm.length; v++) {
        const r = rm[v];
        if (r < 0) continue;
        for (let c = 0; c < 3; c++) {
          pos[3 * r + c] = a.position[3 * v + c]; nrm[3 * r + c] = a.normal[3 * v + c];
          // asphalt: metres along the way, metres left, laneCode
          // slabs: the stone's albedo, 0 = not measured
          // pavements: metres along, metres left, paleness (0 = not measured)
          if (a.tags?.[v] < 0) { col[3 * r + c] = c < 2 ? a.uv[2 * v + c] : paleness(toneOf(a.tags[v])); continue; }
          col[3 * r + c] = a.color ? a.color[3 * v + c] : kind === KIND.slabs ? (c < 2 ? a.uv[2 * v + c] : a.tags[v]) : kind !== KIND.asphalt ? (kind < KIND.steps ? 0 : 1) : c < 2 ? a.uv[2 * v + c] : Math.floor(a.tags[v] / 4);
        }
        for (let c = 0; c < 4; c++) info[4 * r + c] = a.info[4 * v + c];
        lvl[r] = a.lvl[v]; rmat[r] = a.tags?.[v] < 0 ? WALKS[surfaceOf(a.tags[v])] : kind + (kind === KIND.asphalt ? 16 * (a.tags[v] % 4) : 0);
      }
      for (let t = 0; t < q.tiles.length; t++) if (q.tiles[t] === tile) {
        index[k++] = rm[a.index[3 * t]]; index[k++] = rm[a.index[3 * t + 1]]; index[k++] = rm[a.index[3 * t + 2]];
      }
      if (!DETAIL.has(q.g)) baseCount = k;
    }
    out.push({ position: pos, normal: nrm, info, lvl, rmat, color: col, index, baseCount });
  }
  return out;
}

// Vite's dev server sends *.gz with `Content-Encoding: gzip`, so the browser has already inflated it
// and assets.loadBinary's own gunzip fails; static hosts (GitHub Pages) send raw gzip bytes. Fetch it
// ourselves and gunzip only if the gzip magic is still there.
async function loadMaybeGzip(assets, rel) {
  const res = await fetch(assets.dataUrl(rel));
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${rel}`);
  const buf = await res.arrayBuffer();
  assets.stats?.log?.push({ rel, bytes: buf.byteLength });
  const u8 = new Uint8Array(buf, 0, 2);
  if (u8[0] !== 0x1f || u8[1] !== 0x8b) return buf;
  const stream = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).arrayBuffer();
}

/** The bytes the streets are made from (null: not there). */
export async function streetFiles(assets) {
  const soft = (p, what) => p.catch((e) => { if (what) console.warn(`[roads] ${what}`, e); return null; }), get = (f) => assets.loadBinary(f);
  const gz = (f) => loadMaybeGzip(assets, f).catch(() => get(f)); // (Node has no fetch for files)
  const [roads, render, bridges, areas, markings, roofways, heroes] = await Promise.all([
    get('roads/roads.json'), soft(get('roads/render.json')), soft(get('roads/bridges.json')), soft(gz('roads/areas.bin.gz'), 'areas'),
    soft(gz('roads/markings.json.gz'), 'markings'), // Swiss markings laid out by pipeline/roads/markings.py
    soft(get('buildings/roofways.json')),
    soft(get('heroes/heroes.json')),   // the heroes layer models the covered Escaliers du Marché: no steps of our own there
  ]);
  return { roads, render, bridges, areas, markings, roofways, heroes };
}

const json = (b) => (b ? JSON.parse(new TextDecoder().decode(b)) : null);
const input = (files, hf, { ways = [], share = null }) => ({
  roads: json(files.roads), render: json(files.render), bridges: json(files.bridges), areaData: files.areas ? decodeAreas(files.areas) : null,
  skipSteps: new Set([...(json(files.heroes)?.escaliers?.roadWays ?? []), ...ways]), hf, markings: json(files.markings), roofways: json(files.roofways), share,
});

/** The helper's part (build.js `share`): give(its ways) first, then → the squares, stairs and bridges. */
export const streetHelp = (files, hf, { ways, give }) => buildRoads({ ...input(files, hf, { ways, share: { give } }) });

/** All buffers in a tree of plain data, to hand them over instead of copying. */
export function buffersOf(o, out = new Set()) {
  if (ArrayBuffer.isView(o)) out.add(o.buffer); else if (o && typeof o === 'object') for (const v of Object.values(o)) if (v && typeof v === 'object') buffersOf(v, out);
  return out;
}

/**
 * Everything the layer draws. files: streetFiles(), hf = the ground, ways: more ways whose steps another layer draws,
 * share: { ways, rest }: promises of what streetHelp makes elsewhere.
 * → { ground, body, rails: [tile | null], iron: arrays, stats, curbs, decals }
 */
export async function streetMeshes(files, hf, { yieldFn = null, budgetMs = 14, ...how } = {}) {
  const wait = yieldFn ?? (async () => {});
  const { geos, stats, curbs, decals } = await buildRoads({ ...input(files, hf, how), yieldFn, budgetMs });
  const ground = await mergeTiles(geos, wait), body = await mergeTiles(geos, wait, STRUCT, BODY), rails = await mergeTiles(geos, wait, RAILS, BODY);
  return { ground, body, rails, iron: geos.iron.arrays(), stats, curbs, decals };
}
