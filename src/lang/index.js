// The language of the whole game: every text on the screen, and Noélie (she listens with onLang). Switching works at once, without a reload.
//   t('hud.map')                     the text in the language of this moment
//   tr('hud.map')  (ui/dom.js)       a text node that follows every switch, for what is built only once
//   setLang('de'), onLang(fn)        switch, hear about it
// First choice: ?lang=fr|de|en (or ?noelie=…), then the last one made here, then the browser's, then English. Safe in Node.
import en from './en.js';
import fr from './fr.js';
import de from './de.js';

export const LANGUAGES = [['fr', 'Français'], ['de', 'Deutsch'], ['en', 'English']];
const WORDS = { fr, de, en };
const STORE = 'ca-monte:lang';
const known = (l) => LANGUAGES.some(([k]) => k === l);

export function pickLanguage({ asked = [], kept = null, languages = [] } = {}) {
  return asked.find(known) ?? (known(kept) ? kept : languages.map((l) => String(l).slice(0, 2).toLowerCase()).find(known) ?? 'en');
}

const page = typeof window !== 'undefined' && typeof document !== 'undefined';
const listeners = new Set();
let now = 'en';
if (page) {
  const q = new URLSearchParams(location.search);
  now = pickLanguage({ asked: [q.get('lang'), q.get('noelie')], kept: remembered(), languages: navigator.languages });
  document.documentElement.lang = now;
}

function remembered() {
  try {
    const l = localStorage.getItem(STORE);
    if (known(l)) return l;
    const old = JSON.parse(localStorage.getItem('ca-monte:noelie') ?? '{}')?.lang; // when only Noélie had a language
    if (known(old)) { localStorage.setItem(STORE, old); return old; }
  } catch { /* blocked or broken */ }
  return null;
}

export const lang = () => now;

export function setLang(l) {
  if (!known(l) || l === now) return;
  now = l;
  if (page) {
    document.documentElement.lang = l;
    try { localStorage.setItem(STORE, l); } catch { /* private mode */ }
  }
  for (const fn of [...listeners]) fn(l);
}

/** → stop listening */
export function onLang(fn) { listeners.add(fn); return () => listeners.delete(fn); }

/** French sets a space before : ; ! ? and never breaks the line there. */
const set = (s) => (now === 'fr' ? s.replace(/ ([:;!?])/g, '\u00a0$1') : s);

export function t(key, values = {}) {
  return set(WORDS[now][key] ?? en[key] ?? key).replace(/\{(\w+)\}/g, (all, k) => values[k] ?? all);
}
export const has = (key) => key in en;

/** The text on a sight's card. */
export const blurb = (landmark) => set(WORDS[now][`blurb.${landmark.id}`] ?? landmark.blurb ?? '');
