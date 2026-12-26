// The show of the Horloge de la Palud (horloge.js): hands on the time of day in Lausanne, three scenes that go past on the full hour from 9 to 19, and for a rider who
// comes near and looks at it. Owner: hero-palud. One mesh with the paint of the layer; its points are only written while something moves, at most once per frame.
// Length and speed are chosen (no source gives them); order of the scenes, hours and the watchman's farewell: City of Lausanne.
import { HL, SCENES, hlFrame, movingPieces } from './horloge.js';

export const SHOW = {
  hours: [9, 19], speed: 0.3, first: 5, gap: 1.2, farewell: 6,
  near: 25, look: 0.6, hour: 60, leave: 45, gone: 80, seen: 120, again: 300, // m; cosine to the middle of the picture; m; … ; s until it starts for the rider again
};
const { from, to, c: TC, seen } = HL.track;
/** Scenes on the clock of the show: [{ start, end }], and its whole length. */
export const PLAN = (() => {
  let t = SHOW.first; const scenes = SCENES.map((s) => { const start = t; t += (from - to + s.figures.at(-1).at + 0.3) / SHOW.speed; const end = t; t += SHOW.gap; return { start, end }; });
  return { scenes, farewell: t, end: t + SHOW.farewell };
})();

const zone = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Zurich', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
/** Time of day in Lausanne: [hours, minutes]. */
export function lausanneTime(ms) { const p = zone.formatToParts(ms), n = (t) => Number(p.find((q) => q.type === t).value); return [n('hour') % 24, n('minute')]; }
/** Angles of the hands from the top, clockwise (rad). */
export const handAngles = ([h, m]) => [((h % 12) + m / 60) * (Math.PI / 6), m * (Math.PI / 30)];
/** Seconds since the full hour while the clock plays by itself, else -1. */
export function hourShow(ms) {
  const s = (ms / 1000) % 3600; if (s >= PLAN.end) return -1; // (all time zones here differ by whole hours)
  const [h] = lausanneTime(ms); return h >= SHOW.hours[0] && h <= SHOW.hours[1] ? s : -1;
}

/** Where a piece is at the time t of the show (t < 0: at rest): { u, y, c, yaw, on }. */
export function pose(piece, t) {
  if (piece.kind === 'watchman') {
    const { u, y, c } = HL.watchman, o = t < 0 ? 0 : t < SHOW.first ? t / SHOW.first : t > PLAN.farewell && t < PLAN.end ? (t - PLAN.farewell) / SHOW.farewell : 0, k = Math.sin(Math.PI * o);
    return { u, y, c: c + 0.05 * k, yaw: k * 0.7 * Math.sin(o * 4 * Math.PI), on: true };
  }
  const s = PLAN.scenes[piece.scene], d = (t - s.start) * SHOW.speed - piece.at, u = from - d;
  if (t < s.start || t > s.end || u > seen[1] || u < seen[0] - 0.12) return { on: false };
  const turn = piece.kind === 'couple', w = turn ? 1.6 : 7;
  return { u, y: HL.stage.floor + 0.022 + (turn ? 0.006 : 0.004) * Math.abs(Math.sin(t * (turn ? 3.2 : w) * 0.5 + piece.at * 9)), c: TC - (turn ? 0.02 : 0), yaw: turn ? t * w * (Math.round(piece.at / 0.42) % 2 ? -1 : 1) : 0, on: true };
}

/** When the show runs. A pure machine: step(dt, { d: m to the stage, look: cosine, now: ms }) → { t: time of the show or -1, cue: a sound to play or null }. */
export function createDirector() {
  let t = -1, wait = 0, cue = -1, quiet = false;
  const cues = [0, ...PLAN.scenes.map((s) => s.start), PLAN.farewell], stop = () => { t = -1; cue = -1; wait = SHOW.again; };
  const begin = (at) => { t = at; quiet = false; cue = cues.findLastIndex((c) => c < at - 0.5); };
  return {
    get t() { return t; },
    step(dt, { d, look, now }) {
      wait = Math.max(0, wait - dt);
      if (t >= 0) { t += dt; if (t >= PLAN.end || d > SHOW.gone) stop(); }
      if (t < 0 && d < SHOW.hour) {
        const s = hourShow(now);
        if (s >= 0 && s < PLAN.end - 1 && !(wait > SHOW.again - 90)) begin(s); // (not once more in the hour it has just played)
        else if (d < SHOW.near && look > SHOW.look && !wait) begin(0);
      }
      if (t < 0) return { t, cue: null };
      quiet = d > SHOW.leave; // the rider has left: it goes on without music until nobody can see it stop
      if (cue + 1 < cues.length && t >= cues[cue + 1]) { cue++; if (!quiet) return { t, cue }; }
      return { t, cue: null };
    },
  };
}

/** The moving mesh. mat: the paint of the layer. → { mesh, update(dt, ctx), dispose() } */
export function createHorloge(THREE, mat, { now = () => Date.now() } = {}) {
  const F = hlFrame(), pieces = movingPieces(), n = pieces.reduce((k, p) => k + p.pos.length, 0), g = new THREE.BufferGeometry();
  const attr = (a) => { const b = new THREE.BufferAttribute(a, 3); b.setUsage(THREE.DynamicDrawUsage); return b; }, pos = attr(new Float32Array(n)), nrm = attr(new Float32Array(n)), col = new Float32Array(n);
  let o = 0; for (const p of pieces) { p.o = o; col.set(p.col, o); o += p.pos.length; p.on = false; }
  const uv = new THREE.BufferAttribute(new Float32Array((n / 3) * 2), 2), rest = pieces[3].o;
  g.setAttribute('position', pos); g.setAttribute('normal', nrm); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('uv', uv); g.setAttribute('uv1', uv);
  g.setDrawRange(0, rest / 3); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(3.8, 495.1, 0.4), 4.2);
  const mesh = new THREE.Mesh(g, mat), at = F(3.8, 495.1, 0.4), [t, k] = [F.t, F.n];
  mesh.name = 'hero-palud:horloge:moving'; mesh.receiveShadow = true; mesh.visible = false; mesh.matrixAutoUpdate = false; mesh.matrix.set(t[0], 0, k[0], F.o[0], 0, 1, 0, 0, t[1], 0, k[1], F.o[1], 0, 0, 0, 1);
  /** Turn about the upright axis (yaw) or about the axis of the dial (roll), then move. */
  const place = (p, u, y, c, yaw = 0, roll = 0) => {
    const [cy, sy, cr, sr] = [Math.cos(yaw), Math.sin(yaw), Math.cos(roll), Math.sin(roll)];
    for (const [src, dst, m] of [[p.pos, pos.array, 1], [p.nrm, nrm.array, 0]]) for (let i = 0, j = p.o; i < src.length; i += 3, j += 3) {
      const x = src[i] * cr + src[i + 1] * sr, v = src[i + 1] * cr - src[i] * sr, z = src[i + 2]; dst[j] = x * cy + z * sy + u * m; dst[j + 1] = v + y * m; dst[j + 2] = z * cy - x * sy + c * m;
    }
    p.on = true;
  };
  const hide = (p) => { if (p.on) { pos.array.fill(0, p.o, p.o + p.pos.length); p.on = false; } }, director = createDirector(), dir = new THREE.Vector3(), eye = new THREE.Vector3();
  let minute = -1, played = -2;
  /** Hands on the time, figures on the show; writes nothing when nothing has changed. */
  const draw = (ms, show) => {
    const m = Math.floor(ms / 60000); let dirty = false;
    if (m !== minute) { minute = m; const a = handAngles(lausanneTime(ms)), D = HL.dial; place(pieces[1], D.u, D.y, D.c, 0, a[0]); place(pieces[2], D.u, D.y, D.c, 0, a[1]); dirty = true; }
    if (show !== played) { played = show; for (const [i, p] of pieces.entries()) if (i === 0 || i > 2) { const q = pose(p, show); if (i > 2 && show < 0 || !q.on) hide(p); else place(p, q.u, q.y, q.c, q.yaw); } g.setDrawRange(0, show < 0 ? rest / 3 : n / 3); dirty = true; }
    if (dirty) { pos.needsUpdate = nrm.needsUpdate = true; }
    return dirty;
  };
  return {
    mesh, draw, director, triangles: n / 9,
    update(dt, ctx) {
      ctx.camera.getWorldPosition(eye); const dx = at[0] - eye.x, dy = at[1] - eye.y, dz = at[2] - eye.z, d = Math.hypot(dx, dy, dz), front = (eye.x - at[0]) * k[0] + (eye.z - at[2]) * k[1];
      mesh.visible = d < SHOW.seen && front > -0.5;
      if (d > SHOW.seen && director.t < 0) return;
      const ms = now(), look = front > 1 ? (ctx.camera.getWorldDirection(dir), (dir.x * dx + dir.y * dy + dir.z * dz) / d) : -1, s = director.step(dt || 0, { d, look: ctx.state === 'flyover' || ctx.state === 'loading' ? -1 : look, now: ms });
      if (s.cue !== null) ctx.events?.emit?.('horloge', { cue: s.cue, gain: Math.max(0.15, 1 - d / 50) });
      if (mesh.visible) draw(ms, s.t);
    },
    dispose() { g.dispose(); mesh.removeFromParent(); },
  };
}
