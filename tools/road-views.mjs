#!/usr/bin/env node
// Road-level inspection views for visual QA: samples the OSM street graph (public/data/roads/roads.json) inside a
// zone every --spacing metres and writes a tools/shot.mjs views file:
//   <name>-chase   the bike teleported onto the street, facing along it, seen from the game's chase camera
//   <name>-left / <name>-right   every --sides-th point: eye-level shots (1.65 m, 1.4 m to that side of the bike) looking at the façades
// Points closer than spacing × 0.6 to an earlier point are dropped (junctions, parallel carriageways).
//
//   node tools/road-views.mjs --zone ouchy --outdir reports/visual-qa/w9/ouchy [--spacing 45] [--sides 3] [--footways] [--max 160]
//   node tools/road-views.mjs --bbox -900,500,700,1100 --outdir reports/x
//   node tools/road-views.mjs --list            (zones)
// then:
//   node tools/shot.mjs --url "http://127.0.0.1:4190/?skipIntro&nohud" --views <outdir>/views.json --outdir <outdir> --size 1600x900 --wait 2500
//
// Writes <outdir>/views.json (shot.mjs format) and <outdir>/points.json ([{ name, x, z, heading, street, way, kind }]).
// Coordinates: x = E − 2538250, z = 1151750 − N (north is −z), heading = radians clockwise from north.
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(`--${n}`); return i < 0 || args[i + 1] === undefined || args[i + 1].startsWith('--') ? d : args[i + 1]; };
const has = (n) => args.includes(`--${n}`);

export const ZONES = {
  ouchy: { bbox: [-900, 500, 700, 1100], label: "Ouchy lakefront: quays, Place de la Navigation, château, Vieux-Port, Beau-Rivage" },
  slopes: { bbox: [-900, -150, 700, 500], label: "Lower slopes: Av. d'Ouchy, Élysée, Harpe, Mon-Loisir, Montchoisi, Cour" },
  gare: { bbox: [-900, -550, 700, -150], label: 'Gare, Place de la Gare, Av. de la Gare, Petit-Chêne, Rue du Midi, Ruchonnet' },
  flon: { bbox: [-900, -900, -160, -550], label: "Flon, Place de l'Europe, Grand-Pont, Chauderon, Montbenon, Bel-Air, Rue de Genève" },
  stfrancois: { bbox: [-160, -820, 700, -550], label: 'St-François, Rue de Bourg, Georgette, Pépinet, Rue Centrale, Mon-Repos' },
  oldtown: { bbox: [-400, -1300, 600, -820], label: 'Old town: Palud, Escaliers du Marché, cathedral, Cité, Riponne, Barre, Bessières' },
};

if (has('list')) {
  for (const [k, z] of Object.entries(ZONES)) console.log(`${k.padEnd(11)} [${z.bbox.join(', ')}]  ${z.label}`);
  process.exit(0);
}

const zoneName = opt('zone', null);
const bbox = zoneName ? ZONES[zoneName]?.bbox : opt('bbox', '').split(',').map(Number);
if (!bbox || bbox.length !== 4 || bbox.some((v) => !Number.isFinite(v))) {
  console.error('need --zone <name> (see --list) or --bbox x0,z0,x1,z1');
  process.exit(2);
}
const [x0, z0, x1, z1] = [Math.min(bbox[0], bbox[2]), Math.min(bbox[1], bbox[3]), Math.max(bbox[0], bbox[2]), Math.max(bbox[1], bbox[3])];
const outdir = opt('outdir', `reports/visual-qa/${zoneName || 'bbox'}`);
const spacing = Number(opt('spacing', 45));
const sides = Number(opt('sides', 3));
const max = Number(opt('max', 160));
const wait = Number(opt('wait', 2500));

const STREETS = new Set(['primary', 'secondary', 'tertiary', 'residential', 'living_street', 'pedestrian', 'unclassified',
  'cycleway', 'busway', 'primary_link', 'secondary_link', 'tertiary_link']);
const roads = JSON.parse(fs.readFileSync(new URL('../public/data/roads/roads.json', import.meta.url), 'utf8'));
const keep = (w) => !w.tunnel && !w.steps && (STREETS.has(w.kind) || (w.kind === 'service' && w.name) || (has('footways') && ['footway', 'path'].includes(w.kind)));

// main streets first so their points win the de-duplication against service roads and footways
const RANK = { primary: 0, primary_link: 0, secondary: 1, secondary_link: 1, tertiary: 2, tertiary_link: 2, busway: 2, pedestrian: 3, living_street: 3, residential: 4, unclassified: 4, cycleway: 5, service: 6, footway: 7, path: 7 };
const ways = roads.ways.filter(keep).sort((a, b) => (RANK[a.kind] ?? 9) - (RANK[b.kind] ?? 9) || a.id - b.id);

const inside = (x, z) => x >= x0 && x <= x1 && z >= z0 && z <= z1;
const points = [];
const near = (x, z, r) => points.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < r * r);
const slug = (s) => (s || 'unnamed').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 28);

for (const w of ways) {
  const p = w.pts;
  let carry = spacing / 2; // first sample half a spacing in
  for (let i = 0; i + 3 < p.length; i += 2) {
    const ax = p[i], az = p[i + 1], bx = p[i + 2], bz = p[i + 3];
    const L = Math.hypot(bx - ax, bz - az);
    if (L < 1e-6) continue;
    let t = carry;
    while (t <= L) {
      const x = ax + ((bx - ax) * t) / L, z = az + ((bz - az) * t) / L;
      if (inside(x, z) && !near(x, z, spacing * 0.6)) {
        // ride direction: along the way; two-way streets alternate so both directions get looked at
        let heading = Math.atan2(bx - ax, -(bz - az));
        if (!w.oneway && points.length % 2 === 1) heading += Math.PI;
        heading = Math.atan2(Math.sin(heading), Math.cos(heading));
        points.push({ x: +x.toFixed(1), z: +z.toFixed(1), heading: +heading.toFixed(3), street: w.name || null, way: w.id, kind: w.kind, bridge: !!w.bridge });
      }
      t += spacing;
    }
    carry = t - L;
  }
}

// keep the walk coherent: order points by a coarse serpentine over the zone (fewer long jumps between shots)
const cell = Math.max(spacing * 3, 120);
points.sort((a, b) => {
  const ra = Math.floor((a.z - z0) / cell), rb = Math.floor((b.z - z0) / cell);
  if (ra !== rb) return ra - rb;
  return ra % 2 ? b.x - a.x : a.x - b.x;
});
const chosen = points.length > max ? points.filter((_, k) => k % Math.ceil(points.length / max) === 0) : points;

const views = [];
const index = [];
chosen.forEach((pt, k) => {
  const name = `p${String(k).padStart(3, '0')}-${slug(pt.street)}`;
  index.push({ name, ...pt });
  views.push({ name: `${name}-chase`, teleport: [pt.x, pt.z, pt.heading], eval: "__game.ctx.player.cameraRig?.setMode?.('chase')", wait });
  if (sides > 0 && k % sides === 0) {
    // eye level 1.4 m to the side of the bike (clear of the rider's helmet), looking 14 m further that way at first-floor height
    for (const [side, sgn] of [['left', -1], ['right', 1]]) {
      views.push({
        name: `${name}-${side}`,
        eval: `(() => { const s = __game.ctx.player.renderState, h = s.heading; const rx = Math.cos(h), rz = Math.sin(h);
          const ex = s.x + ${sgn} * rx * 1.4, ez = s.z + ${sgn} * rz * 1.4;
          __game.setCamera(ex, s.y + 1.65, ez, ex + ${sgn} * rx * 14, s.y + 4, ez + ${sgn} * rz * 14); })()`,
        wait: 900,
      });
    }
  }
});

fs.mkdirSync(outdir, { recursive: true });
fs.writeFileSync(path.join(outdir, 'views.json'), JSON.stringify(views, null, 1));
fs.writeFileSync(path.join(outdir, 'points.json'), JSON.stringify(index, null, 1));
const streets = new Set(chosen.map((p) => p.street).filter(Boolean));
console.log(JSON.stringify({ zone: zoneName, bbox: [x0, z0, x1, z1], candidates: points.length, points: chosen.length, views: views.length, streets: streets.size, outdir }));
