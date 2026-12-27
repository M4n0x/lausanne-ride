// What pavements are made of (render.json `pavements`, measured by pipeline/roads/pavements.py): asphalt nearly everywhere, setts, slabs or
// gravel where they really lie, each with the tone the aerial photo has. No three.js: runs in the street worker and in the tests.

export const SURFACE = { slabs: 0, asphalt: 1, setts: 2, gravel: 3 };
const LETTER = { P: SURFACE.slabs, S: SURFACE.setts, G: SURFACE.gravel };
const OF = { asphalt: SURFACE.asphalt, paved: SURFACE.asphalt, concrete: SURFACE.asphalt, metal: SURFACE.asphalt, sett: SURFACE.setts, cobblestone: SURFACE.setts,
  unhewn_cobblestone: SURFACE.setts, gravel: SURFACE.gravel, fine_gravel: SURFACE.gravel, compacted: SURFACE.gravel };

/** A vertex tag (build.js Geo.tag) that says surface and tone; negative, so no street's tag is ever one. tone: 0 not measured, 1 … 20. */
export const tagOf = (surface, tone = 0) => -(1 + surface + 4 * tone);
export const surfaceOf = (tag) => (-tag - 1) & 3;
export const toneOf = (tag) => (-tag - 1) >> 2;
/** How pale: times the median of the carriageways (0 stays 0: not measured). */
export const paleness = (tone) => (tone ? Math.exp(0.07 * (tone - 7)) : 0);
export const ASPHALT = tagOf(SURFACE.asphalt);

const tag = (letter, tone) => tagOf(letter ? LETTER[letter] : SURFACE.asphalt, tone.charCodeAt(0) - 97);
/** "k60Sf" → [[60, tag], [Infinity, tag]]: a side of a street from its start on */
export const stretches = (text) => [...(text || 'a').matchAll(/([PSG]?)([a-u])([\d.]*)/g)].map(([, f, t, to]) => [to ? +to : Infinity, tag(f, t)]);
const list = (text) => (text || '').split(' ').filter(Boolean).map((c) => stretches(c)[0][1]);

/** The joints that lie at a point of the way (the file has decimetres) exactly there: one row of corners, not two. */
function atPoints(made, P) {
  if (made.length < 2) return made;
  const cum = [0];
  for (let i = 2; i < P.length; i += 2) cum.push(cum[cum.length - 1] + Math.hypot(P[i] - P[i - 2], P[i + 1] - P[i - 1]));
  return made.map(([to, t]) => [cum.find((s) => Math.abs(s - to) < 0.08) ?? to, t]);
}

/** → { side(way, 1 right | -1 left): stretches, foot(way): tag of a path of its own, gravel(way): of a way of gravel (0: not measured), corners: [tag], islands: [tag] } */
export function pavements(data) {
  const usual = stretches('a'), kept = new Map();
  return {
    side({ id, pts }, side) {
      const key = `${id}/${side}`;
      if (!kept.has(key)) kept.set(key, data?.ways?.[id] ? atPoints(stretches(data.ways[id][side > 0 ? 1 : 0]), pts) : usual);
      return kept.get(key);
    },
    foot(w) {
      const own = data?.foot?.[w.id];
      return own ? stretches(own)[0][1] : tagOf(w.surface ? OF[w.surface] ?? SURFACE.slabs : SURFACE.asphalt);
    },
    gravel({ id }) {
      const own = data?.foot?.[id], tone = own ? toneOf(stretches(own)[0][1]) : 0;
      return tone ? tagOf(SURFACE.gravel, tone) : 0;
    },
    corners: list(data?.corners), islands: list(data?.islands),
  };
}
