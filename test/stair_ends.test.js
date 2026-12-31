// The ground right before the first or last step of a stair (w19): holes, spikes and mounds there, because a wall beside the stair was missing or a corner of the 2 m grid lay on the wrong level.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadWorld } from '../src/robot/load-world.js';
import { stairEnds } from '../tools/stair-ends.mjs';

const W = await loadWorld(), bad = stairEnds(W);

// Right as they are: the ends at which the drop or the wall is really there
const RIGHT = {
  'a house door, the upper end lies inside the house': ['102:start', '103:start', '104:start', '106:start', '107:start', '108:start', '109:start', '110:start'],
  'the laser of 2025 shows the same ground (within 0.35 m on average: a wall, a yard or a lower path right beside the end)': [
    '781464732:start', '1181993582:end', '44389835:end', '1223205786:end', '955122520:start', '655883864:end', '1366000096:end', '303326591:end',
    '925586083:end', '240822326:end', '1380921255:start', '1380921255:end', '1529754399:end', '411343372:end',
    '1267082118:end', '1338000728:end', '1223205784:start', '47253672:end', '1376929950:end', '342150083:start', '333880803:start', '1223205784:end', '542975933:end', '1202852486:end', '433250167:end',
    // w20: beside the low garden walls, that stand there now
    '542975930:start', '955122516:end', '1068978968:start', '1307019553:end', '2100000001:end',
    // w20x: the bank beside its foot climbs by 0.7 m in a metre
    '375436470:start'],
  'a parapet, and the drop behind it is real (laser: 5.5 m at Rue Viret, 1.5 m at Rue Saint-Martin)': ['342145006:start', '375289924:end'],
  'the wall over half of its width and the foot of the bridge stand in the laser too': ['61163457:start', '1054564181:end'],
  'the passage through a house begins there, no laser under the roof': ['86046829:start'],
  'rows of seats, no stair to walk on: at the corner the next bank begins (laser: 0.7 to 0.9 m up), behind the top row a terrace (1.1 to 1.4 m up)': ['141:end', '143:end', '144:end'],
};

test('few stairs have a hole or a ledge before an end', () => {
  const right = new Set(Object.values(RIGHT).flat()), left = bad.filter((q) => !right.has(q.end));
  assert.ok(bad.length <= 52, `${bad.length} ends, 83 before: ${JSON.stringify(bad.slice(0, 5))}`);      // (47 before the low walls, and the five beside them)
  assert.ok(left.length <= 8, `${left.length} not known to be right: ${JSON.stringify(left)}`);
});

test('a flight ends on the footbridge it leads to; before a narrow stair between two walls the path is level (w20)', () => {
  // the footbridge over the ravine begins at 541.6 (laser of 2025); its stair ended half a metre over it, on the ground the 2 m grid has beside the bridge
  const g = W.world.groundAt(370.2, -1117.17, 542.6, {}).y; assert.ok(Math.abs(g - 541.6) < 0.12, `the last tread at ${g.toFixed(2)}`);
  // (822, -1431): 1.1 m wide, up to the car park; the bank beside it lies 1.2 m over the path (laser of 2025). Below the path the steps along its wall
  const bad2 = [[822.15, -1430.9, 590.22], [822.2, -1430, 590.25], [823.4, -1430.2, 590.25], [822.1, -1433, 591.4], [821.8, -1434.5, 592.05], [820, -1434.5, 592.05], [819.5, -1431.5, 591.65], [823, -1428.5, 587.95], [827, -1428.4, 590.05], [823, -1426.9, 587]].map(([x, z, y]) => [x, z, y, W.world.groundAt(x, z, y + 0.8, {}).y]).filter(([, , y, h]) => Math.abs(h - y) > 0.3);
  assert.deepEqual(bad2.map(([x, z, y, h]) => `${x}, ${z}: ${h.toFixed(2)} against ${y}`), []);
});

const PLACES = [[-918.6, -1142], [223.5, -1104.8], [-776.7, -273], [-1060.9, -622.8], [85.8, -830.3], [-918.6, -690.3], [-742.3, -631], [-188.1, -1411.3], [-774.7, 45.5], [85.1, -829.5], [759.7, -99.7], [-150, -953.8], [743.5, -71.3], [113.7, 207.2], [-311.4, -847.7]];

test('stairs with even ground before the end, as the laser shows it', () => {
  for (const [x, z] of PLACES) assert.ok(!bad.some((q) => Math.hypot(q.x - x, q.z - z) < 0.3), `a hole or a ledge at ${x}, ${z}`);
});
