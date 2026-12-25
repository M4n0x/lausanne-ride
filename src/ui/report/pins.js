// Numbered pins over the picture at the reported places. Plain elements moved with the camera: they are never in a report's picture.
import { h, toggle } from '../dom.js';
import { STATUS_LABEL } from './format.js';

const NEAR = 450, MOST = 40; // m, pins at once

export function createPins(ctx, { pick }) {
  const { THREE, camera } = ctx, el = h('div.rp-pins'), v = new THREE.Vector3(), all = new Map(), last = new THREE.Matrix4();
  let reports = [], dirty = true, shown = [], sortAt = -1;
  return {
    el,
    set(list, withDone) {
      reports = list.filter((r) => withDone || (r.status !== 'done' && r.status !== 'declined'));
      const keep = new Set(reports.map((r) => r.id));
      for (const [id, p] of all) if (!keep.has(id)) { p.remove(); all.delete(id); }
      for (const r of reports) {
        let p = all.get(r.id);
        if (!p) { all.set(r.id, p = h('button.rp-pin', { type: 'button', tabindex: '-1', onclick: () => { p.blur(); pick(r.id); } }, String(r.id))); p.hidden = true; el.append(p); }
        p.dataset.status = r.status;
        p.title = `${STATUS_LABEL[r.status]}${r.text ? `: ${r.text.slice(0, 120)}` : ''}`;
      }
      dirty = true; sortAt = -1;
    },
    update(time) {
      if (!reports.length || (!dirty && last.equals(camera.matrixWorld))) return;
      last.copy(camera.matrixWorld); dirty = false;
      if (time - sortAt > 0.5 || sortAt < 0) { // which ones: twice a second
        sortAt = time;
        shown = reports.map((r) => [Math.hypot(r.at[0] - camera.position.x, r.at[1] - camera.position.y, r.at[2] - camera.position.z), r]).filter(([d]) => d < NEAR).sort((a, b) => a[0] - b[0]).slice(0, MOST);
        const on = new Set(shown.map(([, r]) => r.id));
        for (const [id, p] of all) if (!on.has(id) && !p.hidden) p.hidden = true;
      }
      const W = window.innerWidth, H = window.innerHeight;
      for (const [d, r] of shown) {
        const p = all.get(r.id);
        v.set(...r.at).applyMatrix4(camera.matrixWorldInverse);
        const front = v.z < -0.3;
        v.applyMatrix4(camera.projectionMatrix);
        const x = (v.x * 0.5 + 0.5) * W, y = (0.5 - v.y * 0.5) * H, on = front && x > -20 && x < W + 20 && y > 0 && y < H + 40;
        if (p.hidden === on) p.hidden = !on;
        if (!on) continue;
        p.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
        toggle(p, 'is-far', d > 120);
      }
    },
  };
}
