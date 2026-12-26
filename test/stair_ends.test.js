// The ground right before the first or last step of a stair (w19): holes, spikes and mounds there, because a wall beside the stair was missing or a corner of the 2 m grid lay on the wrong level.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadWorld } from '../src/robot/load-world.js';
import { stairEnds } from '../tools/stair-ends.mjs';

const bad = stairEnds(await loadWorld());

// Right as they are: the ends at which the drop or the wall is really there
const RIGHT = {
  'a house door, the upper end lies inside the house': ['102:start', '103:start', '104:start', '106:start', '107:start', '108:start', '109:start', '110:start'],
  'the laser of 2025 shows the same ground (within 0.35 m on average: a wall, a yard or a lower path right beside the end)': [
    '338980869:end', '781464732:start', '1181993582:end', '44389835:end', '433250167:start', '1223205786:end', '955122520:start', '655883864:end', '1366000096:end', '303326591:end',
    '925586083:end', '240822326:end', '1380921255:start', '1380921255:end', '1529754399:end', '411343372:end', '1091889202:end'],
};

test('few stairs have a hole or a ledge before an end', () => {
  const right = new Set(Object.values(RIGHT).flat()), left = bad.filter((q) => !right.has(q.end));
  assert.ok(bad.length <= 84, `${bad.length} ends, 99 before: ${JSON.stringify(bad.slice(0, 5))}`);
  assert.ok(left.length <= 59, `${left.length} not known to be right: ${JSON.stringify(left.slice(0, 5))}`);
});

const PLACES = [[-918.6, -1142], [223.5, -1104.8], [-776.7, -273], [-1060.9, -622.8], [85.8, -830.3], [-918.6, -690.3], [-742.3, -631], [-188.1, -1411.3], [-774.7, 45.5], [85.1, -829.5], [759.7, -99.7], [-150, -953.8], [743.5, -71.3], [113.7, 207.2], [-311.4, -847.7]];

test('stairs with even ground before the end, as the laser shows it', () => {
  for (const [x, z] of PLACES) assert.ok(!bad.some((q) => Math.hypot(q.x - x, q.z - z) < 0.3), `a hole or a ledge at ${x}, ${z}`);
});
