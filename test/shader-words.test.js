// A shader with a reserved word as a name does not compile, and everything drawn with it is missing in the game; no other test loads a shader (w28: "bool cast" took the stone off all hand-made houses).
// Words: OpenGL ES Shading Language 3.00, 3.9 "Keywords", the part reserved for later use, and "sample" and "buffer", which newer versions keep.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const WORDS = `attribute varying coherent volatile restrict readonly writeonly resource atomic_uint noperspective patch sample subroutine common partition active asm class union enum typedef template this goto inline noinline
  volatile public static extern external interface long short double half fixed unsigned superp input output hvec2 hvec3 hvec4 dvec2 dvec3 dvec4 fvec2 fvec3 fvec4 sampler3DRect filter sizeof cast namespace using buffer`.split(/\s+/).filter((w) => w !== 'attribute' && w !== 'varying'); // (three.js writes these two itself)
const TYPE = '(?:float|int|uint|bool|[biu]?vec[234]|mat[234](?:x[234])?|void|sampler\\w+)';

/** Names a piece of shader code gives to variables, parameters and functions. */
export function names(code) {
  const out = []; code = code.replace(/\/\/[^\n]*/g, ' ').replace(/\/\*[\s\S]*?\*\//g, ' ');
  for (const m of code.matchAll(new RegExp(`\\b${TYPE}\\s+([A-Za-z_]\\w*)`, 'g'))) {
    out.push(m[1]); let i = m.index + m[0].length, depth = 0; // further names after commas, outside of brackets
    if (/^\s*\(/.test(code.slice(i))) continue;
    for (; i < code.length && !(depth === 0 && /[;){]/.test(code[i])); i++) { if ('([{'.includes(code[i])) depth++; else if (')]}'.includes(code[i])) depth--; else if (code[i] === ',' && depth === 0) { const n = /^\s*([A-Za-z_]\w*)\s*[=,;[]/.exec(code.slice(i + 1)); if (n) out.push(n[1]); } }
  }
  return out;
}
const files = (d) => readdirSync(new URL(d, import.meta.url), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(`${d}${e.name}/`) : /\.(js|glsl)$/.test(e.name) ? [`${d}${e.name}`] : []));

test('the search finds names in declarations, lists and parameters', () => {
  assert.deepEqual(names('bool cast = pat > 6.15; float z = cast ? 1.8 : f(1.0, 2.0), half = 0.5; // int union\nvec3 mixed(vec2 q, float sample) { return vec3(q, sample); }'), ['cast', 'z', 'half', 'mixed', 'q', 'sample']);
});

test('no shader uses a reserved word as a name', () => {
  let n = 0; const bad = [];
  for (const f of files('../src/')) for (const [, code] of readFileSync(new URL(f, import.meta.url), 'utf8').matchAll(/`([^`]*)`/g)) {
    if (!new RegExp(`\\b${TYPE}\\s+\\w+\\s*[=;(]`).test(code)) continue;
    n++; for (const w of names(code)) if (WORDS.includes(w)) bad.push(`${f.slice(3)}: ${w}`);
  }
  assert.ok(n > 20, `only ${n} pieces of shader code found`); assert.deepEqual(bad, []);
});
