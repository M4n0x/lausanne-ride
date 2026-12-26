// House number plates (w19): the blue enamel plate of Lausanne with white figures beside each street door, one instanced mesh, one draw call.
// public/data/buildings/numbers.bin.gz (pipeline/buildings/numbers.mjs):
//   'CMN1', u32 n, u32 bytes of the texts, the texts (latin1, one per line, each once), then columns: n × u8 doors since the last plate
//   (255: 255 and go on with the next byte), n × u8 side + 1, n × u8 text low, n × u8 text high
// The doors are counted in the order of details.bin.gz (kind 3): place, heading and house are theirs (details.js picks the plates with them).

export const NUMBERS_FILE = 'buildings/numbers.bin.gz';
export const GLYPHS = '0123456789abcdefghirst';
export const MAX_CHARS = 6, SEEN = 60, HEIGHT = 0.2;      // m from the camera; m
const FADE = 8, COLS = 8, ROWS = 4, CW = 48, CH = 80, MAX = 1200;

/** Width of a plate in metres: upright for one or two figures, wider for more. */
export const plateWidth = (n) => Math.max(0.15, 0.03 + 0.068 * n);

export function encodeNumbers(plates) {
  const list = plates.slice().sort((a, b) => a.door - b.door), texts = [...new Set(list.map((p) => p.text))].sort();
  const id = new Map(texts.map((t, i) => [t, i])), head = new TextEncoder().encode(texts.join('\n')), step = [];
  let last = 0;
  for (const p of list) { let d = p.door - last; last = p.door; while (d >= 255) { step.push(255); d -= 255; } step.push(d); }
  const out = new Uint8Array(12 + head.length + step.length + 3 * list.length), dv = new DataView(out.buffer);
  out.set([67, 77, 78, 49]);
  dv.setUint32(4, list.length, true); dv.setUint32(8, head.length, true);
  out.set(head, 12);
  let o = 12 + head.length;
  out.set(step, o); o += step.length;
  for (const f of [(p) => p.side + 1, (p) => id.get(p.text) & 255, (p) => id.get(p.text) >> 8]) { out.set(list.map(f), o); o += list.length; }
  return out;
}

/** [{ door, side, text }], door: the how-manieth street door of details.bin.gz */
export function parseNumbers(buf) {
  const b = new Uint8Array(buf), dv = new DataView(buf), n = dv.getUint32(4, true), t = dv.getUint32(8, true);
  if (String.fromCharCode(...b.subarray(0, 4)) !== 'CMN1') throw new Error('numbers: bad magic');
  const texts = new TextDecoder().decode(b.subarray(12, 12 + t)).split('\n'), out = [];
  let o = 12 + t, door = 0;
  for (let i = 0; i < n; i++) { while (b[o] === 255) { door += 255; o++; } door += b[o++]; out.push({ door, side: 0, text: '' }); }
  for (let i = 0; i < n; i++) { out[i].side = b[o + i] - 1; out[i].text = texts[b[o + n + i] | (b[o + 2 * n + i] << 8)]; }
  return out;
}

/** A text as two numbers of three glyphs each (5 bits a glyph + 1, 0 = none): exact in a float. */
export function packText(text) {
  const c = [0, 0];
  for (let i = 0; i < Math.min(text.length, MAX_CHARS); i++) c[i < 3 ? 0 : 1] += (GLYPHS.indexOf(text[i]) + 1) * 32 ** (i % 3);
  return c;
}

/** Middle of a plate on the wall: beside the door at the height of the eyes, or over it. */
export function plateSpot(x, y, z, h, w, side, chars, out = {}) {
  const u = side * (w / 2 + 0.06 + plateWidth(chars) / 2), off = side ? 0.012 : 0.03;
  out.x = x + Math.cos(h) * u + Math.sin(h) * off; out.z = z + Math.sin(h) * u - Math.cos(h) * off; out.y = y + (side ? 1.9 : 2.62);
  return out;
}

export function createNumbers(THREE) {
  const canvas = document.createElement('canvas'), g = canvas.getContext('2d');
  canvas.width = COLS * CW; canvas.height = ROWS * CH;
  g.fillStyle = '#000'; g.fillRect(0, 0, canvas.width, canvas.height);
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.font = `bold ${CH * 0.82}px "Times New Roman", Times, serif`;
  [...GLYPHS].forEach((c, i) => {
    g.save(); g.translate((i % COLS + 0.5) * CW, (Math.floor(i / COLS) + 0.82) * CH);
    const w = g.measureText(c).width; if (w > CW * 0.86) g.scale(CW * 0.86 / w, 1);
    g.fillText(c, 0, 0); g.restore();
  });
  const atlas = new THREE.CanvasTexture(canvas);
  atlas.flipY = false; atlas.anisotropy = 4;
  const geo = new THREE.PlaneGeometry(1, 1).rotateY(Math.PI);                 // faces −z, like the doors
  const text = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage);   // glyphs, how many, width
  geo.setAttribute('aText', text);
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.28, metalness: 0 });
  mat.customProgramCacheKey = () => 'house-numbers-v1';
  mat.onBeforeCompile = (s) => {
    s.uniforms.uGlyphs = { value: atlas };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aText;\nflat varying vec4 vText;\nvarying vec2 vPl;')
      .replace('#include <begin_vertex>', /* glsl */`#include <begin_vertex>
        vText = aText; vPl = vec2(0.5 - position.x, 0.5 - position.y);
        transformed *= smoothstep(0.0, ${FADE.toFixed(1)}, ${SEEN.toFixed(1)} - distance(cameraPosition, instanceMatrix[3].xyz));`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uGlyphs;\nflat varying vec4 vText;\nvarying vec2 vPl;')
      .replace('#include <color_fragment>', /* glsl */`{
        vec2 m = (vPl - 0.5) * vec2(vText.w, ${HEIGHT.toFixed(2)}), e = vec2(0.5 * vText.w, ${(HEIGHT / 2).toFixed(3)}) - abs(m);
        float n = vText.z, cw = min(0.068, (vText.w - 0.024) / n), px = m.x / cw + 0.5 * n, i = floor(px);
        vec2 gx = dFdx(vec2(m.x / cw, vPl.y * 1.4)), gy = dFdy(vec2(m.x / cw, vPl.y * 1.4));
        float three = i < 2.5 ? vText.x : vText.y, code = mod(floor(three / pow(32.0, mod(i, 3.0)) + 0.01), 32.0) - 1.0;
        vec2 q = vec2(fract(px), (vPl.y - 0.5) * 1.4 + 0.5);
        float ink = 0.0;
        if (code > -0.5 && i > -0.5 && i < n && q.y > 0.0 && q.y < 1.0) {
          vec2 cell = vec2(mod(code, ${COLS}.0), floor(code / ${COLS}.0)), k = vec2(${COLS}.0, ${ROWS}.0);
          ink = textureGrad(uGlyphs, (cell + clamp(q, 0.02, 0.98)) / k, gx / k, gy / k).r;
        }
        float w = fwidth(m.y) + 1e-5, b = min(e.x, e.y), rim = smoothstep(0.004 - w, 0.004 + w, b) * (1.0 - smoothstep(0.007 - w, 0.007 + w, b));
        diffuseColor.rgb = mix(vec3(0.012, 0.055, 0.42), vec3(0.86, 0.87, 0.86), max(ink, rim * 0.9));
      }`);
  };
  const mesh = new THREE.InstancedMesh(geo, mat, MAX);
  mesh.name = 'buildings-numbers'; mesh.count = 0; mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = true;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), s = new THREE.Vector3(), at = {};
  return {
    mesh,
    clear() { mesh.count = 0; },
    add(D, i, { side, text: t }) {
      if (mesh.count >= MAX) return;
      const k = mesh.count++, w = plateWidth(t.length);
      plateSpot(D.x[i], D.y[i], D.z[i], D.h[i], D.w[i], side, t.length, at);
      m4.compose(p.set(at.x, at.y, at.z), q.setFromAxisAngle(up, -D.h[i]), s.set(w, HEIGHT, 1)).toArray(mesh.instanceMatrix.array, 16 * k);
      text.array.set([...packText(t), t.length, w], 4 * k);
    },
    done() {
      for (const [a, n] of [[mesh.instanceMatrix, 16], [text, 4]]) { a.clearUpdateRanges(); a.addUpdateRange(0, mesh.count * n); a.needsUpdate = true; }
      mesh.visible = mesh.count > 0;
    },
    dispose() { geo.dispose(); mat.dispose(); atlas.dispose(); mesh.dispose(); },
  };
}
