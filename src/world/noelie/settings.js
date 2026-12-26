// Voice and subtitles, remembered on this computer. Her language is the game's: src/lang/index.js.
const STORE = 'ca-monte:noelie';

export function readSettings({ storage } = {}) {
  let kept = {};
  try { kept = JSON.parse(storage?.getItem(STORE) ?? '{}') ?? {}; } catch { /* blocked or broken: the defaults */ }
  return { voice: kept.voice !== false, subtitles: kept.subtitles !== false };
}
export function writeSettings(storage, s) {
  try { storage?.setItem(STORE, JSON.stringify(s)); } catch { /* private mode */ }
}
