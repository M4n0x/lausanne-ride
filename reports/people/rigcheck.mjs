// Prints FK checkpoints of the people clips (foot contact, stride, hand positions).
import * as R from '../../src/world/people/rig.js';
const f3 = (v) => v.map((x) => x.toFixed(3)).join(',');
console.log('cycle', R.walkCycleLength().toFixed(3));
for (let t = 0; t < 1; t += 0.05) {
  const f = R.fk(R.poseWalk(t));
  const toe = R.skinPoint(f.skin, R.B.footL, [-0.1, 0, -0.18]), heel = R.skinPoint(f.skin, R.B.footL, [-0.1, 0, 0.05]);
  console.log(t.toFixed(2), 'ankle', f3(f.P[R.B.footL]), 'toe', toe[1].toFixed(3), 'heel', heel[1].toFixed(3), 'handL', f3(f.P[R.B.handL]));
}
const s = R.fk(R.poseSit(0)); console.log('sit ankle', f3(s.P[R.B.footL]), 'knee', f3(s.P[R.B.shinL]), 'hip', f3(s.P[R.B.thighL]), 'hand', f3(s.P[R.B.handL]));
const p = R.fk(R.posePhone(0)); console.log('phone hands', f3(p.P[R.B.handR]), f3(p.P[R.B.handL]));
for (const t of [0, 0.25, 0.5, 0.75]) { const i = R.fk(R.poseIdle(t)); console.log('idle feet', f3(i.P[R.B.footL]), f3(i.P[R.B.footR]), 'hands', f3(i.P[R.B.handL]), f3(i.P[R.B.handR])); }
const c = R.fk(R.poseChat(0.1)); console.log('chat hands', f3(c.P[R.B.handL]), f3(c.P[R.B.handR]));
