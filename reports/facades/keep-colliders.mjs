// After a render-only rebuild of the buildings pipeline: put back the collider files (footprints,
// roofways, collider parts of meta.json) from a backup dir so they stay byte-identical.
// usage: node reports/facades/keep-colliders.mjs /tmp/fac-backup
import fs from 'node:fs';
const bak = process.argv[2];
const OUT = 'public/data/buildings';
for (const f of ['footprints.bin.gz', 'roofways.json']) fs.copyFileSync(`${bak}/${f}`, `${OUT}/${f}`);
const old = JSON.parse(fs.readFileSync(`${bak}/meta.json`, 'utf8'));
const neu = JSON.parse(fs.readFileSync(`${OUT}/meta.json`, 'utf8'));
old.mesh = neu.mesh;
old.triangles = neu.mesh.triangles;
old.totalBytes = neu.mesh.bytes + old.footprints.bytes;
fs.writeFileSync(`${OUT}/meta.json`, JSON.stringify(old, null, 1));
console.log('kept colliders; mesh', neu.mesh);
