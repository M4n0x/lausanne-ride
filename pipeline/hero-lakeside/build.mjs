// hero-lakeside data: public/data/hero-lakeside/lakeside.json. node pipeline/hero-lakeside/build.mjs
// Measures the three sites from swissBUILDINGS3D footprints (public/data/buildings/footprints.bin.gz), OSM
// (data-raw/osm/osm.json: the flame and the stele of the Parc Olympique) and the game heightfield. The hand-built
// shapes themselves live in src/world/hero-lakeside/{museum,haldimand,anglaise}.js (measured numbers documented there;
// helpers: survey.mjs, frame.mjs, and pipeline/hero-ouchy/roofs-dump.mjs for the LOD2 roof heights).
import fs from 'node:fs';
import zlib from 'node:zlib';
import { parseFootprints } from '../../src/world/buildings/colliders.js';
import { wgs84ToLocal } from '../../src/core/geo.js';
import { loadHeightfield } from './hf.mjs';

const hf = loadHeightfield();
const fps = parseFootprints(zlib.gunzipSync(fs.readFileSync('public/data/buildings/footprints.bin.gz')).buffer);
const ring = (id) => {
  const f = fps.filter((q) => q.id === id);
  if (!f.length) throw new Error(`footprint ${id} missing`);
  const pts = [];
  for (const r of f) for (let i = 0; i < r.ring.length; i += 2) pts.push([r.ring[i], r.ring[i + 1]]);
  return { pts, yMin: Math.min(...f.map((r) => r.yMin)), yMax: Math.max(...f.map((r) => r.yMax)) };
};
/** angle (deg, from +x towards +z) of the footprint's longest edge, folded to [0, 90) */
const axis = (pts) => {
  let best = 0, ang = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L > best) { best = L; ang = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI; }
  }
  return ((ang % 90) + 90) % 90;
};
const r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100;
const bbox = (pts) => { const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]); return [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)]; };
const circle = (pts, pad) => { const b = bbox(pts); const c = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; return { center: c.map(r1), radius: r1(Math.max(...pts.map((p) => Math.hypot(p[0] - c[0], p[1] - c[1]))) + pad) }; };

const osm = JSON.parse(fs.readFileSync('data-raw/osm/osm.json'));
const node = (id) => { const e = osm.elements.find((q) => q.id === id); const p = wgs84ToLocal(e.lat, e.lon); return [r2(p.x), r2(p.z)]; };

// Musée Olympique (2540): frame origin = the hall's north-west corner, axis along the long façades
const mus = ring(2540);
// (fixed at 22.18°: the footprint file has since been simplified and its longest edge is no longer a façade)
// Tour Haldimand (2752): round, centre + mean radius, ground = lowest terrain on the ring
const hal = ring(2752);
const hc = [hal.pts.reduce((s, p) => s + p[0], 0) / hal.pts.length, hal.pts.reduce((s, p) => s + p[1], 0) / hal.pts.length];
const hr = hal.pts.reduce((s, p) => s + Math.hypot(p[0] - hc[0], p[1] - hc[1]), 0) / hal.pts.length;
const hg = Math.min(...hal.pts.map(([x, z]) => hf.getHeight(x, z)));
// Église Anglaise (1760)
const ang = ring(1760);
const angAxis = axis(ang.pts);
// MCBA (1216, with the old locomotive-hall gable OSM 44180511 merged in): frame origin = the OSM south-west corner of
// the museum (way 421614066), axis along the tracks; plan and heights in src/world/hero-lakeside/mcba.js
const mcba = ring(1216);

const out = {
  version: 1,
  source: '© swisstopo swissBUILDINGS3D (footprints, LOD2 heights), © OpenStreetMap contributors (ODbL); models: hero-lakeside agent',
  sites: [
    {
      key: 'museum', name: 'Musée Olympique', ids: [2540, 2640], nearDist: 230,      // (2640: the kiosk in the park, kiosk.js)
      frame: { ox: -11.7, oz: 578.3, deg: 22.18 },
      flame: node(11990179213), stele: node(11990179237),
      ...circle(mus.pts, 14), yMax: r1(mus.yMax),
    },
    {
      key: 'haldimand', name: 'Tour Haldimand', ids: [2752], nearDist: 140,
      center: hc.map(r2), r: r2(hr), g: r2(hg), doorAngle: r2(-Math.PI / 2), radius: r1(hr + 1.5), yMax: r1(hal.yMax),
    },
    {
      // Pavillon thaïlandais (OSM way 56330438): centre from the laser's roof (the map's outline lies 0.9 m further east), axis from the map, ground = the court
      key: 'thai', name: 'Pavillon thaïlandais', ids: [2723], nearDist: 90,
      frame: { ox: 520.05, oz: 893.42, deg: 40.2 }, g: r2(hf.getHeight(517.5, 896.5)),
      center: [520.05, 893.42], radius: 4.7, yMax: 394.6,
    },
    {
      key: 'anglaise', name: 'Église Anglaise', ids: [1760], nearDist: 180,
      frame: { ox: -281.9, oz: -28.4, deg: r2(angAxis) },
      ...circle(ang.pts, 4), yMax: r1(ang.yMax),
    },
    {
      key: 'mcba', name: 'MCBA – Musée cantonal des Beaux-Arts', ids: [1216], nearDist: 260,
      frame: { ox: -744.5, oz: -437.5, deg: 19.0 },
      ...circle(mcba.pts, 6), yMax: r1(mcba.yMax),
    },
    {
      // the survey (2778) is the building pit: plan from the SWISSIMAGE roof edge, height from a photo (mudac.js)
      key: 'mudac', name: 'mudac / Photo Élysée', ids: [2778], nearDist: 240,
      frame: { ox: -805.2, oz: -525.6, deg: 19.1 }, g: 447.2,
      center: [-792.1, -497.7], radius: 33, yMax: 462.8,
    },
  ],
};
fs.mkdirSync('public/data/hero-lakeside', { recursive: true });
fs.writeFileSync('public/data/hero-lakeside/lakeside.json', JSON.stringify(out, null, 1) + '\n');
console.log(JSON.stringify(out, null, 1));
