// Who walks past: which avatar, what colour their clothes are, how tall, how fast, what they carry. Owner: people agent.
// Node-safe.
//
// makeLook(seed, { age, shopping }) → { look0: [avatar, top, bottom, thing], look1: [seed, walk clip, bits, 0], scale,
//   height (m), speed (m/s), child, elderly, female }. Colours are packed sRGB 0xRRGGBB, −1 = as photographed.

/** Bits of look1[2]: things carried (crowd.js adds PHONE for people who stand and type). */
export const BIT = { PACK: 1, BAG: 2, PHONE: 1 << 15 };

export function rng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// --- cloth palettes (sRGB of real cloth: white shirts about 0.7 linear, black about 0.02) ------
const PALE = ['#dfddd6', '#d9d2c3', '#c9d3db', '#e0cfc4', '#cfd6c6', '#d8c9d2'];
const MID = ['#8f949a', '#a9b9c9', '#7f9a86', '#b98f7a', '#b7a07a', '#93a7b8', '#a98a9a', '#c2a35a'];
const DEEP = ['#2b3a55', '#26272b', '#4b5a41', '#6e2f34', '#33505f', '#5a4a3c', '#3f3f46', '#2f5148'];
const BRIGHT = ['#a04a44', '#4a6f94', '#b5854a', '#4a7565', '#b87069', '#bfa060', '#6f668f'];
const DENIM = ['#3b4f6e', '#4c6286', '#5d7699', '#2a3346', '#6f84a3', '#3a3d45'];
const CHINO = ['#a89a7c', '#8d8064', '#2c3447', '#5f615e', '#5e5a3f', '#b3a78d', '#35353a', '#7d6248'];
const DARK = ['#26262a', '#2c3140', '#3a3631', '#2f3a35'];
const KIDS = ['#b2504a', '#4b7ba6', '#c9ab58', '#649a72', '#c58b9f', '#dfddd6', '#7268a0', '#4a8a8f'];
const THINGS = ['#25272b', '#3a3f4a', '#6a5038', '#4c5a3b', '#7a2f31', '#2f4766', '#8f7f64', '#6b6f75'];
const BAGS = ['#b9966a', '#a8653a', '#d9d6cf', '#2a5e3c', '#8a2f31', '#2f3a55'];

/**
 * The avatars in the order of avatars.bin.gz (pipeline/people/avatars/people.py). w: how often; top / bottom: colours the
 * garment also comes in; own: how often it keeps the photographed colour; pack: can wear a backpack (no long hair).
 */
export const PEOPLE = [
  { id: 'Female_Adult_01', cls: 'f', w: 8, own: 0.25, top: [...PALE, ...MID, ...BRIGHT], bottom: DENIM },
  { id: 'Female_Adult_02', cls: 'f', w: 6, own: 0.3, top: [...PALE, ...MID], bottom: [...DENIM, ...DARK, '#7a5a44'] },
  { id: 'Female_Adult_05', cls: 'f', w: 5, own: 0.2, top: [...PALE, ...MID, '#3f3f46', '#33505f'], bottom: DENIM },
  { id: 'Female_Adult_08', cls: 'f', w: 9, own: 0.25, top: [...PALE, ...MID, ...BRIGHT, ...DEEP], bottom: DENIM },
  { id: 'Female_Adult_12', cls: 'f', w: 5, own: 0.2, top: [...DEEP, '#6f747a'], bottom: [...DENIM, ...DARK], pack: true },
  { id: 'Female_Adult_13', cls: 'f', w: 7, own: 0.35, top: [...DEEP, '#8f8a80'], bottom: [...DENIM, ...DARK], pack: true },
  { id: 'Female_Adult_17', cls: 'f', w: 9, own: 0.25, top: [...PALE, ...MID, ...BRIGHT, ...DEEP], bottom: [...DENIM, '#b9c4cf', '#c9c1b0'], pack: true },
  { id: 'Female_Party_02', cls: 'f', w: 7, own: 0.4, top: [...DEEP, '#7a5560'], bottom: DARK },
  { id: 'Male_Adult_01', cls: 'm', w: 9, own: 0.3, top: [...PALE, ...MID], bottom: CHINO, pack: true },
  { id: 'Male_Adult_03', cls: 'm', w: 6, own: 0.5, old: true, top: ['#5a5650', '#3a4150', '#6b6455', '#4a4540'], bottom: [...DARK, '#5f615e'] },
  { id: 'Male_Adult_06', cls: 'm', w: 6, own: 0.1, top: [...DEEP, ...MID, ...PALE], bottom: [...DENIM, ...DARK], pack: true },
  { id: 'Male_Adult_08', cls: 'm', w: 7, own: 0.35, top: [...PALE, '#a9c3d9', '#8f949a', '#d0b8b4'], bottom: [...DARK, ...CHINO] },
  { id: 'Male_Adult_09', cls: 'm', w: 7, own: 0.3, top: [...DEEP, '#6f747a', '#7a5560'], bottom: DENIM, pack: true },
  { id: 'Male_Adult_12', cls: 'm', w: 7, own: 0.5, top: ['#3b4f6e', '#4b5a41', '#3a3d45', '#6a5038'], bottom: DENIM, pack: true },
  { id: 'Male_Adult_14', cls: 'm', w: 7, own: 0.3, old: true, top: [...PALE, ...MID], bottom: CHINO },
  { id: 'Male_Adult_16', cls: 'm', w: 8, own: 0.25, top: [...DEEP, ...MID, ...BRIGHT, ...PALE], bottom: DENIM, pack: true },
  { id: 'Business_Male_06', cls: 'm', w: 6, own: 0.5, top: [...PALE, '#b9c9d9'], bottom: DARK },
  { id: 'Female_Child_01', cls: 'cf', w: 5, own: 0.05, top: KIDS, bottom: [...DENIM, '#b9c4cf'], pack: true },
  { id: 'Male_Child_01', cls: 'cm', w: 5, own: 0.2, top: KIDS, bottom: [...DENIM, ...CHINO], pack: true },
];
/** Standing height of the avatars with shoes (m), by skeleton. */
export const AVATAR_HEIGHT = { f: 1.74, m: 1.815, cf: 1.43, cm: 1.434 };

const hex = (h) => parseInt(h.slice(1), 16);
/** No two identical shirts: brightness ± amt, a touch warmer or cooler. */
function vary(r, h, amt = 0.1) {
  const c = hex(h), k = 1 + (r() - 0.5) * 2 * amt, t = (r() - 0.5) * 8;
  const q = (v) => Math.max(0, Math.min(255, Math.round(v)));
  return q(((c >> 16) & 255) * k + t) * 65536 + q(((c >> 8) & 255) * k) * 256 + q((c & 255) * k - t);
}
const pick = (r, list) => list[Math.min(list.length - 1, Math.floor(r() * list.length))];

export function makeLook(seed, opts = {}) {
  const r = rng(seed * 2654435761);
  const u = r(), age = opts.age || (u < 0.1 ? 'child' : u < 0.26 ? 'elderly' : 'adult');
  const child = age === 'child';
  let tot = 0;
  const ok = PEOPLE.map((p) => { const fit = child ? p.cls.length === 2 : p.cls.length === 1 && (age !== 'elderly' || p.old || p.id === 'Female_Adult_02'); if (fit) tot += p.w; return fit; });
  let x = r() * tot, avatar = ok.lastIndexOf(true);
  for (let i = 0; i < PEOPLE.length; i++) if (ok[i]) { x -= PEOPLE[i].w; if (x <= 0) { avatar = i; break; } }
  const P = PEOPLE[avatar], female = P.cls.at(-1) === 'f', elderly = age === 'elderly';
  const gauss = () => (r() + r() + r() - 1.5) * 1.15;
  let height;
  if (child) height = 1.15 + r() * 0.35;
  else if (female) height = Math.max(1.55, Math.min(1.8, 1.67 + 0.055 * gauss() - (elderly ? 0.03 : 0)));
  else height = Math.max(1.66, Math.min(1.93, 1.795 + 0.06 * gauss() - (elderly ? 0.03 : 0)));

  const top = r() < P.own ? -1 : vary(r, pick(r, P.top));
  const bottom = r() < P.own ? -1 : vary(r, pick(r, P.bottom), 0.07);
  let bits = 0, thing = THINGS;
  if (P.pack && r() < (child ? 0.4 : 0.3)) bits |= BIT.PACK;
  else if (!child && r() < (opts.shopping ?? 0.08)) { bits |= BIT.BAG; thing = BAGS; }
  const speed = elderly ? 0.95 + 0.2 * r() : child ? 0.95 + 0.25 * r() : 1.15 + 0.3 * r();
  const walk = elderly || child || speed < 1.18 ? 2 : r() < 0.5 ? 0 : 1; // avatars.js WALKS
  return {
    look0: [avatar, top, bottom, vary(r, pick(r, thing))], look1: [seed & 0xffff, walk, bits, 0],
    avatar, cls: P.cls, walk, height, scale: height / AVATAR_HEIGHT[P.cls], speed, child, elderly, female,
  };
}
