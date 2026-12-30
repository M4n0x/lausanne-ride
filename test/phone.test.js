// Who gets the page for phones, and that a phone downloads nothing of the game for it.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join('\n');

/** The scripts in the head, run in a browser with this pointer and screen → what they decide and what they start to load */
function open({ coarse, mouse, width, height }) {
  const asked = [], window = { matchMedia: true, fetch: true };
  const matchMedia = (q) => ({ matches: { '(pointer: coarse)': coarse, '(any-pointer: fine)': mouse }[q] });
  const document = { createElement: () => ({}), head: { appendChild: (l) => asked.push(l.href) } };
  const fetch = (url) => { asked.push(url); return Promise.resolve({ ok: false }); };
  new Function('window', 'matchMedia', 'screen', 'document', 'fetch', scripts)(window, matchMedia, { width, height }, document, fetch);
  return { phone: window.__caPhone, asked };
}

test('a phone gets the page, a computer the game', () => {
  const who = {
    phone: [{ coarse: true, mouse: false, width: 390, height: 844 }, true],
    'phone with a pen': [{ coarse: true, mouse: true, width: 412, height: 915 }, true],
    tablet: [{ coarse: true, mouse: false, width: 820, height: 1180 }, true],
    'tablet with a trackpad': [{ coarse: true, mouse: true, width: 820, height: 1180 }, false],
    'laptop with a touch screen': [{ coarse: false, mouse: true, width: 1280, height: 800 }, false],
    computer: [{ coarse: false, mouse: true, width: 1920, height: 1080 }, false],
  };
  for (const [name, [device, phone]] of Object.entries(who)) assert.equal(open(device).phone, phone, name);
});

test('a phone loads its picture, a computer the first picture and the ground', () => {
  assert.deepEqual(open({ coarse: true, mouse: false, width: 390, height: 844 }).asked, ['./phone.webp']);
  assert.deepEqual(open({ coarse: false, mouse: true, width: 1920, height: 1080 }).asked, ['./data/opening.webp', './data/terrain/meta.json']);
  assert.ok(fs.statSync(path.join(ROOT, 'public/phone.webp')).size < 200_000);
});

test('what a phone loads imports nothing of the game', () => {
  const seen = new Set(), follow = (file) => {
    if (seen.has(file)) return;
    seen.add(file);
    if (!file.endsWith('.js')) return;
    for (const [, to] of fs.readFileSync(path.join(ROOT, file), 'utf8').matchAll(/^(?:import|export)\s(?:[^'"();]*?\sfrom\s)?['"]([^'"]+)['"]/gm)) follow(to.startsWith('.') ? path.join(path.dirname(file), to) : to);
  };
  assert.match(html, /<script type="module" src="\.\/src\/start\.js">/);
  follow('src/start.js'); follow('src/ui/phone.js');
  assert.deepEqual([...seen].sort(), ['src/lang/de.js', 'src/lang/en.js', 'src/lang/fr.js', 'src/lang/index.js', 'src/start.js', 'src/ui/base.css', 'src/ui/dom.js', 'src/ui/lang-switch.js', 'src/ui/phone.css', 'src/ui/phone.js']);
});
