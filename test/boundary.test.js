import test from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from '../src/core/config.js';
import { Heightfield } from '../src/core/heightfield.js';
import { LAYERS } from '../src/world/layers.js';
import { BOUNDARY, findShoreEnds, buildPerimeterPath, buildCurtainGeometry, distanceToLandBoundary } from '../src/world/boundary/geometry.js';
import { BOUNDARY_VERT, BOUNDARY_SEAL_FRAG, boundaryFrag } from '../src/world/boundary/shader.js';

const hf = await Heightfield.load();

test('boundary layer is registered in LAYERS', () => {
  assert.ok(LAYERS.some((l) => l.name === 'boundary'));
});

test('shore detection finds Lake Geneva on both West and East Lausanne edges', () => {
  const shore = findShoreEnds(CONFIG.bounds, hf, CONFIG.lakeLevel);
  assert.equal(shore.westHasLake, true);
  assert.equal(shore.eastHasLake, true);
  assert.ok(shore.westLandMaxZ > 680 && shore.westLandMaxZ < 760, `west shore z=${shore.westLandMaxZ}`);
  assert.ok(shore.eastLandMaxZ > 950 && shore.eastLandMaxZ < 1030, `east shore z=${shore.eastLandMaxZ}`);
});

test('perimeter stays strictly outside the physical collision bounds (including rounded corners) and leaves the south lake open', () => {
  const b = CONFIG.bounds;
  const col = { xMin: b.xMin + 5, xMax: b.xMax - 5, zMin: b.zMin + 5, zMax: b.zMax - 5 };
  const path = buildPerimeterPath(b, hf, { lakeLevel: CONFIG.lakeLevel });

  assert.ok(path.points.length > 800, `points=${path.points.length}`);
  assert.ok(path.totalLength > 7000 && path.totalLength < 9000, `length=${path.totalLength}`);

  let prevS = -1;
  for (const p of path.points) {
    // Strictly outside the playable collision rectangle (never clips in front of the bike stop wall)
    const insideCollision = p.x > col.xMin && p.x < col.xMax && p.z > col.zMin && p.z < col.zMax;
    assert.equal(insideCollision, false, `point (${p.x.toFixed(2)}, ${p.z.toFixed(2)}) intrudes into collision box`);
    // South edge over open lake stays open (no wall blocking the Alps vista)
    assert.ok(p.z < b.zMax - 100, `point too close to open south edge: z=${p.z}`);
    // Unit inward normal pointing toward the playable interior
    const nLen = Math.hypot(p.nx, p.nz);
    assert.ok(Math.abs(nLen - 1) < 1e-6, `normal length ${nLen}`);
    // Monotonic arc-length
    assert.ok(p.s > prevS, `arc length not increasing: ${p.s} <= ${prevS}`);
    prevS = p.s;
    // Full opacity over all dry land
    if (p.side === 'north' || p.side === 'nw' || p.side === 'ne') {
      assert.equal(p.endFade, 1.0);
      assert.equal(p.waterMask, 0.0);
    }
  }

  // Southernmost tips over water taper cleanly to 0
  assert.equal(path.points[0].endFade, 0);
  assert.equal(path.points.at(-1).endFade, 0);
  assert.equal(path.points[0].waterMask, 1);
  assert.equal(path.points.at(-1).waterMask, 1);
});

test('curtain mesh conforms to terrain without gaps, has valid indices and finite bounds', () => {
  const path = buildPerimeterPath(CONFIG.bounds, hf, { lakeLevel: CONFIG.lakeLevel });
  const mesh = buildCurtainGeometry(path);

  assert.equal(mesh.vertexCount, path.points.length * BOUNDARY.rows.length);
  assert.equal(mesh.triangleCount, (path.points.length - 1) * (BOUNDARY.rows.length - 1) * 2);
  assert.ok(mesh.triangleCount < 25000, `triangle budget: ${mesh.triangleCount}`);

  for (let i = 0; i < mesh.index.length; i++) {
    assert.ok(mesh.index[i] < mesh.vertexCount, `index out of range at ${i}`);
  }
  for (let i = 0; i < mesh.positions.length; i++) {
    assert.ok(Number.isFinite(mesh.positions[i]), `non-finite pos at ${i}`);
  }
  // Every column starts deeply buried below terrain and rises to full veil height above ground
  const rCount = BOUNDARY.rows.length;
  for (let c = 0; c < path.points.length; c++) {
    const p = path.points[c];
    const yBot = mesh.positions[(c * rCount) * 3 + 1];
    const yTop = mesh.positions[(c * rCount + rCount - 1) * 3 + 1];
    assert.ok(yBot <= p.rawY - BOUNDARY.below + 0.01, `column ${c} bottom ${yBot} not buried below ${p.rawY}`);
    assert.ok(yTop >= p.groundY + BOUNDARY.height - 0.01, `column ${c} top ${yTop} too low`);
  }
  // Winding check: first triangle's geometric normal should match the inward vertex normal (+x on West side)
  const i0 = mesh.index[0] * 3, i1 = mesh.index[1] * 3, i2 = mesh.index[2] * 3;
  const ax = mesh.positions[i1] - mesh.positions[i0], ay = mesh.positions[i1 + 1] - mesh.positions[i0 + 1], az = mesh.positions[i1 + 2] - mesh.positions[i0 + 2];
  const bx = mesh.positions[i2] - mesh.positions[i0], by = mesh.positions[i2 + 1] - mesh.positions[i0 + 1], bz = mesh.positions[i2 + 2] - mesh.positions[i0 + 2];
  const cx = ay * bz - az * by, cz = ax * by - ay * bx;
  const dot = cx * mesh.normals[i0] + cz * mesh.normals[i0 + 2];
  assert.ok(dot > 0, `inward winding dot=${dot}`);
});

test('distanceToLandBoundary reports shortest horizontal distance to West/North/East edges', () => {
  const b = CONFIG.bounds;
  assert.equal(distanceToLandBoundary(0, 0, b), 1246);
  assert.equal(distanceToLandBoundary(1240, 200, b), 6);
  assert.equal(distanceToLandBoundary(-1236, 100, b), 10);
  assert.equal(distanceToLandBoundary(50, -1480, b), 16);
});

test('boundary shader declares every uniform, has no NaN/undefined, and handles fallback/HDR chunks', () => {
  const fragFallback = boundaryFrag(null, null);
  const fragCustom = boundaryFrag('void skyAerialParts(vec3 r, float h, out vec3 T, out vec3 L){T=vec3(1.0);L=vec3(0.0);}', 'vec3 skyViewRadiance(sampler2D l, vec3 d, vec3 s, vec3 sc){return vec3(0.5);}');
  for (const frag of [fragFallback, fragCustom]) {
    for (const u of new Set(frag.match(/\bu[A-Z]\w+/g) || [])) {
      assert.match(frag, new RegExp(`uniform [^;]*\\b${u}\\b`), `missing uniform ${u}`);
    }
    assert.match(frag, /#include <tonemapping_fragment>/);
    assert.match(frag, /#include <colorspace_fragment>/);
    assert.ok(!/NaN|undefined/.test(frag + BOUNDARY_VERT + BOUNDARY_SEAL_FRAG));
  }
  assert.match(BOUNDARY_SEAL_FRAG, /uniform float uShow/);
});
