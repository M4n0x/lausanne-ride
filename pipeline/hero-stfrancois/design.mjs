// Per-building design of the Place Saint-François hero models: which facade style goes on which LOD2 facet,
// and the special pieces. Facets are picked by outward heading (degrees clockwise from north) and position
// (mid point of the facet at its base), so the choice survives small LOD2 changes. Reference photos and the
// measurements behind the numbers: reports/hero-stfrancois/README.md.

const angDiff = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
const dist = (f, [x, z]) => Math.hypot(f.mid[0] - x, f.mid[1] - z);
const len = (f) => f.s[1] - f.s[0];
/** facet matcher: heading within tol, mid within r of `at`, length range */
const is = (f, { hd, at, r = 4, tol = 9, min = 0, max = 1e9 }) =>
  (hd == null || angDiff(f.hd, hd) <= tol) && (!at || dist(f, at) <= r) && len(f) >= min && len(f) <= max;
/** s-range spanned by all facets of a group (same orientation) */
function range(facets, q) {
  let a = Infinity, b = -Infinity;
  for (const f of facets) if (is(f, q)) { a = Math.min(a, f.s[0]); b = Math.max(b, f.s[1]); }
  return [a, b];
}

// ------------------------------------------------------------------ Église Saint-François (OSM way 44152109)
// Drawn whole by src/world/hero-stfrancois/church.js on the plan measured from the laser scan (church-plan.js): no surveyed walls or
// roofs are kept, only the spire is a special piece. build.mjs makes solid what stands outside the generic outline.
const church = {
  key: 'church', name: 'Église Saint-François', ids: [1011], osm: 'way/44152109', ground: 494.3, roof: 'tiles', model: true,
  extras() {
    // (w19: the laser scan: 1.77 m from the axis at 532, 1.0 at 539.5, its point at 548.6; ball 550.2, cock up to 554.6)
    return [{ kind: 'spire', x: -30.55, z: -621.75, y0: 530.9, y1: 548.6, r: 1.92, rot: 0.05, ball: 550.2, top: 554.6, plain: true }];
  },
};

// ------------------------------------------------------------------ Hôtel des Postes (OSM way 50345435)
const poste = {
  key: 'poste', name: 'Hôtel des Postes', ids: [1075], osm: 'way/50345435', ground: 493.8,
  // the hall in the yard (roof at 499.6 in the LOD2 body and on the photo of 2023) is pulled down: open deck at the level of the square in the
  // laser points of 2025. The house itself stands in a scaffold there (floors every 2.0 m up to 532.8): its eaves are not to be corrected after them
  moved: { from: [498.8, 499.65], to: 494.45 },
  noGap: [[-91.5, -576.5, -90, -575], [-103, -536, -98.5, -531]], // footways round the north-west and west-rear corners run on the wall line
  style(f, { facets }) {
    const north = { hd: 13, at: [-52.6, -570.4], r: 2, min: 40 };
    if (is(f, north) && f.y[1] > 510) { const [a, b] = range(facets, { ...north, min: 60 }); return { kind: 'poste', a, b, pav: 11.75, bays: 13 }; }
    const west = { hd: 283, at: [-93, -555], r: 2, min: 40 };
    // The north-west pavilion is a facet of its own (3.5 m in front): it shares the west front's bay grid, and the
    // part of the main wall behind it is hidden. The strip above the eave between the pavilions is a plain attic.
    const pavNW = { hd: 283, at: [-89.5, -572.6], r: 2, min: 10 };
    if (f.y[1] > 510 && (is(f, west) || is(f, pavNW))) {
      const [a, b] = range(facets, west), style = { kind: 'poste', a, b, pav: 11.0, bays: 6 };
      return is(f, west) && f.d < 213.5 ? { ...style, hidden: [-544.1, -531.5] } : style;
    }
    if (is(f, { hd: 283, at: [-95, -546.6], r: 2, min: 10 }) && f.y[0] > 514) return { kind: 'attic' };
    const east = { hd: 103, tol: 6 };
    if (is(f, east) && f.mid[0] > -25 && f.y[1] > 510) { const [a, b] = range(facets.filter((g) => g.mid[0] > -25 && g.y[1] > 510), east); return { kind: 'poste', a, b, pav: 11.0, bays: 6 }; }
    if (is(f, { hd: 193, at: [-61.3, -532.8], min: 50 })) return { kind: 'plain', floor: 3.8, y0: 495.2, bay: 3.6, w: 1.4 };
    if (f.y[1] > 505 && len(f) > 8) return { kind: 'plain', floor: 4.2, y0: f.y[0] + 0.6, bay: 3.8, w: 1.5, cornice: false, surround: false };
    if (f.y[1] < 500.5 && f.y[1] > 494.9 && len(f) > 15) return { kind: 'plain', floor: 4.6, y0: Math.max(f.y[0], 482.3) + 0.5, bay: 4.0, w: 2.2 };
    return null;
  },
  extras({ facets }) {
    // tall stone chimneys on the north slope (photos: four stacks between the pavilions), two on the west
    const f = facets.find((g) => is(g, { hd: 13, at: [-52.6, -570.4], r: 2, min: 60 }));
    // the open sides of the yard (a fence is a guess: the laser shows none, the outline of the house stops riders there)
    const Y = (s, t) => [+(-62 + 0.97451 * s - 0.22435 * t).toFixed(2), +(-548 + 0.22435 * s + 0.97451 * t).toFixed(2)];
    const ex = [{ kind: 'siteFence', y: 494.45, p: [Y(-31.2, 15.2), Y(-31.2, 23.2), Y(38.8, 23.2), Y(38.8, 15.2)] }];
    if (f) {
      const [nx, nz] = f.n, d = f.d;
      const P = (s, c) => [nx * (d + c) + nz * s, nz * (d + c) - nx * s];
      const L = f.s[1] - f.s[0];
      for (const t of [0.185, 0.385, 0.615, 0.815]) {
        const [x, z] = P(f.s[0] + L * t, -3.4);
        ex.push({ kind: 'chimney', x, z, y0: 514.5, y1: 524.6, w: 1.25, d: 0.8, h: Math.atan2(-nx, nz) });
      }
    }
    return ex;
  },
};

// ------------------------------------------------------------------ Banque Cantonale Vaudoise (OSM way 53159460)
const bcv = {
  key: 'bcv', name: 'Banque Cantonale Vaudoise', ids: [1131], osm: 'way/53159460', ground: 494.4,
  noGap: [[0, -530, 40, -510]], // the lane behind the bank passes along (and through) the rear annex walls
  style(f, { facets }) {
    const front = { hd: 14, at: [27.4, -550.3], r: 2, min: 50 };
    if (is(f, front)) return { kind: 'bcv', bays: 4, center: 11.6, centerSkip: true };
    if (is(f, { hd: 14, at: [28.1, -552.6], r: 1.5, max: 14 }) && f.y[1] > 514) return { kind: 'bcv', only: 'center' };
    if (is(f, { hd: 280, at: [-2.6, -544.7], min: 20 })) return { kind: 'bcv', bays: 4 };
    if (is(f, { hd: 102, at: [53.6, -535.5], r: 2, min: 12 })) return { kind: 'bcv', bays: 2 };
    if (is(f, { hd: 102, at: [53.3, -534.4], r: 2 }) && f.y[0] > 500) return { kind: 'bcv', bays: 2, upper: true };
    // rounded east bay (exedra): 2 m facets around x 54–60, z −541…−530, up to 503.8
    if (f.mid[0] > 52.5 && f.mid[1] > -541.5 && f.mid[1] < -529.5 && len(f) < 3 && f.y[1] < 504.5) return { kind: 'bcvApse' };
    if (is(f, { hd: 185, at: [23.5, -529.9], min: 40 })) return { kind: 'plain', floor: 3.6, y0: 494.9, bay: 4.4, w: 1.5 };
    if (len(f) > 8 && f.y[1] > 495) return { kind: 'plain', floor: 3.35, y0: f.y[0] + 1.0, bay: 3.3, w: 1.3 };
    void facets;
    return null;
  },
  // Rue de la Grotte building passage (OSM way 550669838, tunnel=building_passage, a two-way street with
  // sidewalks) under the rear annex, x 11.3 → 28.7, z −526.6 → −518.6 (visual QA gare-w11-06 / gare-w12-05):
  // - the walls over its two mouths stand more than 2.6 m from the footprint, which is open there → `own`, not the nearest ring (the
  //   triangle added by hand before left a slit across the front once the mouth had moved, w19);
  // - an LOD2 partition 0.6 m inside the west mouth (x ≈ 11.6–12.2, up to 490.19) leaves only a 1.7 m door
  //   across the carriageway, with sky slits beside it → dropped (trimWall);
  // - the passage ceiling is a downward face, which the pipeline drops with the roof undersides → a stone
  //   soffit from the west head (490.2) to the east head (491.44) (extras), its edges a few cm above the heads and
  //   behind the facades: 2 cm below, it left a slit of sky over the lintel (visual QA gare-w15-17).
  own: true,
  trimWall: (f) => f.y[1] < 491 && f.y[0] < 480 && f.mid[0] > 10.5 && f.mid[0] < 12.6 && f.mid[1] > -526.2 && f.mid[1] < -519.8 && (angDiff(f.hd, 95) < 12 || angDiff(f.hd, 5) < 12),
  extras() {
    return [
      { kind: 'dome', x: 25.6, z: -542.6, y0: 524.6, r: 3.2, h: 2.1 },
      { kind: 'soffit', pts: [[11.38, 490.24, -526.7], [10.84, 490.24, -519.6], [28.36, 491.48, -518.6], [28.86, 491.48, -525.7]] },
      // jamb reveals: the west-mouth jambs and the passage side walls don't quite meet (sky slits beside the mouth);
      // they begin behind the facade, further out they stood in front of it as two fins
      { kind: 'soffit', pts: [[11.36, 484.5, -526.66], [12.4, 484.5, -526.58], [12.4, 490.3, -526.58], [11.36, 490.3, -526.66]] },
      { kind: 'soffit', pts: [[10.83, 484.5, -519.62], [11.9, 484.5, -519.68], [11.9, 490.3, -519.68], [10.83, 490.3, -519.62]] },
    ];
  },
};

// ------------------------------------------------------------------ Place Saint-François 16, UBS (OSM way 50345444)
const ubs = {
  key: 'ubs', name: 'Place Saint-François 16 (UBS)', ids: [1070], osm: 'way/50345444', ground: 492.6, roof: 'tiles',
  style(f) {
    if (is(f, { hd: 13, at: [-121.6, -588], r: 2, min: 25 })) return { kind: 'ubs' };
    if (is(f, { hd: 292, at: [-140.6, -584.5], r: 2 })) return { kind: 'ubs', side: true, bays: 3 };
    if (is(f, { hd: 96, at: [-107.3, -567.8], r: 2 })) return { kind: 'ubs', side: true, bays: 8 };
    if (len(f) > 8 && f.y[1] > 495) return { kind: 'plain', floor: 3.4, y0: Math.max(f.y[0], 477) + 1.2, bay: 3.4, w: 1.3 };
    return null;
  },
  extras({ facets }) {
    const f = facets.find((g) => is(g, { hd: 13, at: [-121.6, -588], r: 2, min: 25 }));
    if (!f) return [];
    const [nx, nz] = f.n, d = f.d;
    const P = (s, c) => [nx * (d + c) + nz * s, nz * (d + c) - nx * s];
    const L = f.s[1] - f.s[0];
    const ex = [];
    for (const t of [0.255, 0.745]) { const [x, z] = P(f.s[0] + L * t, -2.6); ex.push({ kind: 'chimney', style: 'brick', x, z, y0: 510, y1: 516.6, w: 1.0, d: 0.75, h: Math.atan2(-nx, nz) }); }
    // portico columns stand in front of the facade line → colliders
    return ex;
  },
  colliders({ facets }) {
    const f = facets.find((g) => is(g, { hd: 13, at: [-121.6, -588], r: 2, min: 25 }));
    if (!f) return [];
    const [nx, nz] = f.n, d = f.d;
    const P = (s, c) => [nx * (d + c) + nz * s, nz * (d + c) - nx * s];
    const pier = 4.2, a = f.s[0] + pier, b = f.s[1] - pier, n = 7;
    const out = [];
    for (let k = 0; k < n; k++) {
      const [x, z] = P(a + ((b - a) * (k + 0.5)) / n, 0.55);
      out.push({ kind: 'circle', x: +x.toFixed(2), z: +z.toFixed(2), r: 0.5, yMin: 492.0, yMax: 501.0, id: `ubs-portico:${k}` });
    }
    return out;
  },
};

export const BUILDINGS = [church, poste, bcv, ubs];

/** Chapelle de Guillaume Tell on the Esplanade de Montbenon (visual QA flon-w12-14), hand-built in
 *  src/world/hero-stfrancois/chapel.js: the footprint under `at` gives the frame and size, `frontHd` picks the
 *  porch side (LOD2 gable protrusion, south-south-west), `eave` is the LOD2 eave/cornice (492.2–492.4 m) and the
 *  apex is the footprint top (500.0 m). Photo: Commons File:Chapelle_de_Guillaume_Tell.JPG (CC BY-SA 3.0, Sissssou). */
export const CHAPEL = { key: 'tell', name: 'Chapelle de Guillaume Tell', at: [-661.5, -757.5], frontHd: 198, porch: 0.35, eave: 492.4 };

// ------------------------------------------------------------------ roof skirts (generic buildings kept)
// 992: the mansard-roofed block with the two corner turrets above Grand-Pont / Rue Pichard (−222, −632). Its LOD2
// top is a set of loose slabs; build.mjs closes their open edges down to the roof below. color: the dark
// brown-grey of its mansard (sRGB).
export const SKIRTS = [{ id: 992, name: 'mansard block above Grand-Pont', above: 519.5, min: 1.0, color: '#5a4c46' }];
