// Appearance generator for the people of Lausanne on a summer afternoon. Owner: people agent. Node-safe.
//
// makeLook(seed, { ageBias }) → { look0: [top, bottom, shoe, accent] (packed sRGB 0xRRGGBB as floats),
//   look1: [skin, hair, styleBits, params], height (m), scale, speed (m/s), child, elderly }
// styleBits = variant group bits (body.js GROUP − 1) | pattern flags (FLAG); params packs morph weights
// and cut indices (see PARAM).
import { GROUP, HAIR_MASK } from './body.js';
export { HAIR_MASK };

// pattern flags live above the variant group bits (groups 1–16 → bits 0–15); all < 2^24 (exact in float32)
export const FLAG = { STRIPES: 1 << 16, PRINT: 1 << 17, SANDALS: 1 << 18, DARKSOLE: 1 << 19, BELT: 1 << 20, SOCKS: 1 << 21, BEARD: 1 << 22 };
// cut tables (shared with the shader): sleeve end (arm t), trouser end (leg t), torso hem y, skirt length
export const SLEEVES = [0.03, 0.2, 0.27, 0.52, 0.8];
export const LEGS = [0.0, 0.36, 0.47, 0.58, 0.8, 0.985];
export const HEMS = [0.86, 0.92, 0.975, 1.02];
export const SKIRTS = [0.62, 0.8, 1.0, 1.15];
export const SLEEVE = { TANK: 0, SHORT: 1, ELBOW: 2, ROLLED: 3, LONG: 4 };
export const LEG = { NONE: 0, SHORT: 1, SHORTS: 2, BERMUDA: 3, CAPRI: 4, LONG: 5 };
export const HEM = { LONG: 0, OUT: 1, TUCKED: 2, HIGH: 3 };

/** params = fem(0..15) + 16·wideQ(0..15) + 256·child(0..15) + 4096·sleeve + 32768·leg + 262144·hem + 2097152·skirt */
export function packParams({ fem, wide, child, sleeve, leg, hem, skirt }) {
  const q = (v, lo, hi) => Math.max(0, Math.min(15, Math.round(((v - lo) / (hi - lo)) * 15)));
  return q(fem, 0, 1) + 16 * q(wide, -0.4, 1.2) + 256 * q(child, 0, 1) + 4096 * sleeve + 32768 * leg + 262144 * hem + 2097152 * skirt;
}
export function unpackParams(p) {
  const fem = (p % 16) / 15, wide = -0.4 + ((Math.floor(p / 16) % 16) / 15) * 1.6, child = (Math.floor(p / 256) % 16) / 15;
  return { fem, wide, child, sleeve: Math.floor(p / 4096) % 8, leg: Math.floor(p / 32768) % 8, hem: Math.floor(p / 262144) % 8, skirt: Math.floor(p / 2097152) % 4 };
}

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

const hex = (h) => parseInt(h.slice(1), 16);
function pick(r, list) { // list of [weight, value]
  let tot = 0;
  for (const [w] of list) tot += w;
  let x = r() * tot;
  for (const [w, v] of list) { x -= w; if (x <= 0) return v; }
  return list[list.length - 1][1];
}
// jitter an sRGB colour in brightness / hue a little (no two identical shirts)
function vary(r, h, amt = 0.08) {
  let c = typeof h === 'string' ? hex(h) : h;
  const k = 1 + (r() - 0.5) * 2 * amt;
  const t = (r() - 0.5) * amt * 40;
  const R = Math.max(0, Math.min(255, Math.round(((c >> 16) & 255) * k + t)));
  const G = Math.max(0, Math.min(255, Math.round(((c >> 8) & 255) * k)));
  const Bl = Math.max(0, Math.min(255, Math.round((c & 255) * k - t)));
  return R * 65536 + G * 256 + Bl;
}

// --- palettes (sRGB, real cloth albedo: no pure white / black) -------------------------------
const SKIN = [
  [30, '#e9c6ae'], [22, '#dcb294'], [14, '#cfa07f'], [10, '#bd8a66'], [8, '#a87553'], [6, '#8a5a3c'], [5, '#6e452d'], [3, '#553423'],
];
const HAIR = [
  [18, '#211b17'], [22, '#3a2a1f'], [16, '#55402c'], [10, '#7a5b3d'], [8, '#a3825a'], [6, '#c4a679'], [3, '#8c4a2a'], [2, '#5d2f1d'],
];
const GREY = ['#7f7b76', '#9b9791', '#b3b0aa'];
const TOP_M = [
  [16, '#e7e6e1'], [12, '#26272b'], [10, '#2b3a55'], [7, '#8f949a'], [6, '#a9c3d9'], [5, '#5d6b4b'], [4, '#7b2f35'],
  [4, '#d9c9aa'], [3, '#d7d0c1'], [3, '#3f6f9e'], [3, '#c9a43c'], [2, '#d98c6d'], [2, '#6d8fa8'], [2, '#ec9f9b'], [2, '#3d6e5a'],
];
const TOP_F = [
  [14, '#ebe9e3'], [10, '#232327'], [6, '#2d3a58'], [6, '#e8b9b5'], [5, '#a9c6dc'], [5, '#d6c4a3'], [4, '#b23b3b'], [4, '#e7d07c'],
  [4, '#8db08e'], [3, '#c8b6d8'], [3, '#f0e0c8'], [3, '#6f8fae'], [3, '#d47a55'], [2, '#4b7b6e'], [2, '#9b9ea3'],
];
const DENIM = ['#3b4f6e', '#4c6286', '#5d7699', '#2a3346', '#7e93b0', '#26282d'];
const CHINO = ['#c8b48e', '#a89a7c', '#2c3447', '#6b6d6a', '#5e5a3f', '#d8d1c0', '#28282b', '#8a6a4b'];
const SHORTS_F = ['#e9e7e1', '#2a2a2e', '#7891b3', '#d9c8a6', '#c96f62', '#5b7a5a'];
const DRESS = ['#ece9e1', '#212126', '#2c3a5c', '#b8413e', '#e3c768', '#8fb0c9', '#d99ea0', '#5d7b5f', '#c7a9cf', '#e9d6b8', '#a75d3a'];
const SHOES = [[30, '#e4e2dc'], [12, '#26262a'], [8, '#7d6a55'], [6, '#c9c1b0'], [5, '#3a4a66'], [4, '#9a3d36'], [4, '#5f6f7b'], [3, '#d7c39b']];
const ACCENT = ['#25272b', '#3a3f4a', '#7a5a3c', '#4c5a3b', '#8a2f31', '#2f4766', '#b9a27f', '#6b6f75', '#c55a36', '#d8d2c4'];
const SHOPBAG = ['#e8792c', '#e8792c', '#e05a21', '#b9966a', '#e9e7e2', '#2a5e3c'];

/**
 * @param seed integer
 * @param opts.age 'child' | 'adult' | 'elderly' | undefined (random)
 * @param opts.shopping probability of carrying a shopping bag (city centre)
 */
export function makeLook(seed, opts = {}) {
  const r = rng(seed * 2654435761);
  const age = opts.age || pick(r, [[10, 'child'], [74, 'adult'], [16, 'elderly']]);
  const female = r() < 0.52;
  const child = age === 'child', elderly = age === 'elderly';
  const gauss = () => (r() + r() + r() - 1.5) * 1.15;
  let height;
  if (child) height = 1.0 + r() * 0.55;
  else if (female) height = Math.max(1.52, Math.min(1.82, 1.655 + 0.065 * gauss() - (elderly ? 0.03 : 0)));
  else height = Math.max(1.6, Math.min(1.96, 1.785 + 0.07 * gauss() - (elderly ? 0.03 : 0)));
  const childW = child ? Math.min(1, (1.55 - height) / 0.5 + 0.35) : 0;
  const fem = female ? (child ? 0.25 : 0.75 + 0.25 * r()) : (r() * 0.12);
  let wide = child ? -0.25 + 0.3 * r() : Math.max(-0.4, Math.min(1.2, 0.1 + 0.33 * gauss() + (elderly ? 0.2 : 0)));

  const skin = vary(r, pick(r, SKIN), 0.04);
  let hairC = pick(r, HAIR);
  if (elderly) hairC = GREY[Math.floor(r() * 3)];
  else if (!child && r() < 0.06) hairC = GREY[Math.floor(r() * 2)];
  const hairCol = vary(r, hairC, 0.06);

  let bits = 0;
  const g = (k) => { bits |= 1 << (k - 1); };
  // hair
  if (female) {
    g(pick(r, [[24, GROUP.HAIR_LONG], [12, GROUP.HAIR_WAVY], [17, GROUP.HAIR_BOB], [14, GROUP.HAIR_PONY], [13, GROUP.HAIR_BUN],
      [5, GROUP.HAIR_CURLY], [skin < 0x9a7050 ? 6 : 1, GROUP.HAIR_AFRO], [elderly ? 20 : 4, GROUP.HAIR_SHORT], [elderly ? 6 : 1, GROUP.HAIR_CROP]]));
  } else {
    const h = pick(r, [[34, GROUP.HAIR_SHORT], [elderly ? 6 : 18, GROUP.HAIR_QUIFF], [elderly ? 10 : 14, GROUP.HAIR_CROP], [elderly ? 26 : 8, 0],
      [6, GROUP.HAIR_CURLY], [skin < 0x9a7050 ? 6 : 1, GROUP.HAIR_AFRO], [child ? 0 : 3, GROUP.HAIR_BOB], [child ? 0 : 2, GROUP.HAIR_BUN]]);
    if (h) g(h);
    if (!elderly && r() < (child ? 0.15 : 0.08)) { g(GROUP.CAP); if (!h || h === GROUP.HAIR_AFRO || h === GROUP.HAIR_QUIFF) { bits &= ~HAIR_MASK; g(GROUP.HAIR_SHORT); } }
  }
  let beard = 0;
  if (!female && !child && r() < (elderly ? 0.3 : 0.26)) beard = FLAG.BEARD;

  // clothes
  let top = vary(r, pick(r, female ? TOP_F : TOP_M));
  let bottom, sleeve, leg, hem, skirt = 2, shoe, flags = 0;
  sleeve = pick(r, [[55, SLEEVE.SHORT], [10, SLEEVE.ELBOW], [12, SLEEVE.ROLLED], [female ? 14 : 6, SLEEVE.TANK], [elderly ? 18 : 6, SLEEVE.LONG]]);
  hem = pick(r, [[50, HEM.OUT], [25, HEM.TUCKED], [female ? 12 : 4, HEM.HIGH], [10, HEM.LONG]]);
  if (female && !child && r() < (elderly ? 0.22 : 0.3)) { // dress
    g(GROUP.SKIRT);
    bottom = top = vary(r, DRESS[Math.floor(r() * DRESS.length)]);
    leg = LEG.NONE; hem = HEM.LONG; skirt = Math.floor(r() * 4);
    if (r() < 0.35) flags |= FLAG.PRINT;
    if (sleeve === SLEEVE.LONG || sleeve === SLEEVE.ROLLED) sleeve = SLEEVE.SHORT;
  } else if (female && r() < 0.14) { // skirt + top
    g(GROUP.SKIRT);
    bottom = vary(r, pick(r, [[3, DENIM[1]], [3, '#2a2a2e'], [2, '#d9c8a6'], [2, '#ece9e1'], [1, '#7d3b3b'], [1, '#5f7a99']]));
    leg = LEG.NONE; skirt = Math.floor(r() * 3);
    hem = HEM.TUCKED;
  } else {
    const kind = female
      ? pick(r, [[22, 'shorts'], [26, 'jeans'], [12, 'trousers'], [10, 'capri'], [8, 'leggings']])
      : pick(r, [[elderly ? 25 : 44, 'shorts'], [32, 'jeans'], [elderly ? 35 : 18, 'chinos'], [6, 'bermuda']]);
    if (kind === 'shorts') { leg = female ? (r() < 0.6 ? LEG.SHORT : LEG.SHORTS) : (r() < 0.6 ? LEG.SHORTS : LEG.BERMUDA); bottom = vary(r, female ? (r() < 0.45 ? DENIM[Math.floor(r() * 3) + 2] : SHORTS_F[Math.floor(r() * SHORTS_F.length)]) : (r() < 0.25 ? DENIM[Math.floor(r() * 3)] : CHINO[Math.floor(r() * CHINO.length)])); }
    else if (kind === 'bermuda') { leg = LEG.BERMUDA; bottom = vary(r, CHINO[Math.floor(r() * CHINO.length)]); }
    else if (kind === 'capri') { leg = LEG.CAPRI; bottom = vary(r, r() < 0.5 ? DENIM[Math.floor(r() * 4)] : CHINO[Math.floor(r() * CHINO.length)]); }
    else if (kind === 'leggings') { leg = r() < 0.5 ? LEG.CAPRI : LEG.LONG; bottom = vary(r, '#1f1f23', 0.04); }
    else if (kind === 'jeans') { leg = LEG.LONG; bottom = vary(r, DENIM[Math.floor(r() * DENIM.length)], 0.05); }
    else { leg = LEG.LONG; bottom = vary(r, CHINO[Math.floor(r() * CHINO.length)]); }
    if (hem === HEM.TUCKED && r() < 0.6) flags |= FLAG.BELT;
  }
  if (!(bits & (1 << (GROUP.SKIRT - 1))) && r() < 0.1) flags |= FLAG.STRIPES;
  else if (r() < 0.06) flags |= FLAG.PRINT;
  if (child) { top = vary(r, ['#d9473f', '#3f7fc4', '#f0c94a', '#5aa36a', '#e48fb0', '#f2f0ea', '#6b5fb5'][Math.floor(r() * 7)]); }

  shoe = vary(r, pick(r, SHOES), 0.05);
  if (r() < (female ? 0.28 : 0.1) && leg !== LEG.LONG) { flags |= FLAG.SANDALS; shoe = vary(r, pick(r, [[3, '#6b4a32'], [2, '#26262a'], [2, '#c9b28c'], [1, '#d8d2c4']])); }
  const lum = (((shoe >> 16) & 255) + ((shoe >> 8) & 255) + (shoe & 255)) / 3;
  if (lum < 120 && r() < 0.7) flags |= FLAG.DARKSOLE;
  if (!(flags & FLAG.SANDALS) && leg !== LEG.LONG && r() < 0.35) flags |= FLAG.SOCKS;

  // bags
  let accent = vary(r, ACCENT[Math.floor(r() * ACCENT.length)]);
  const pb = r();
  if (child ? pb < 0.35 : pb < 0.2) g(GROUP.BACKPACK);
  else if (pb < (female ? 0.48 : 0.3)) g(GROUP.CROSSBODY);
  if (r() < (opts.shopping ?? 0.08) && !child) { g(GROUP.SHOPBAG); if (!(bits & (1 << (GROUP.CAP - 1)))) accent = vary(r, SHOPBAG[Math.floor(r() * SHOPBAG.length)], 0.03); }

  const params = packParams({ fem, wide, child: childW, sleeve, leg, hem, skirt });
  const scale = height / 1.75 * (child ? 1 / (1 + 0.04 * childW) : 1);
  // walking speed: 1.1 – 1.5 m/s (elderly and children slower)
  const speed = elderly ? 0.95 + 0.25 * r() : child ? 1.05 + 0.3 * r() : 1.15 + 0.32 * r();
  return {
    look0: [top, bottom, shoe, accent],
    look1: [skin, hairCol, bits | flags | beard, params],
    height, scale, speed, child, elderly, female,
    hasShopBag: !!(bits & (1 << (GROUP.SHOPBAG - 1))),
  };
}

// close-up test row (index.js &peopleHeads): [female, age, hair group bits, seed] — every hair style
const hb = (g) => (g ? 1 << (g - 1) : 0);
export const HEAD_ROW = [
  [false, 'adult', hb(GROUP.HAIR_SHORT), 11], [true, 'adult', hb(GROUP.HAIR_LONG), 12], [false, 'adult', hb(GROUP.HAIR_QUIFF), 13],
  [true, 'adult', hb(GROUP.HAIR_BOB), 14], [false, 'elderly', 0, 15], [true, 'adult', hb(GROUP.HAIR_PONY), 16],
  [false, 'adult', hb(GROUP.HAIR_CROP), 17], [true, 'adult', hb(GROUP.HAIR_BUN), 18], [false, 'adult', hb(GROUP.HAIR_AFRO), 19],
  [true, 'adult', hb(GROUP.HAIR_CURLY), 20], [true, 'adult', hb(GROUP.HAIR_WAVY), 21], [false, 'elderly', hb(GROUP.HAIR_SHORT), 22],
];
