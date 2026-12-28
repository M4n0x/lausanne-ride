// The story posts as they are built (src/world/landmarks/posts.js). Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { loadJSON } from '../src/core/assets.js';
import { createPosts } from '../src/world/landmarks/posts.js';

const { landmarks } = await loadJSON('landmarks/landmarks.json');

/** The posts on a canvas that only remembers what was written where. */
function build(list) {
  const canvas = { width: 0, height: 0 }, texts = [];
  const pen = { font: '', save() {}, restore() {}, translate() {}, scale() {}, fill() {}, fillRect() {}, measureText(t) { return { width: t.length * parseFloat(/(\d+)px/.exec(this.font)[1]) * 0.68 }; }, fillText(text, x, y) { texts.push({ text, x, y }); } };
  globalThis.document = { createElement: () => Object.assign(canvas, { getContext: () => pen }) };
  globalThis.Path2D = class {};
  try {
    const posts = createPosts({ THREE, camera: new THREE.PerspectiveCamera(), heightfield: { getHeight: () => 0 } }, list, () => true);
    return { canvas, texts, mesh: posts.object3D.getObjectByName('story-posts:posts'), lights: posts.object3D.getObjectByName('story-posts:lights') };
  } finally { delete globalThis.document; delete globalThis.Path2D; }
}

/** Columns and rows by which the shaders of the posts and of the diamond divide the picture. */
function grid({ mesh, lights }) {
  const sh = { vertexShader: '#include <common>\n#include <begin_vertex>', fragmentShader: '' };
  mesh.material.onBeforeCompile(sh);
  const post = /vTile = vec2\(.*\/ (\d+)\.0, .*\/ (\d+)\.0\)/.exec(sh.vertexShader), book = /\/ vec2\((\d+)\.0, (\d+)\.0\) \+ vec2\(0\.0, ([\d.]+)\)/.exec(lights.material.fragmentShader);
  return { post: post.slice(1).map(Number), book: book.slice(1).map(Number) };
}

test('every panel has its name on it, however many stories there are (Parc de Milan and Montriond, the 20th and 21st, were empty)', () => {
  const more = Array.from({ length: 12 }, (_, i) => ({ ...landmarks[i], id: `more-${i}`, name: `Encore ${i}` }));
  for (const list of [landmarks.slice(0, 3), landmarks, [...landmarks, ...more]]) {
    const b = build(list), { post: [cols, rows], book } = grid(b), w = b.canvas.width / cols, h = b.canvas.height / rows, at = b.mesh.geometry.attributes.aPost, taken = new Set(['0,0']);
    assert.deepEqual([w, h], [192, 256], `${list.length} stories: ${b.canvas.width} x ${b.canvas.height} in ${cols} x ${rows}`);
    assert.deepEqual(book.slice(0, 2), [cols, rows], 'the diamond finds its book in the same picture'); assert.ok(Math.abs(book[2] - (rows - 1) / rows) < 1e-3);
    list.forEach((l, i) => {
      const x = at.getX(i), y = at.getY(i), key = `${x},${y}`;
      assert.ok(x < cols && y < rows, `${l.name}: its panel reads beside the picture (${key} of ${cols} x ${rows})`);
      assert.ok(!taken.has(key), `${l.name}: a place of its own`); taken.add(key);
      const here = b.texts.filter((t) => t.x >= x * w && t.x < (x + 1) * w && t.y > y * h && t.y < (y + 1) * h).map((t) => t.text);
      assert.equal(here.slice(0, -1).join(' '), l.name.toUpperCase()); assert.equal(here.at(-1), 'Lausanne');
    });
  }
});
