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
const TOWER = { x0: -35.6, x1: -25.9, z0: -626.6, z1: -616.9 };
const inTower = (x, z) => x > TOWER.x0 && x < TOWER.x1 && z > TOWER.z0 && z < TOWER.z1;
const church = {
  key: 'church', name: 'Église Saint-François', ids: [1011], osm: 'way/44152109', ground: 494.3, roof: 'tiles',
  style(f, { facets }) {
    if (is(f, { hd: 273, at: [-71.2, -612.7], min: 12 })) return { kind: 'west' };
    if (is(f, { hd: 274, at: [-71.4, -605.7], max: 10 })) return { kind: 'gothic', bays: 1, sill: 2.6, w: 1.6, lights: 2, buttress: false };
    if (is(f, { hd: 185, at: [-53.4, -602.3], min: 25 }) && f.y[0] > 497) return { kind: 'gothic', bays: 6, sill: 6.2, headGap: 1.2, w: 1.9, lights: 2, butH: 17.5, butW: 0.8, butP: 0.5, plinth: false };
    if (is(f, { hd: 185, at: [-55.3, -600], min: 25 }) && f.y[1] < 500) return { kind: 'gothic', bays: 6, sill: 1.0, headGap: 0.9, w: 1.0, lights: 1, butH: 4.6, butW: 1.0, butP: 1.5, eave: false };
    if (is(f, { hd: 185, at: [-34.3, -595.4], max: 12 })) return { kind: 'porch' };
    if (is(f, { hd: 4, at: [-53.5, -619.4], min: 25 }) && f.y[0] > 500) return { kind: 'gothic', bays: 6, sill: 9.0, headGap: 1.2, w: 1.9, lights: 2, buttress: false, plinth: false };
    if (is(f, { hd: 4, at: [-52.9, -619.4], min: 25 })) return { kind: 'gothic', bays: 6, sill: 3.0, headGap: 1.4, w: 1.9, lights: 2, butH: 17.5, butW: 0.8, butP: 0.6 };
    if (f.hd < 15 || f.hd > 350) if (f.mid[1] < -622 && f.y[1] < 508 && len(f) > 5) return { kind: 'gothic', bays: Math.max(1, Math.round(len(f) / 5)), sill: 2.2, headGap: 1.0, w: 1.3, lights: 2, buttress: false };
    // choir: polygon sides east of x = −25
    if (f.mid[0] > -25.5 && f.y[1] > 512.5 && f.y[1] < 514 && len(f) > 2.2 && len(f) < 6) return { kind: 'choir', oculus: len(f) > 3.5 };
    // tower faces: belfry stage
    if (inTower(f.mid[0], f.mid[1]) || is(f, { hd: 93, at: [-26.8, -612.5], r: 1 })) {
      if (len(f) > 3.5 && f.y[1] > 527) {
        if (is(f, { hd: 93, at: [-26.8, -612.5], r: 1 })) return { kind: 'belfry', a: 617.2, b: 626.0 };
        return { kind: 'belfry' };
      }
    }
    void facets;
    return null;
  },
  // tower top: the LOD2 parapet faces are levelled at 530.5; the LOD2 spire, cones and platform are replaced
  fixFacet(f) {
    const tower = inTower(f.mid[0], f.mid[1]) || is(f, { hd: 93, at: [-26.8, -612.5], r: 1 });
    if (!tower || f.y[1] < 527.5 || f.y[0] > 529.5) return;
    for (let i = 1; i < f.tris.length; i += 2) if (f.tris[i] > 52790 && f.tris[i] < 53100) f.tris[i] = 53050;
    f.y[1] = Math.max(...f.tris.filter((_, i) => i % 2)) / 100;
  },
  // tower walls that start at the belfry top (parapet stubs and a vertical sliver of the LOD2 spire) are
  // replaced by the platform, turrets and spire
  trimWall: (f) => inTower(f.mid[0], f.mid[1]) && f.y[0] > 528.3,
  trimRoof: ([x, y, z]) => inTower(x, z) && y > 529.9,
  extras() {
    const ex = [];
    ex.push({ kind: 'platform', poly: [[-35.1, -626.1], [-26.4, -626.1], [-26.4, -617.2], [-35.1, -617.2]], y: 530.5 });
    for (const [x, z] of [[-27.75, -618.35], [-33.85, -618.65], [-33.55, -624.95], [-27.65, -624.55]]) ex.push({ kind: 'turret', x, z, y0: 530.5, yb: 532.7, y1: 536.2, r: 0.85 });
    ex.push({ kind: 'spire', x: -30.75, z: -621.55, y0: 530.9, y1: 546.6, r: 2.15, rot: 0.05 });
    return ex;
  },
};

const POSTE_BOX = [-64, -566, -46, -558];
const inBox = (x, z, [x0, z0, x1, z1]) => x > x0 && x < x1 && z > z0 && z < z1;
// ------------------------------------------------------------------ Hôtel des Postes (OSM way 50345435)
const poste = {
  key: 'poste', name: 'Hôtel des Postes', ids: [1075], osm: 'way/50345435', ground: 493.8,
  // LOD2 has a 16 × 3.6 m box at 526.8–530.4 m over the main roof (which is at 515–519 m there) with nothing
  // under it: it floated over the roof in game (visual QA stfrancois-02), so it is dropped
  trimWall: (f) => f.y[0] > 526 && inBox(f.mid[0], f.mid[1], POSTE_BOX),
  trimRoof: ([x, y, z]) => y > 526 && inBox(x, z, POSTE_BOX),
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
    const ex = [];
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
  // - the LOD2 west face lacks the triangle between the passage head (490.18) and the 501.89 eave: a sky hole
  //   right above the street → added back;
  // - an LOD2 partition 0.6 m inside the west mouth (x ≈ 11.6–12.2, up to 490.19) leaves only a 1.7 m door
  //   across the carriageway, with sky slits beside it → dropped (trimWall);
  // - the passage ceiling is a downward face, which the pipeline drops with the roof undersides → a stone
  //   soffit from the west head (490.2) to the east head (491.44) (extras), its edges a few cm above the heads and
  //   behind the facades: 2 cm below, it left a slit of sky over the lintel (visual QA gare-w15-17);
  // - the east face lacks the triangle between its passage head (491.44) and the 501.91 eave → added back.
  fixFacet(f) {
    if (is(f, { hd: 94, at: [28.7, -523.2], r: 1.5 })) {
      const [nx, nz] = f.n;
      for (const [x, y, z] of [[28.26, 501.91, -516.95], [28.62, 491.44, -521.6], [29.21, 501.91, -529.44]]) f.tris.push(Math.round((x * nz - z * nx) * 100), Math.round(y * 100));
      return;
    }
    if (!is(f, { hd: 274, at: [11.2, -524.6], r: 1.5 })) return;
    const [nx, nz] = f.n;
    const S = ([x, z]) => Math.round((x * nz - z * nx) * 100);
    for (const [x, y, z] of [[11.66, 501.89, -530.93], [10.71, 501.89, -518.28], [10.81, 490.18, -519.61]]) f.tris.push(S([x, z]), Math.round(y * 100));
  },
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
