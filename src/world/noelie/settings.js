// Language, voice and subtitles, remembered on this computer.
const STORE = 'ca-monte:noelie';
export const LANGUAGES = [['fr', 'Français'], ['de', 'Deutsch'], ['en', 'English']];

export function readSettings({ storage, languages = [], param = null } = {}) {
  let kept = {};
  try { kept = JSON.parse(storage?.getItem(STORE) ?? '{}') ?? {}; } catch { /* blocked or broken: the defaults */ }
  const known = (l) => LANGUAGES.some(([k]) => k === l);
  const own = languages.map((l) => String(l).slice(0, 2).toLowerCase()).find(known);
  return {
    lang: known(param) ? param : known(kept.lang) ? kept.lang : own ?? 'en',
    voice: kept.voice !== false,
    subtitles: kept.subtitles !== false,
  };
}
export function writeSettings(storage, s) {
  try { storage?.setItem(STORE, JSON.stringify(s)); } catch { /* private mode */ }
}
