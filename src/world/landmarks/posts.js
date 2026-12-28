// The story posts: a slim dark steel post with an enamel plaque at every place where Noélie tells a story. While its story is still to be heard its red
// band is lit, a ring lies on the ground and a red diamond with a book hovers over it; afterwards it is a piece of quiet street furniture.
// Draw calls: the posts (one, and one in the finest shadow map), and all lights together (one, only while there is one to see).
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { castUpTo } from '../sky/casters.js';
import { BOOK, ZONE, outlook } from './spot.js';

const W = 0.34, HEIGHT = 1.45, D = 0.07, BAND = 0.13, PLATE = 0.42; // m
const REACH = 320;            // m: further away nothing of a post can be seen
const COLS = 5, TW = 192, TH = 256; // the plaques in one texture; the first tile is the book, white on black
const rowsFor = (n) => Math.ceil((n + 1) / COLS); // as many as the stories need
const FADE = 1.6;             // s from lit to quiet
const RED = '#e3262f', PAPER = '#f6f3ee', INK = '#111111';

/** The name in capitals, in as few lines as fit. */
function lines(g, name, width) {
  const words = name.toUpperCase().split(/\s+/), out = [];
  for (const w of words) { const last = out.at(-1); if (last && g.measureText(`${last} ${w}`).width <= width) out[out.length - 1] = `${last} ${w}`; else out.push(w); }
  return out;
}

function makeAtlas(THREE, landmarks, renderer) {
  const c = document.createElement('canvas'); c.width = COLS * TW; c.height = rowsFor(landmarks.length) * TH;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, TW, TH);
  g.save(); g.translate(TW / 2, TH / 2); g.scale(1.6, 1.6); g.translate(-20, -20); g.fillStyle = '#fff'; g.fill(new Path2D(BOOK)); g.restore();
  landmarks.forEach((l, i) => {
    const X = ((i + 1) % COLS) * TW, Y = Math.floor((i + 1) / COLS) * TH;
    g.fillStyle = PAPER; g.fillRect(X, Y, TW, TH);
    g.fillStyle = INK; g.textBaseline = 'alphabetic';
    let size = 30, rows;
    do { g.font = `bold ${size}px "Helvetica Neue", Helvetica, Arial, sans-serif`; rows = lines(g, l.name, TW - 30); } while (rows.some((r) => g.measureText(r).width > TW - 30) && --size > 12);
    rows.forEach((r, k) => g.fillText(r, X + 15, Y + 42 + k * size * 1.12));
    g.fillRect(X + 15, Y + TH - 52, TW - 30, 3);
    g.fillStyle = '#6d6a65'; g.font = '500 17px "Helvetica Neue", Helvetica, Arial, sans-serif'; g.fillText('Lausanne', X + 15, Y + TH - 24);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(8, renderer?.capabilities?.getMaxAnisotropy?.() ?? 1);
  return t;
}

const COAT = 0, PLAQUE = 1, STRIP = 2, BOLT = 3;

function postGeometry(THREE) {
  const part = (g, kind, x, y, z) => { g.translate(x, y, z); g.setAttribute('aKind', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(kind), 1)); return g; };
  const box = (w, h, d, x, y, z, kind = COAT) => part(new THREE.BoxGeometry(w, h, d), kind, x, y, z);
  const out = [box(W, HEIGHT + 0.25, D, 0, (HEIGHT - 0.25) / 2, 0), box(W + 0.16, 0.016, D + 0.2, 0, 0.008, 0)];
  for (const x of [-1, 1]) for (const z of [-1, 1]) out.push(part(new THREE.CylinderGeometry(0.014, 0.014, 0.014, 8), BOLT, x * (W / 2 + 0.045), 0.022, z * 0.095));
  for (const s of [1, -1]) {
    const face = (h, y, kind, v0, v1) => {
      const g = new THREE.PlaneGeometry(W - 0.012, h), uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setY(i, v0 + (v1 - v0) * uv.getY(i));
      if (s < 0) g.rotateY(Math.PI);
      return part(g, kind, 0, y, s * (D / 2 + 0.003));
    };
    const k = (BAND * TW) / W / TH / 2;
    out.push(face(BAND, HEIGHT - 0.006 - BAND / 2, STRIP, 0.5 - k, 0.5 + k), face(PLATE, HEIGHT - 0.012 - BAND - PLATE / 2, PLAQUE, 1 - (PLATE * TW) / W / TH, 1));
  }
  return mergeGeometries(out);
}

function postMaterial(THREE, map, rows) {
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.55, metalness: 0.15 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', 'attribute float aKind;\nattribute vec3 aPost;\nvarying vec2 vTile;\nvarying vec2 vPost;\n#include <common>')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vPost = vec2(aKind, aPost.z);
        vec2 tile = aKind > 1.5 ? vec2(0.0) : aPost.xy;
        vTile = vec2((tile.x + uv.x) / ${COLS}.0, 1.0 - (tile.y + 1.0 - uv.y) / ${rows}.0);`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', 'varying vec2 vTile;\nvarying vec2 vPost;\n#include <common>')
      .replace('#include <map_fragment>', `
        float strip = step(1.5, vPost.x) * step(vPost.x, 2.5), plaque = step(0.5, vPost.x) * step(vPost.x, 1.5), bolt = step(2.5, vPost.x), lit = vPost.y;
        vec3 print = texture2D(map, vTile).rgb;
        vec3 band = mix(mix(vec3(0.022), vec3(0.768, 0.0194, 0.0284), lit), mix(vec3(0.16), vec3(0.92, 0.89, 0.85), lit), print.r);
        diffuseColor.rgb = mix(mix(mix(vec3(0.0225, 0.0242, 0.0265), vec3(0.34), bolt), print * 0.86, plaque), band, strip);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.3, plaque + strip);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += band * strip * lit * 1.1;');
  };
  m.customProgramCacheKey = () => 'story-post';
  return m;
}

/** Everything that shines, of all posts, in one mesh: the ring lies on the ground as it is, the diamond turns to the camera. */
function lightGeometry(THREE, landmarks, ground) {
  const pos = [], part = [], idx = [], N = 96, WIDE = 0.55; // part: ring = (across -1..1, along, id, 0), diamond = (across -1..1, up 0..1, id, 1)
  landmarks.forEach((l, id) => {
    const [x, y, z] = l.post, a = pos.length / 3;
    for (let i = 0; i <= N; i++) for (const s of [-1, 1]) {
      const w = (i / N) * 2 * Math.PI, r = ZONE + s * WIDE, X = x + Math.cos(w) * r, Z = z + Math.sin(w) * r;
      pos.push(X, ground(X, Z, y) + 0.05, Z); part.push(s, i / N, id, 0);
    }
    for (let i = 0; i < N; i++) { const k = a + i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    const b = pos.length / 3;
    for (const [u, v] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { pos.push(x, y + HEIGHT + 0.03, z); part.push(u, v, id, 1); }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 4)); g.setIndex(idx);
  return g;
}

function lightMaterial(THREE, map, n) {
  const rows = rowsFor(n);
  return new THREE.ShaderMaterial({
    uniforms: { map: { value: map }, uLit: { value: new Float32Array(n) }, uTime: { value: 0 }, uMove: { value: 1 } },
    vertexShader: `
      attribute vec4 aPart; uniform float uLit[${n}]; uniform float uTime, uMove;
      varying vec4 vPart; varying float vOn, vBeat;
      void main() {
        int id = int(aPart.z + 0.5);
        vec3 p = position; vPart = aPart; float d = distance(cameraPosition.xz, position.xz), t = uTime + aPart.z * 1.7;
        vBeat = 1.0 + 0.16 * uMove * sin(t * 1.9);
        vOn = uLit[id] * (1.0 - smoothstep(aPart.w > 0.5 ? 200.0 : 90.0, aPart.w > 0.5 ? ${REACH}.0 : 150.0, d));
        if (aPart.w > 0.5) { // it keeps its size on the screen from 12 m on, and its lower tip above the head of a rider who rides straight at it
          vec2 to = normalize(cameraPosition.xz - position.xz + vec2(1e-4));
          float s = 0.46 * clamp(d / 12.0, 1.0, 14.0), tip = clamp(cameraPosition.y + 0.035 * d - position.y, 0.25, 0.9 + 0.08 * d);
          float mid = tip + 0.58 * s, up = aPart.y * (mid + s); // the picture reaches from the top of the post to above the diamond
          p += vec3(to.y, 0.0, -to.x) * aPart.x * s + vec3(0.0, up, 0.0);
          vPart.y = (up - mid) / s - 0.035 * uMove * sin(t * 1.3);
        }
        vec4 seen = viewMatrix * vec4(p, 1.0); seen.xyz *= 0.99; // the streets are pulled towards the eye too (BIAS and GROUND_OFFSET in roads/index.js)
        gl_Position = vOn > 0.004 ? projectionMatrix * seen : vec4(0.0, 0.0, -2.0, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D map; varying vec4 vPart; varying float vOn, vBeat;
      void main() {
        vec3 red = vec3(0.80, 0.012, 0.018), warm = vec3(1.0, 0.17, 0.055); vec4 c;
        if (vPart.w < 0.5) {
          float r = abs(vPart.x), w = fwidth(vPart.x), line = 1.0 - smoothstep(0.1, 0.1 + max(w, 0.05), r);
          float glow = exp(-r * r * 9.0) * smoothstep(1.0, 0.7, r);
          c = vec4(warm * (line * 1.5 + glow * 0.42 * vBeat), line * 0.92);
        } else {
          vec2 q = vPart.xy; float d = abs(q.x) + abs(q.y), w = max(fwidth(d), 0.004);
          float body = 1.0 - smoothstep(0.58 - w, 0.58, d), rim = body * smoothstep(0.5 - w, 0.5, d);
          float book = body * step(abs(q.x), 0.36) * step(abs(q.y), 0.36) * texture2D(map, vec2(0.5 + q.x * 0.62, 0.5 + q.y * 0.62 * ${(TW / TH).toFixed(4)}) / vec2(${COLS}.0, ${rows}.0) + vec2(0.0, ${((rows - 1) / rows).toFixed(4)})).r;
          vec3 solid = mix(mix(red * 1.05, warm * 1.25, rim * 0.8), vec3(1.0, 0.97, 0.93), book);
          float halo = exp(-max(d - 0.58, 0.0) * 7.5) * (1.0 - body) * smoothstep(1.0, 0.72, length(q));
          float thread = exp(-q.x * q.x * 3200.0) * (1.0 - body) * step(q.y, 0.0); // down to the post
          c = vec4(solid * body + warm * (halo * 0.34 * vBeat + thread * 0.55), body);
        }
        gl_FragColor = c * vOn;
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -7, polygonOffsetUnits: -7, // over the streets' marks (-5)
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  });
}

/** posts.update(dt, lit): lit(landmark) = its story is still to be heard. hidden = no lights (clean pictures, the flight over the city). */
export function createPosts(ctx, landmarks, lit) {
  const { THREE, camera, renderer, collision, heightfield } = ctx, n = landmarks.length, G = {};
  const ground = (x, z, y) => collision?.groundAt(x, z, y + 1.2, G)?.y ?? heightfield.getHeight(x, z);
  const root = new THREE.Group(); root.name = 'story-posts';
  const map = makeAtlas(THREE, landmarks, renderer);
  const geometry = postGeometry(THREE), state = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
  const posts = new THREE.InstancedMesh(geometry, postMaterial(THREE, map, rowsFor(n)), n), m = new THREE.Matrix4();
  const on = Float32Array.from(landmarks, (l) => +lit(l));
  landmarks.forEach((l, i) => {
    posts.setMatrixAt(i, m.makeRotationY(-outlook(l)).setPosition(...l.post));
    state.setXYZ(i, (i + 1) % COLS, Math.floor((i + 1) / COLS), on[i]);
  });
  geometry.setAttribute('aPost', state);
  posts.name = 'story-posts:posts'; posts.castShadow = !!ctx.quality?.shadows; posts.receiveShadow = true; posts.frustumCulled = false;
  castUpTo(ctx, posts, 0);
  const lights = new THREE.Mesh(lightGeometry(THREE, landmarks, ground), lightMaterial(THREE, map, n)), u = lights.material.uniforms;
  lights.name = 'story-posts:lights'; lights.frustumCulled = false; lights.renderOrder = 4;
  root.add(posts, lights);
  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  return {
    object3D: root,
    /** How far it is lit, 0..1 */
    light: (l) => on[landmarks.indexOf(l)] ?? 0,
    update(dt, { hidden = false } = {}) {
      let near = false, shine = false;
      const { x, z } = camera.position;
      for (let i = 0; i < n; i++) {
        const l = landmarks[i], to = +lit(l);
        if (on[i] !== to) { on[i] = to > on[i] ? Math.min(to, on[i] + dt / 0.4) : Math.max(to, on[i] - dt / FADE); state.setZ(i, on[i]); state.needsUpdate = true; }
        if (Math.hypot(l.post[0] - x, l.post[2] - z) > REACH) continue;
        near = true; shine ||= on[i] > 0;
      }
      posts.visible = near; lights.visible = shine && !hidden;
      u.uLit.value.set(on); u.uTime.value = (u.uTime.value + dt) % 3600; u.uMove.value = still?.matches ? 0 : 1;
    },
    dispose() { root.removeFromParent(); geometry.dispose(); posts.material.dispose(); posts.dispose(); lights.geometry.dispose(); lights.material.dispose(); map.dispose(); },
  };
}
