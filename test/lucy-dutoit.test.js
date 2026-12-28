// The Passerelle Lucy-Dutoit over the Place de l'Europe as measured (w19): a steel truss on slanted tubes, no longer a slab on square posts.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadWorld } from '../src/robot/load-world.js';
import { createBikeState, stepBike } from '../src/physics/bike-physics.js';
import { at, frame, OWN, DECK, deckY, HALL, TRUSS, chordY, ROD, TUBES, tubeAt } from '../src/world/europe/bridge-plan.js';
import { buildPasserelle } from '../src/world/europe/passerelle.js';

const { world, heightfield: hf } = await loadWorld();
const data = JSON.parse(fs.readFileSync(new URL('../public/data/roads/bridges.json', import.meta.url), 'utf8'));
const model = buildPasserelle((x, z) => hf.getHeight(x, z));

function ride([s, u], [s1, u1], t, y) {
  const [x, z] = at(s, u), [x1, z1] = at(s1, u1), b = createBikeState({ x, z, y: world.groundAt(x, z, y).y, heading: Math.atan2(x1 - x, -(z1 - z)) }, world), out = [];
  for (let i = 0; i < t * 120; i++) { stepBike(b, { throttle: 0.7, steer: 0, brake: 0, boost: false }, 1 / 120, world); if (i % 6 === 0) out.push([...frame(b.x, b.z), b.y]); }
  return out;
}

test('its deck lies as high as the laser has it, 5.6 m wide, and that is what one rides on', () => {
  for (const [s, y] of [[3, 492.52], [20, 492.55], [40, 492.7], [60, 492.78], [80, 492.87]]) {
    assert.ok(Math.abs(deckY(s) - y) < 0.08, `model at ${s}: ${deckY(s)}`);
    const g = world.groundAt(...at(s, 0), 493);
    assert.ok(g.onDeck && Math.abs(g.y - y) < 0.1, `ridden at ${s}: ${g.y}`);
  }
  assert.ok(Math.abs(2 * DECK.half - 5.6) < 0.1);
});

test('the tubes of the south support pass within 0.3 m of the points the laser has on them, the lower chords and the rod are at their heights', () => {
  for (const [id, s, u, y] of [['south-brace', 29.0, -1.57, 483.44], ['south-brace', 29.1, -1.35, 484.29], ['south-west', 29.1, 1.39, 483.48], ['south-west', 29.1, 1.39, 483.87]]) {
    const p = tubeAt(TUBES.find((t) => t.id === id), y), d = Math.hypot(p[0] - s, p[1] - u);
    assert.ok(d < 0.3, `${id} at ${y}: ${d.toFixed(2)} m off`);
  }
  for (const [s, y] of [[6.6, 490.21], [21.9, 490.19], [40.2, 490.26], [55.9, 490.38], [68.9, 490.4]]) assert.ok(Math.abs(chordY(s) + TRUSS.chord - y) < 0.12, `chord at ${s}`);
  assert.ok(Math.min(...ROD.map((p) => p[1])) > 486.2, 'the rod stays above the roofs beside it');
});

test('under the truss there is as much room over the tracks as measured: 9.9 m; nothing of the model but the tubes and the stair hangs lower', () => {
  const low = TRUSS.chord + 0.05;
  for (const s of [18, 20, 22, 24, 26]) assert.ok(chordY(s) - low - hf.getHeight(...at(s, 0)) > 9.8, `at ${s}`);
  const P = model.near.parts.solid.pos;
  for (let i = 0; i < P.length; i += 3) { const [s, u] = frame(P[i], P[i + 2]); if (s > 16.5 && s < 27.5) assert.ok(P[i + 1] > 489.9, `${P[i + 1].toFixed(2)} at ${s.toFixed(1)}, ${u.toFixed(1)}`); }
});

test('the roads draw it no longer, and the square posts are gone', () => {
  const own = data.structures.filter((s) => OWN(s.id));
  assert.ok(own.some((s) => s.id === 'chain/44647283') && own.length >= 5 && !OWN('chain/4464728') && !OWN('chain/446472831'));
  const solid = [...world.polys, ...world.circles].filter((c) => own.some((s) => c.id === `${s.id}/pier`));
  assert.equal(solid.length, 0);
});

test('one rides over it and under it, and runs into its tubes', () => {
  const over = ride([20, 0], [70, 0], 12, 493);
  assert.ok(Math.max(...over.map((p) => p[0])) > 45 && over.every((p) => p[2] > 492.3 && Math.abs(p[1]) < 2.8), `over: s ${Math.max(...over.map((p) => p[0])).toFixed(1)}`);
  const under = ride([23, -7], [23, 7], 6, 480.5);
  assert.ok(Math.max(...under.map((p) => p[1])) > 4 && under.every((p) => p[2] < 481), `under: u ${Math.max(...under.map((p) => p[1])).toFixed(1)}`);
  const [s, u] = tubeAt(TUBES[0], hf.getHeight(...at(...TUBES[0].foot)) + 1);
  const hit = ride([s, u + 4.5], [s, u - 4], 5, 480.5);
  assert.ok(Math.min(...hit.map((p) => (Math.abs(p[0] - s) < 0.15 ? p[1] : 99))) > u, 'not through the tube');
});

test('near and far keep within their share of triangles', () => {
  assert.ok(model.near.triangles > 5000 && model.near.triangles < 25000, `near ${model.near.triangles}`);
  assert.ok(model.far.triangles < 1500, `far ${model.far.triangles}`);
});

test('the hall before the lift is open up to its closed doors (pipeline/roads/deck_survey.py)', () => {
  const y = deckY(53.9);
  for (const u of [0, 1.5, 3, 4.2]) {
    const [x, z] = at(53.9, u), g = world.groundAt(x, z, y + 0.3);
    assert.ok(Math.abs(g.y - y) < 0.12, `floor ${u} m from the middle of the bridge at ${g.y}, not ${y}`); assert.equal(world.collide(x, z, 0.45, y).hit, false, `something stands ${u} m from the middle of the bridge`);
  }
  assert.ok(world.collide(...at(53.9, 5.2), 0.45, y).hit, 'the doors of the lift are no wall');
  for (const s of [HALL.s0, HALL.s1]) assert.ok(world.collide(...at(s, 3.9), 0.45, y).hit, `one rides through the louvres at ${s} m`);
});
