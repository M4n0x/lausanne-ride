// The mark a sliding tyre leaves on the ground (bike-physics.js: skid). One mesh, one draw call, nothing to draw most of the time.
//   createMarks(THREE) -> { mesh, roll(at, slides), update(dt), length, dispose() }   at = where the wheel stands { x, y, z }, slides 0..1
const ROOM = 360;         // pieces; the oldest give way
const PIECE = 0.12;       // m
const WIDTH = 0.042, UP = 0.014; // m, over the ground
const DARK = 0.5;
const JUMP = 1.5;         // m between two pictures: that was no ride

export function createMarks(THREE, { life = 16 } = {}) {
  const position = new THREE.BufferAttribute(new Float32Array(ROOM * 12), 3), color = new THREE.BufferAttribute(new Float32Array(ROOM * 16), 4), index = new Uint16Array(ROOM * 6);
  for (let i = 0; i < ROOM; i++) index.set([0, 2, 1, 1, 2, 3].map((k) => i * 4 + k), i * 6);
  const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', position); geometry.setAttribute('color', color); geometry.setIndex(new THREE.BufferAttribute(index, 1)); geometry.setDrawRange(0, 0);
  const material = new THREE.MeshBasicMaterial({ color: 0x0b0b0c, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const mesh = new THREE.Mesh(geometry, material); mesh.name = 'tyre-marks'; mesh.frustumCulled = false; mesh.renderOrder = 1;
  color.array.fill(1); for (let i = 3; i < color.array.length; i += 4) color.array[i] = 0;
  const long = new Float32Array(ROOM), age = new Float32Array(ROOM).fill(Infinity), dark = new Float32Array(ROOM * 2);
  let next = 0, used = 0, alive = 0, last = null, edge = null; // edge: the two corners where the mark goes on, and how dark it is there
  return {
    mesh,
    get length() { let l = 0; for (let i = 0; i < used; i++) if (age[i] < life) l += long[i]; return l; },
    roll(at, slides) {
      const k = Math.min(1, Math.max(0, slides || 0)), d = last ? Math.hypot(at.x - last.x, at.z - last.z) : 0;
      if (!k || !last || d > JUMP) { last = k ? { x: at.x, y: at.y, z: at.z } : null; edge = null; return; }
      if (d < PIECE) return;
      const nx = -(at.z - last.z) / d * WIDTH / 2, nz = (at.x - last.x) / d * WIDTH / 2, a = position.array, o = next * 12;
      edge ??= [last.x + nx, last.y + UP, last.z + nz, last.x - nx, last.y + UP, last.z - nz, 0];
      const to = [at.x + nx, at.y + UP, at.z + nz, at.x - nx, at.y + UP, at.z - nz, k];
      for (let i = 0; i < 6; i++) { a[o + i] = edge[i]; a[o + 6 + i] = to[i]; }
      dark[next * 2] = edge[6]; dark[next * 2 + 1] = k; long[next] = d; age[next] = 0;
      edge = to; last = { x: at.x, y: at.y, z: at.z }; next = (next + 1) % ROOM; used = Math.max(used, next || ROOM); alive = used;
      position.needsUpdate = true; geometry.setDrawRange(0, used * 6);
    },
    update(dt) {
      if (!alive) return;
      let any = 0;
      for (let i = 0; i < used; i++) {
        if (age[i] >= life) continue;
        age[i] += dt; const f = age[i] >= life ? 0 : DARK * Math.min(1, 2 * (1 - age[i] / life)), c = color.array, o = i * 16;
        c[o + 3] = c[o + 7] = f * dark[i * 2]; c[o + 11] = c[o + 15] = f * dark[i * 2 + 1];
        if (f) any++;
      }
      color.needsUpdate = true;
      if (!any) { used = next = alive = 0; geometry.setDrawRange(0, 0); }
    },
    dispose() { mesh.removeFromParent(); geometry.dispose(); material.dispose(); },
  };
}
