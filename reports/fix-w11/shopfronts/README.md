# Round 4 fixes: shopfronts and signs (w11)

The before and after shots use the inspectors' views (`views.json`). They are in `before/` and `after/`, built from `/tmp/fix4-shopfronts` on port 4304 with `?skipIntro&nohud&signsNow`.

## The systemic fix: signs and shopfronts read the rendered facade

There is a new tool, `pipeline/signs/floorlines.mjs`. It decodes `public/data/buildings/buildings.bin.gz` (meshopt chunks, per-vertex facade attributes, `facadeDims` from `facade.js`). For each street facade it returns what the facade shader draws:
- the floor-line base and the ground-floor height;
- the lowest first-floor window sill;
- the floor pitch;
- the window bay grid;
- the offset of the rendered wall plane from the footprint.

It runs in about 0.1 s, and `pipeline/signs/build.py` calls it as a subprocess.

What `build.py` now does:
- **Sill clamp.** The top of each board or letter run stays 0.22 m below the first-floor sill line, above its own awnings, and its bottom stays at least 2.15 m over the uphill end of the slot.
- **When that doesn't fit:**
  - first the sign shrinks to 85, 70 or 60% (85 signs);
  - if a slope-raised awning is what leaves no room, the wall sign is dropped and the awning and blade carry the shop (88 signs);
  - if the street itself buries the ground floor, the sign moves up a floor, between the first- and second-floor window rows (268 signs);
  - otherwise it is dropped (77 signs).
- **Blades and pharmacy crosses** snap to the nearest pier between two windows (843). A text blade with no pier in its slot is dropped (60).
- **`shopfronts.json` entries** now carry `sill`, `pitch` and `off`. Entries that can't get 1.9 m of glazing aren't handed over (38).
- **Raycast probes** stay keyed by the original sign height, so moved signs keep their wall snap. Without that, the footprint test failed: see the test notes.

What `pipeline/buildings/shopfronts.mjs` now does:
- It caps the glazing under the first-floor sill, or under the second-floor sill where the sign went up a floor.
- It moves the panel onto the rendered wall plane (233 panels).

## Findings

| id | status | before / after | note |
|---|---|---|---|
| gare-w11-11 | improved | `before/gare-p138-avenue-eglantine-left.png` → `after/…`; `gare-p129-avenue-de-la-gare-right`; `gare-v11-kebab-ruchonnet-p009-left` | The blade that stuck out of a first-floor pane now hangs on a pier. "Figaro" sits under the sills. "H Coiffure" had no room between its raised awning and the sills, so it is dropped. "M3 KEBAB" moved up a floor because the facade's floor lines sit below the street (see the note for buildings). |
| oldtown-w11-10 | improved | `oldtown-p138-rue-william-haldimand-left`, `oldtown-v06b-madeleine-storefront-chase` | The B&O board no longer covers the red shutters, and the glazing stops under the first-floor sill. The Maison Tricot boards are gone from the shutters. Panels now sit on the rendered wall (233 moved). |
| oldtown-w11-06 | fixed | `oldtown-f02-cathedrale-sign-closeup`, `oldtown-p123-place-de-la-cathedrale-left` | The "Tour du beffroi" board, blade and glass shopfront are gone. Fixes: (a) landmark footprints, found from the heroes.json cathedral features (id 722), are added to `NO_SIGN_IDS`; (b) POI names like tour du beffroi / cathédrale / église / temple / chapelle / basilique are skipped; (c) at runtime the signs layer now drops signs on `ctx.hiddenBuildings` / `hiddenBuildingParts` and rebuilds on `buildings:hidden`. Shopfronts already did (c). |
| oldtown-w11-17 | not fixed (other owner) | `oldtown-p108-rue-caroline-right`, `oldtown-p101-unnamed-chase`, `oldtown-v12b-valentin-doors-chase` | The buried windows, coloured fascia bands and arches come from the facade shader's ground floor (`facade.js` `bShop` / `gWin`), not from my panels. See the note for buildings. |
| flon-w11-10 | not fixed (other owner) | `flon-p026…`, `flon-p033…`, `flon-p040…`, `flon-p093…` | The dead charcoal frontages are hero-flon models (ids 802, 824, 770, 780, 841). Generic shopfronts are hidden on hero buildings by design. See the note for hero-flon. |
| flon-w11-25 | not fixed (other owner) | `flon-v-flon-w10-25-p060-right` | POMPES FUNÈBRES now sits under the sills, but the arch heads it crosses are the facade shader's Belle Époque shop arches above my panel. Candies (`type: clothes` from OSM) still gets fashion racks: that is what the data says. |
| stfrancois-w11-20, slopes-w11-23, ouchy-w11-28 | not mine | — | These are road signs, pedestrian signal heads and a parking meter: traffic / props layers, not storefront signs. |
| ouchy-w11-09, slopes-w11-15, slopes-w11-18 | skipped | — | ZONE 30 and zebra crossings belong to the roads agent. |
| metro: k kiosk on a bare pole, Place de la Gare (−395, −372) | fixed | — | The freestanding kiosk totems are off (`FREESTANDING_TOTEMS = False`): no kiosk model is drawn under them. |

## Tests

- `node --test test/signs.test.js test/buildings-facade.test.js test/buildings-facade-hidden.test.js`: 17 of 17 pass. `CI=true` also passes: no test reads `data-raw/`.
- I added two tests to `test/signs.test.js`:
  - no sign on the cathedral footprint 722, and more than 95% of signs carry a building id;
  - `hiddenSigns` drops only the hidden building's signs, and the geometry shrinks.
- Full `npm test`: 327 of 328 pass. The one failure is `trees.test.js`, a tree in the lake at 601.4, 1030.4, which belongs to the trees agent.
- The `signs.test.js:46` failure the traffic agent reported ("73 wall signs off their footprint") was caused by my in-progress change, not by the dropped underground footprints. `footprints.bin.gz` is unchanged in this checkout, and no sign sits on a missing footprint. Moved signs had lost their raycast probe key and fell back to the floor-line offset. Fixed by keying the probes by the original height: 54 of 1385 wall signs are off the footprint by more than 0.2 m, against 42 of 1469 before, under the 5% limit.

## Budget

- Signs: 3220 → 2974 signs, fewer triangles, still 2 draw calls.
- Shopfront panels: 1738 → 1699 instances, still 1 draw call.
- `signs.bin.gz`: 133 → 128 KB (format CMS3: 28-byte records with `building + 1`; the parser still reads CMS2).
- No per-frame allocation: `update()` compares two counts, and the meshes are rebuilt only when the hide state changes or on `buildings:hidden`.

## Notes for other owners

- **For buildings (`facade.js`, `build.py`):**
  - oldtown-w11-17: on steep streets the floor-line base is the facade's lowest ground, snapped to pitch multiples, so the `bShop` shop windows, the fascia band (`plinthH − 0.5`), the arches and `gWin` sink under the uphill pavement. Suggestion: fade the ground-floor openings and fascia out where the local street (the terrain at the vertex, like the doors) rises above their sill, or step the base per bay.
  - Where the base sits well below the street (M3 Kebab, building 1188, sill 453.75 at street ~451.5), the first-floor windows start just above the pavement, so shop signs have to go above them.
  - flon-w11-25 / gare-w11-11: hide the procedural shop arches and fascia band where a shopfront panel stands (`public/data/buildings/shopfronts.bin.gz` segments, or `F_SHOP` off for those bays).
  - Awnings raised up to `base + plinth + 0.8` on slopes leave no room for a sign under the sills (88 signs dropped). Capping awnings at about `sill − 0.9` would bring them back.
- **For hero-flon:** flon-w11-10. The Voie du Chariot, Port-Franc and Esplanade ground floors of ids 802, 824, 770, 780 and 841 are opaque charcoal panels. The real Flon has glazed shops, bars and the Pathé there. Generic shopfronts don't draw on hidden hero buildings.
- **For traffic / props:** stfrancois-w11-20 (blank road-sign faces at Grand-Pont), slopes-w11-23 (pedestrian signal heads), ouchy-w11-28 (mirrored P on the parking meter).
- `pipeline/signs/floorlines.mjs` can be reused by anyone who needs the facade shader's floor lines or the window grid without a browser.

## Re-bake after the buildings fix for oldtown-w11-17

I re-ran `build.py`, which calls `floorlines.mjs`, and `shopfronts.mjs` against the current `buildings.bin.gz`. The ground floors now start at the highest street point. The new shots are in `after2/` (Rue Caroline p108, Valentin v12b, Eglantine p138, Ruchonnet/M3 p009).

- **Signs moved up a floor:** 268 → 45.
- **Signs dropped with no wall band:** 77 → 11.
- **Signs dropped with no room between awning and sills:** 88 → 55.
- **Shopfront entries without room for glazing:** 38 → 10.
- **Totals:** 3157 signs; 1766 shopfront panels (153 arched); draw calls unchanged.
- **M3 KEBAB & PIZZA** (gare-w11-11) now writes its name on its awning valances under the first-floor windows. Before, it sat above them.
- **H Coiffure** is back on its fascia band under the sills. From the low street camera, the front edges of the awnings cover the bottom of the letters: that is parallax from a 1.4 m awning, not overlap on the wall.
- **Tests:** my tests pass 17 of 17, with and without `CI=true`. Full `npm test` gives 327 passed and 2 failed, the same with `CI=true`. Neither failure is mine: `trees.test.js` (a tree in the lake) and "bridge piers block riders underneath but not riders on top", which is new since the last run.
