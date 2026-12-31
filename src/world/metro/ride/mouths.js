// Where tunnel and town meet (browser only). The town knows no tunnels: the hill, its walls and houses go on behind a mouth, and stand in the way of whoever rides
// out or in. So the picture is put together at the plane of the mouth, in the order in which three draws:
//   the town, then VEIL, then the rooms of the ride.
// From outside, the veil is a plate in each mouth that wipes what lies behind it, and the tunnel appears there. From inside it wipes the whole picture but the
// opening. Where the hill fills the opening itself (`shut`: both ends of the bridge at Bessières) one sees the glare of the day in it until one is out.
import { outOf } from './line.js';
import { LineKit, CONCRETE } from './kit.js';

const PLATE = 60, EDGE = 0.45; // m
const WALL = 1.95, TOP = 4.05;
export const VEIL = 40, ROOMS = 50, NEAR = 60; // renderOrder

/** L: line.js. → [{ s, into: +1 | -1 (the way into the tunnel along track 0), shut }] */
export function mouthsOf(L) {
  return L.open.flatMap(([a, b]) => [[a, -1], [b, 1]].map(([s, into]) => ({ s: s - into * outOf(s), into, shut: s > 2000 })));
}

/** Where the way through the town's portal is wider than the tunnel: the wall round the tunnel's mouth, in the light outside */
export function collars(L) {
  const k = new LineKit(L, () => 0.06), c = [0.62, 0.6, 0.56];
  for (const m of mouthsOf(L)) {
    if (m.shut) continue;
    const T = L.tracks(m.s), lo = Math.min(...T) - WALL, hi = Math.max(...T) + WALL, s = m.s + m.into * 0.05;
    k.across(s, lo - 1.5, lo + 0.02, -0.3, TOP + 1, c, CONCRETE); k.across(s, hi - 0.02, hi + 1.5, -0.3, TOP + 1, c, CONCRETE); k.across(s, lo, hi, TOP - 0.02, TOP + 1, c, CONCRETE);
  }
  return k;
}

export function createMouths(THREE, L, { reversed }) {
  const list = mouthsOf(L), group = new THREE.Group(), far = reversed ? '0.0' : '1.0'; group.name = 'metro-ride:mouths';
  const plate = new THREE.ShaderMaterial({ depthFunc: THREE.AlwaysDepth, // (a shader that writes its depth is tested by it: what stands before the mouth is wiped too, so only from close by)
    vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `void main() { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); gl_FragDepth = ${far}; }`, side: THREE.DoubleSide,
  });
  for (const m of list) {
    const T = L.tracks(m.s), lo = Math.min(...T) - WALL, hi = Math.max(...T) + WALL, P = [[lo, -0.3], [hi, -0.3], [hi, TOP], [lo, TOP]].map(([o, y]) => L.point(m.s, o, y));
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P.flat(), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.computeBoundingSphere();
    m.plate = new THREE.Mesh(g, plate); m.plate.renderOrder = VEIL; m.plate.matrixAutoUpdate = false; group.add(m.plate);
    // the opening for the test in the veil: a corner, its two sides
    m.a = new THREE.Vector3(...P[0]); m.u = new THREE.Vector3(...P[1]).sub(m.a); m.v = new THREE.Vector3(...P[3]).sub(m.a); m.n = m.u.clone().cross(m.v).normalize();
  }
  const u = { uA: { value: new THREE.Vector3() }, uU: { value: new THREE.Vector3() }, uV: { value: new THREE.Vector3() }, uN: { value: new THREE.Vector3() }, uHow: { value: 0 } }; // 0: nothing to see, 1: the town, 2: its glare
  const veil = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: u, depthFunc: THREE.AlwaysDepth,
    vertexShader: 'varying vec3 vDir; void main() { vDir = vec3(position.x / projectionMatrix[0][0], position.y / projectionMatrix[1][1], -1.0) * mat3(viewMatrix); gl_Position = vec4(position.xy, 0.5, 1.0); }',
    fragmentShader: `uniform vec3 uA, uU, uV, uN; uniform float uHow; varying vec3 vDir;
      void main() {
        vec3 c = vec3(0.0);
        if (uHow > 0.5) {
          float t = dot(uA - cameraPosition, uN) / dot(vDir, uN); vec3 p = cameraPosition + vDir * t - uA; vec2 q = vec2(dot(p, uU) / dot(uU, uU), dot(p, uV) / dot(uV, uV));
          if (t > 0.0 && q.x > 0.0 && q.x < 1.0 && q.y > 0.0 && q.y < 1.0) { if (uHow < 1.5) discard; c = mix(mix(vec3(0.012, 0.0115, 0.0105), vec3(0.1, 0.108, 0.11), q.y * q.y * 3.0), vec3(0.36, 0.42, 0.5), smoothstep(0.5, 0.95, q.y)); } // the ground, haze, the sky
        }
        gl_FragColor = vec4(c, 1.0); gl_FragDepth = ${far};
      }`,
  }));
  veil.name = 'metro-ride:veil'; veil.frustumCulled = false; veil.renderOrder = VEIL; group.add(veil);
  return {
    object3D: group, list,
    /** the eyes are at s along the line (`aside`: on a platform; from there a mouth is only a glare behind the glass); → is the town to be drawn, and which mouth ends the view */
    at(s, reach, aside = false) {
      const out = !aside && L.open.some((_, i) => s > list[2 * i].s - EDGE && s < list[2 * i + 1].s + EDGE);
      veil.visible = !out;
      let best = null, d = reach;
      for (const m of list) { const q = (s - m.s) * m.into; m.plate.visible = out && q < 0 && q > -PLATE; if (!out && q >= 0 && q < d) { d = q; best = m; } }
      const shut = aside || best?.shut;
      u.uHow.value = best ? (shut ? 2 : 1) : 0;
      if (best) { u.uA.value.copy(best.a); u.uU.value.copy(best.u); u.uV.value.copy(best.v); u.uN.value.copy(best.n); }
      return { town: out || (!!best && !shut), end: shut ? best : null };
    },
    dispose() { group.traverse((m) => m.geometry?.dispose()); plate.dispose(); veil.material.dispose(); },
  };
}
