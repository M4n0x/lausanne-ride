# Fix round 5 (w12): shopfronts, signs and the façade shader

Owner: shopfronts / signs, plus `src/world/buildings/facade.js` this round. Port 4304, build `/tmp/fix5-shopfronts`.

- Before shots come from `/tmp/fix5-shopfronts-before`: the same public data with the HEAD `facade.js` and `shopfronts.js`.
- Views: `views.json` holds the ten finding spots; `views-near.json` adds two views per fix, 10 m along the heading each way.
- Shots: `before/` and `after/` for the finding spots, `before-near/` and `after-near/` for the nearby views.

## What changed

The façade shader now knows two things it didn't know before. The data is uploaded once and kept in GPU textures.

1. **Street level in front of each bay.** This is an R32F texture of the heightfield (every second vertex, 4 m, 625×750), uploaded once by `setStreetData`.
   - For each bay, `gS` is the highest street level 1.2 m in front of either bay edge, in façade metres.
   - Upper-floor windows whose sill would sit under the street are left out. Before, they were sliced.
   - The shop-window sill rises to `gS + 0.08`. When the street is too high for a fascia, the fascia is left out and the window head rises to `plinth − 0.35`. A shop window is drawn only if it keeps at least 1 m of glass.
   - Small ground-floor windows go where the street buries them.
2. **Where a shopfront panel stands.** This is an RG8 mask on the 2 m heightfield grid (1250×1500). `setPanelMask` writes it from the drawn panels every time `fill()` runs, so hidden buildings are respected.
   - Each cell stores the panel's heading (quantised to 253 steps) and the cell centre's offset from the wall line.
   - A bay is "behind a panel" only if three things hold: its centre or either edge falls in a marked cell, the wall faces the same way (dot > 0.9), and the wall is within 0.3 m of the panel line.
   - Such a bay gets no procedural shop window, arch, frame, fascia or small window. The decision is per bay, so a window is never cut where a mask cell ends.
3. **Fascia colours** are now muted Lausanne tones: charcoal, bronze, olive grey, slate, or the wall's own stone darkened. The old saturated red, blue and green are gone.
4. **Shopfront interiors.** `pipeline/buildings/shopfronts.mjs` now gives shoes, home and other shops shelves; clothing racks are kept only for clothes and sports. Panels were re-baked.

`FACADE_CACHE_KEY` is now `buildings-facade-v11`. `ctx.facadeStreet` (= `STREET_U`) is a tools handle: set `uBStOn.value = 0` to see the old floor-line ground floors.

## Status per finding

| id | status | before / after | notes |
|---|---|---|---|
| oldtown-w11-17 | fixed (shader part) | `before/oldtown-w11-17.png` / `after/…` | No buried windows or bands left on Rue Caroline. The door that disappeared in the after shot is instanced by `details.js` (buildings), since both builds share the same data. See *for buildings*. |
| stfrancois-w11-15 | fixed | `before/stfrancois-w11-15.png` / `after/…` | The arches and blue band behind Holy Cow are gone. |
| oldtown-w11-18 | fixed | `before/oldtown-w11-18.png` / `after/…` | No bands behind the Palud panels, and the shop windows are back. The street there runs 1.3 m above the floor line (old-town plinth 3.2 m), so the windows now start above the cobbles under a fascia-less head. |
| flon-w11-25 | fixed | `before/flon-w11-25.png` / `after/…` | The arches and red/green band behind POMPES FUNÈBRES are gone. |
| stfrancois-w11-17 | fixed | `before/stfrancois-w11-17.png` / `after/…` | The saturated stripe is gone, and the arched windows are lifted above the sloping pavement. |
| ouchy-w11-21 | fixed | `before/ouchy-w11-21.png` / `after/…` | The shop windows no longer run under the street. |
| stfrancois-w11-16 | fixed | `before/stfrancois-w11-16.png` / `after/…` | Sliced ground-floor windows are left out. The doors are from `details.js`; one more door now appears in that view (buildings). |
| gare-w11-21 | fixed | `before/gare-w11-21.png` / `after/…` | The Aïfé interior shows shelves instead of fashion racks. |
| gare-w11-11 | improved | `before/gare-w11-11.png` / `after/…` | The stripes are muted, and the fascia no longer runs behind "H Coiffure". The lettering overlap left over from w11 is gone, because the band it overlapped is gone. |
| oldtown-w11-10 | improved | `before/oldtown-w11-10.png` / `after/…` | There is no procedural window frame next to the panel. The panel box depth itself is unchanged. |
| stfrancois-w11-25, flon-w11-19, oldtown-w11-24 | not done | – | Out of time. The stippling on arched mullions is a sub-pixel mullion in `bOpening` and needs a wider fade. |
| gare-w11-20 | not done | – | Beige offices on Place de la Gare: a façade-variety item for a later round. |

Nearby views (`*-near*`) show no regressions. The only visible changes are muted or absent fascia bands on sloped bays and windows lifted above the street.

## Tests

- `node --test test/signs.test.js test/buildings-facade.test.js test/buildings-facade-hidden.test.js`: 17/17 pass, and 17/17 with `CI=true`.
- `npm test`: 328/330. The two failures are outside my files:
  - `corridor: sampled ways — steps ≤ 0.3 m…` (terrain)
  - `walls: no wall point on a rideable way surface` (walls)

## Budget

- **Draw calls:** unchanged (0 added). **Triangles:** unchanged.
- **GPU memory:** about 5.6 MB more. The street texture is R32F 625×750 (1.9 MB) and the panel mask is RG8 1250×1500 (3.75 MB).
- **Façade fragments:** 5 extra texture fetches per fragment (2 street, 3 mask), only in the façade branch.
- **No per-frame work.** The mask is rewritten only in `fill()`, which runs at load and on `buildings:hidden`. It reuses one Uint8Array and allocates nothing new.

## For buildings (`details.js` / `build.py`)

- **oldtown-w11-17:** the Rue Caroline street door is missing in the current data. It's the same in both of my builds, so the cause is in the data, not the shader.
- **flon-w11-29:** door leaves, and **slopes-w11-28:** the canopy that clips the Janz Sports sign. Both are building details; I didn't touch them.

## Part 2: w12 road-QA findings

The shots are in `p2-after/` and `p2-after-lum/`. `p2-compare/<id>.png` has the inspector's shot on top and mine below; my shots use the QA points in `views-p2.json`.

Shot timing: the views now set the camera 3.5 s after load. The first after shots fired before the shopfront panels had loaded, which made BARNES look panel-less.

### Changes

- **Signs (`pipeline/signs/build.py`):**
  - Blades are capped under the top of the wall they hang from (`top − 0.55`). Where that leaves too little head room, the blade is dropped and the fascia sign stays. Result: 52 blades lowered, 39 dropped.
  - Wall signs (`wall_band`) are also kept under the roof edge (`top − 0.12`). This matters on one-storey fronts.
  - The bake applies the same rendered-wall coverage rule as the panels (`wall_backed`), so `shopfronts.json` and the panels stay in step. 38 shopfronts were dropped; their signs stay.
  - Totals: 3104 signs and 1719 shopfront entries.
- **`pipeline/signs/floorlines.mjs`:** each result now includes `cov` = [a, b]. This is the longest run of the segment backed by the frontmost wall plane down to the ground floor. A triangle only counts if all three of its vertices lie within 0.35 m of that plane, so a wall turning away doesn't count.
- **`pipeline/buildings/shopfronts.mjs`:** runs in two passes.
  - Each panel is trimmed to its `cov` run (84 trimmed); a run under 1.9 m means no panel (7).
  - Each panel is moved onto the wall by the offset measured for its own segment, not the sign slot's offset (394 moved).
  - Result: 1712 panels.
- **`src/world/buildings/facade.js`** (cache key `buildings-facade-v12`): soft knee on plaster albedo. Linear luminance above 0.40 rises at a slope of 0.3, so white plaster ends up near sRGB 0.75.

### Status per finding

| id | status | notes |
|---|---|---|
| gare-w12-08 | fixed | The Sushizen front is a one-storey annex (wall top 437.54 m, blade at 438.4 m). The cause was systemic: blades were placed at first-floor height with no check against the wall top. The blade is gone and the board sits under the roof edge. 52 other blades were lowered and 39 dropped for the same reason. `p2-compare/gare-w12-08.png` |
| gare-w12-11 | fixed with the round-5 shader | BARNES SUISSE sits above its panel, with no arch or fascia behind it (`p2-after/gare-w12-11-barnes-front.png`, `p2-compare/gare-w12-11.png`). Bays without a panel still get procedural arches; the signs over them sit in the wall band under the sills. |
| ouchy-w12-08 | checked, no change | Veneta faces south onto Parc Olympique. The terrain at the wall is 389.3 m and the glazing starts there, so it is at grade. The grass bank is a terrain rise 2–5 m out (up to 390.6 m). If the terrain owner flattens the bank, the shopfront reads right; dropping shops on park-facing walls would also remove real POIs. |
| flon-w12-27 | fixed | Panel 946 (Rue Grand-Saint-Jean) stood 0.3 m proud of its wall and read as a fin at kerb angle. It is now on the wall (`p2-after/flon-w12-27-fixedcam.png`), and panels past wall corners or gaps are trimmed citywide. |
| stfrancois-w12-21 | not mine | The pole signs at Grand-Pont east are props (`src/world/props`), not the signs layer. **For props.** |
| ouchy-w12-32 | not mine | Parking meter "P" mirrored: props geometry/text. **For props.** |
| oldtown-w12-19 | partly | The knee darkens plaster on the façade shader (slopes block: mean 200 → 186). The white Bel-Air / Tunnel blocks barely change (196 → 194): their glare comes from pale frames and blinds, plus exposure. **For sky-light:** a softer highlight shoulder in tone mapping. |
| slopes-w12-28 | improved | Same knee on the cream façades. Deeper AO in window reveals is not done. |
| flon-w12-17, oldtown-w12-24, gare-w12-20 | not done | Out of time. Stippled mullions need a wider fade of the sub-pixel mullion in `bOpening`. Place de la Gare offices need façade variety. |
| oldtown-w12-14, flon-w12-22, stfrancois-w12-16, stfrancois-w12-18, gare-w12-21, ouchy-w12-18, oldtown-w12-18 | confirmed fixed in round 5 | These are the part-1 spots: `after/`, `after-near/`. |

### Tests and budget

- `node --test test/signs.test.js test/buildings-facade.test.js test/buildings-facade-hidden.test.js`: 17/17, also with `CI=true`.
- Full `npm test`: 337/337.
- Budget: no draw calls added. Panels went from 1766 at round-4 end to 1712, so slightly fewer triangles. The albedo knee is one dot product per façade fragment. No per-frame work.

### Part 2b: the façade.js items handed over from buildings

These items are only in `src/world/buildings/facade.js`; the cache key is now `buildings-facade-v13`. The views are in `views-p2b.json`, the shots in `p2b-after/`, and the pairs in `p2-compare/` (inspector's shot on top).

| id | status | notes |
|---|---|---|
| slopes-w12-21, ouchy-w12-19 | fixed | A debug tint confirmed what the "paper" eave triangles are: back faces of the single-surface roofs at the eaves and gables. Soffits now get an albedo of sRGB (0.42, 0.38, 0.33) instead of (0.80, 0.75, 0.66), with AO × 0.55. Their indirect boost drops from 1 + 1.8·down to 1 + 0.4·down. Direct diffuse and specular are ×0.3, as if the eave had thickness. Result: dark tan instead of near white (`p2-compare/ouchy-w12-19.png`, `slopes-w12-21.png`). No triangles added. |
| flon-w12-12 | fixed | Lausanne Palace's "empty" arches were the shader's own shop windows: a brightened room at 0.75 that read as pale stucco. Shop glass is now `room·0.42 + reflection·0.2`, with the street dark at the foot and the sky at the head, so every procedural shop window, arched or square, reads as glass (`p2-compare/flon-w12-12.png`). The brown boxes are shopfront panels and stay as they are. |

Regression views: stfrancois-w11-17 and gare-w11-11 (`p2-compare/reg-*.png`) look fine; only the shop glass is darker.

Tests: my three files pass 17/17, also with `CI=true`. Full `npm test`: 338/338. Budget: no geometry, draw call or per-frame change. The extra shader cost is a few ALU instructions.
