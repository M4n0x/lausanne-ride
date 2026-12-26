import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import en from '../src/lang/en.js';
import fr from '../src/lang/fr.js';
import de from '../src/lang/de.js';
import { LANGUAGES, pickLanguage, lang, setLang, onLang, t, blurb } from '../src/lang/index.js';
import { compassFromHeading, formatDistance, progressLabel } from '../src/ui/format.js';
import { firstMessage, listWords } from '../src/ui/stories.js';
import { ATTRIBUTION } from '../src/ui/credits.js';

const ROOT = new URL('../', import.meta.url).pathname;
const ALL = { en, fr, de };
const LANDMARKS = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data/landmarks/landmarks.json'))).landmarks;
const files = (dir) => fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(`${dir}/${f.name}`) : f.name.endsWith('.js') ? [`${dir}/${f.name}`] : []));
const holes = (s) => (s.match(/\{\w+\}/g) ?? []).sort().join();
const isStory = (k) => k.startsWith('blurb.');
const inEach = (fn) => { try { for (const [l] of LANGUAGES) { setLang(l); fn(l); } } finally { setLang('en'); } };

test('language: the address, then the last choice, then the browser, then English', () => {
  assert.equal(pickLanguage({ asked: ['de', 'fr'], kept: 'en', languages: ['fr'] }), 'de');
  assert.equal(pickLanguage({ asked: [null, 'off'], kept: 'fr', languages: ['de'] }), 'fr');
  assert.equal(pickLanguage({ kept: 'xx', languages: ['it-CH', 'de-CH', 'fr'] }), 'de');
  assert.equal(pickLanguage({ languages: ['it'] }), 'en');
  assert.equal(pickLanguage(), 'en');
  assert.equal(pickLanguage({ asked: ['constructor'] }), 'en');
});

test('words: every language has every text, with the same places for names and numbers', () => {
  const keys = Object.keys(en).sort();
  for (const [l, words] of Object.entries(ALL)) {
    assert.deepEqual(Object.keys(words).filter((k) => !isStory(k)).sort(), keys, l);
    for (const k of keys) assert.ok(words[k].trim() && holes(words[k]) === holes(en[k]), `${l} ${k}`);
  }
});

test('words: nothing left in English, Swiss spelling, no dash as a joint', () => {
  for (const l of ['fr', 'de']) for (const [k, s] of Object.entries(ALL[l])) {
    if (!k.startsWith('cr.')) assert.ok(!en[k] || s !== en[k] || en[k].split(' ').length < 3, `${l} ${k}: ${s}`);
    assert.ok(!/ß/.test(s), `${l} ${k}: ${s}`);
    assert.ok(!/\s[—–]\s/.test(s), `${l} ${k}: ${s}`);
  }
});

test('words: every text the game asks for exists, and none is left over', () => {
  const src = files('src').filter((f) => !f.startsWith('src/lang/')).map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8')).join('\n');
  const asked = new Set([...src.matchAll(/\b(?:t|tr)\((?:[^()]*\? )?'([\w.-]+)'|'((?:ctl|menu|tip|st|her|docks|ld|fly|hud|map|checkin|sound|help|problem|first|q)\.[\w.-]{2,})'/g)].map((m) => m[1] ?? m[2]));
  assert.ok(asked.size > 80, `${asked.size}`);
  assert.deepEqual([...asked].filter((k) => !(k in en)), [], 'missing');
  const spare = Object.keys(en).filter((k) => !asked.has(k) && !src.includes(`'${k}'`) && !/^(load|cr)\./.test(k));
  assert.deepEqual(spare, [], 'never used');
});

test('stories: every sight has its card in every language', () => {
  for (const l of LANDMARKS) for (const words of [fr, de]) assert.ok(words[`blurb.${l.id}`]?.length > 30, l.id);
  inEach((l) => { const s = blurb(LANDMARKS[0]); assert.equal(s, l === 'en' ? LANDMARKS[0].blurb : ALL[l][`blurb.${LANDMARKS[0].id}`]); });
  for (const words of [fr, de]) assert.equal(Object.keys(words).filter(isStory).length, LANDMARKS.length);
});

test('loading screen: every layer has a name in every language', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/world/layers.js'), 'utf8');
  const layers = [...new Set([...src.matchAll(/name: '([\w-]+)'/g)].map((m) => m[1]))];
  assert.ok(layers.length > 30);
  inEach((l) => { for (const n of [...layers, 'heightfield', 'imagery', 'flyover', 'warmup']) assert.ok(`load.${n}` in ALL[l] || /^[A-Z]/.test(progressLabel(n)) && !/^Hero|-[a-z]/.test(progressLabel(n)), `${l} ${n}: ${progressLabel(n)}`); });
});

test('credits: every source is explained in every language', () => {
  for (const a of ATTRIBUTION) for (const [l, words] of Object.entries(ALL)) assert.ok(words[`cr.${a.id}`] && (a.who || words[`cr.${a.id}.who`]), `${l} ${a.id}`);
});

test('switching: words, compass and numbers follow, listeners hear it once, nonsense is ignored', () => {
  const heard = [], off = onLang((l) => heard.push(l));
  setLang('fr'); setLang('fr'); setLang('xx'); assert.equal(lang(), 'fr');
  assert.equal(t('checkin.done', { name: 'Ouchy' }), 'Station validée\u00a0: Ouchy');
  assert.equal(compassFromHeading(-Math.PI / 2).cardinal, 'O'); assert.equal(formatDistance(1234), '1,2\u2009km');
  assert.equal(firstMessage(19, undefined), 'Roulez où vous voulez. 19 histoires à découvrir.');
  setLang('de'); assert.equal(compassFromHeading(Math.PI / 2).cardinal, 'O'); assert.equal(formatDistance(1234), '1.2\u2009km');
  assert.equal(listWords({ found: [], open: [{}, {}] }, undefined).lead, '0 von 2 gefunden. Keine Reihenfolge, keine Eile.');
  off(); setLang('en'); assert.deepEqual(heard, ['fr', 'de']);
  assert.equal(t('no.such.text'), 'no.such.text');
});
