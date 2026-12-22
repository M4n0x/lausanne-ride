// Every bike dock against the real CollisionWorld (heightfield + all COLLIDERS). Owner: dock-tester.
// Browser half and report: tools/dock-tester.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadWorld, checkDock, NODE_CHECKS } from '../tools/dock-tester.mjs';

const env = await loadWorld();
const results = env.data.docks.map((d) => ({ id: d.id, res: checkDock(env, d) }));

const LABEL = {
  solid: 'spawn pose is not inside a solid',
  water: 'spawn ground is not water',
  collide: 'spawn has no collision (r 0.6)',
  ahead12: '12 m clear ahead of the spawn',
  core: 'dock is inside the core area',
  road: 'posts are off road carriageways',
  spacing: 'no two docks within 50 m',
  escape: 'bike can ride ≥ 25 m away in 8 s (e-assist allowed) without splash/respawn',
  ride: 'bike rides ≥ 25 m away in 8 s unassisted without splash/respawn',
};
// Reported but not fatal until the docks layer fixes the uphill spawns (see reports/dock-tester).
const TODO = {}; // uphill spawns (ours, mon-repos) fixed by the docks agent in wave 4a

for (const k of NODE_CHECKS) {
  test(`docks: ${LABEL[k]}`, { todo: TODO[k] ?? false }, () => {
    const bad = results.filter((r) => !r.res[k].ok).map((r) => `${r.id}: ${r.res[k].detail}`);
    assert.deepEqual(bad, []);
  });
}
