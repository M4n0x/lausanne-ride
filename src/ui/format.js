// Pure formatting helpers for the HUD (Node-safe, no DOM). Owner: hud agent.

import { t, has } from '../lang/index.js';

const MINUS = '\u2212'; // typographic minus
const THIN = '\u2009';  // thin space before units / percent (Swiss typesetting)

/** Speed in km/h (integer, absolute — walking backwards still reads positive). */
export function speedKmh(ms) {
  if (!Number.isFinite(ms)) return 0;
  return Math.round(Math.abs(ms) * 3.6);
}

/** Road grade in percent from a pitch angle (radians, + = nose up). Clamped to ±99. */
export function gradeFromPitch(pitch) {
  if (!Number.isFinite(pitch)) return 0;
  const g = Math.tan(Math.max(-1.4, Math.min(1.4, pitch))) * 100;
  return Math.max(-99, Math.min(99, g));
}

/**
 * Format a grade in percent: '+8 %', '−3 %', '0 %'. Values within ±0.5 % read as 0 (no '−0').
 * Returns { text, sign } where sign is 1 uphill, -1 downhill, 0 flat.
 */
export function formatGrade(gradePct) {
  const r = Math.round(Number.isFinite(gradePct) ? gradePct : 0);
  if (r === 0) return { text: `0${THIN}%`, sign: 0, value: 0 };
  const sign = r > 0 ? 1 : -1;
  return { text: `${sign > 0 ? '+' : MINUS}${Math.abs(r)}${THIN}%`, sign, value: r };
}

/** Altitude above sea level in metres: '528 m'. */
export function formatAltitude(y) {
  if (!Number.isFinite(y)) return '—';
  return `${Math.round(y)}${THIN}m`;
}

/** Heading (radians clockwise from north) → { deg 0..359, cardinal 'N'|'NE'|… in the language of the game }. */
export function compassFromHeading(h) {
  const v = Number.isFinite(h) ? h : 0;
  let deg = Math.round(((v * 180) / Math.PI) % 360);
  if (deg < 0) deg += 360;
  if (deg === 360) deg = 0;
  return { deg, cardinal: t('compass').split(' ')[Math.round(deg / 45) % 8] };
}

/** Distance: '80 m', '1.2 km'. */
export function formatDistance(m) {
  if (!Number.isFinite(m)) return '';
  if (m < 950) return `${Math.max(10, Math.round(m / 10) * 10)}${THIN}m`;
  return `${(m / 1000).toFixed(1).replace('.', t('decimal'))}${THIN}km`;
}

/** Nice label for a loading-progress key ('layer:buildings' / 'buildings' / 'Terrain'). Quarters keep their names. */
const PLACES = { 'hero-ouchy': 'Ouchy', 'hero-gare': 'Gare', 'hero-stfrancois': 'Saint-François', 'hero-palud': 'Palud', 'hero-flon': 'Flon', galerie: 'Galerie Saint-François', noelie: 'Noélie' };
export function progressLabel(raw) {
  if (!raw) return '';
  const key = String(raw).replace(/^layer:/, ''), id = key.toLowerCase();
  if (has(`load.${id}`)) return t(`load.${id}`);
  return PLACES[id] ?? key.charAt(0).toUpperCase() + key.slice(1);
}
