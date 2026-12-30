// What a link to the game shows when somebody shares it, and what a search engine reads: the head of index.html, without any script run.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const file = (rel) => new URL(`../${rel}`, import.meta.url);
const html = fs.readFileSync(file('index.html'), 'utf8'), README = fs.readFileSync(file('README.md'), 'utf8');
const SITE = README.match(/\*\*Play: (\S+?)\*\*/)[1];
const meta = (key) => html.match(new RegExp(`<meta (?:name|property)="${key}" content="([^"]*)"`))?.[1];

/** Width and height as the JPEG itself says (its start-of-frame segment) */
function jpegSize(b) {
  assert.equal(b.readUInt16BE(0), 0xffd8, 'a JPEG');
  for (let i = 2; i < b.length; i += 2 + b.readUInt16BE(i + 2)) if ([0xc0, 0xc1, 0xc2].includes(b[i + 1])) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
  return null;
}

test('one address everywhere: README, canonical, shared link, structured data', () => {
  const data = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  assert.equal(html.match(/<link rel="canonical" href="([^"]+)"/)[1], SITE);
  assert.equal(meta('og:url'), SITE);
  assert.equal(data.url, SITE);
  assert.equal(data.image, meta('og:image'));
});

test('the picture is there, as large as the head says, and light enough for WhatsApp', () => {
  const image = meta('og:image');
  assert.ok(image.startsWith(SITE), image);
  const bytes = fs.readFileSync(file(`public/${image.slice(SITE.length)}`));
  assert.deepEqual(jpegSize(bytes), [+meta('og:image:width'), +meta('og:image:height')]);
  assert.ok(bytes.length < 300_000, `${bytes.length} bytes`);
  assert.equal(meta('twitter:card'), 'summary_large_image');
});

test('title and description fit into a search result', () => {
  const title = html.match(/<title>([^<]+)<\/title>/)[1];
  assert.ok(title.startsWith('Lausanne Ride') && title.length <= 60, `${title.length}: ${title}`);
  for (const key of ['description', 'og:description']) assert.ok(meta(key).length >= 70 && meta(key).length <= 155, `${key}: ${meta(key).length}`);
});

test('the icons are there', () => {
  const icons = [...html.matchAll(/<link rel="(?:icon|apple-touch-icon)" href="\.\/([^"]+)"/g)].map((m) => m[1]);
  assert.equal(icons.length, 3);
  for (const i of icons) assert.ok(fs.statSync(file(`public/${i}`)).size > 0, i);
});
