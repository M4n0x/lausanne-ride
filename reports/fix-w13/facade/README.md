# Fix round 6 (w13): façade shader and light

Owner: `facade`. Port 4304, build `/tmp/fix6-facade` (before: `/tmp/fix6-facade-before`, the shared checkout as it stood at the start).

- Views: `views.json` (20 open findings at the inspector's coordinates, plus lakefront, cathedral, shaded old town, Bel-Air/Tunnel and a far-arcade view). `-left`/`-right` QA shots use the same side-camera `eval` as round 5.
- Shots: `before/<id>.png`, `after/<id>.png`, side by side in `compare/<id>.png`. Zoomed crops in `crops/`.
- `probe.mjs x z heading [side]`: lists the building walls a view looks at (id, kind, bay, era and flags from `buildings.bin.gz`).
- Note: other fixers changed buildings, roads and walls data during the run. Before/after pairs therefore also differ in cars, people and some geometry that isn't mine.

## What changed (`src/world/buildings/facade.js`, cache key now `buildings-facade-v14`)

1. **View-space derivatives.** This is systemic. The flat normal, the window parallax and the relief bump all came from `dFdx(vBWorld)`. World coordinates are hundreds of metres, so float32 leaves only a few per cent of precision for a near pixel's step. The normal jittered per 2×2 quad, and the parallax amplified that into ragged glass edges and "spray-painted" frames close up. The derivatives now come from `vViewPosition`, which is camera-relative, rotated to world space. The math is identical, without the noise. `bBump` now takes the derivatives as arguments.
2. **Exact box filter in `bBox`.** This is systemic. A box thinner than a pixel used to swing between `0.5 + h/w` and `h/w` with the sub-pixel phase, which drew stippled mullions, frames and joints at distance. It now returns the exact coverage, `min((h−|d|)/w + 0.5, 2h/w)`, so a thin mullion fades to its mean.
3. **Sun in the window recess.** A point on the glass, `rec` behind the wall face, is sunlit only if its ray to the sun leaves through the opening. This gives head and jamb shadows; on reveal pixels, the jamb facing the sun is lit, the head is not and the sill is. It costs one extra `bOpening`, only for near glass pixels.
4. **No direct sun on the room behind the glass.** Direct diffuse is ×0.4 on the visible interior. Non-shop transmission also drops from 0.55 to 0.34. Pale blinds and sheers had been as bright as the plaster, which washed whole façades out.
5. **Glass glint cap.** On façade glass, direct specular is capped at 0.5 × the sun's irradiance/π for that pixel, which is about the brightness of sunlit white plaster. The plaster normal map is off on glass, because it made panes sparkle.
6. **Albedo knee on the bay detail.** The round-5 plaster knee (linear lum > 0.40 → slope 0.3) is now also applied to the composed bay albedo. White frames (linear 0.72), sills, blinds and sheers had been brighter than the kneed wall.
7. **Blank side walls** (kind 2 with the façade flag) get the windowed fronts' weathering: macro tone, streaks under the eaves, a damp foot and a darker base course. They also get the same knee. A white gable had been brighter than its own front.

**Tone curve (`src/world/sky/math.js`, `chunks.js`, `index.js`).** I added an optional `shoulderPower` parameter to the camera curve, both in the JS model and in the GLSL. It defaults to 1, the existing Neutral hyperbola, so output is unchanged. It can be overridden with `?shoulderPower=`. I tested 1, 0.8 and 0.65 on eight views (`tone-p*/`):

| view | p99 at 1 / 0.8 / 0.65 | std-dev at 1 / 0.8 / 0.65 |
|---|---|---|
| Bel-Air (oldtown-w12-19) | 224 / 218 / 212 | 62.9 / 60.9 / 59.1 |
| Mon-Repos (stfrancois-w12-28) | 209 / 204 / 199 | 51.0 / 49.9 / 48.8 |
| old town, shade | 220 / 214 / 208 | 49.6 / 48.7 / 47.7 |
| cathedral (aerial) | 205 / 201 / 196 | 45.0 / 44.3 / 43.5 |

Nothing clips: p99 is 205–225 sRGB everywhere. A softer shoulder only lowers and flattens every view, so I left the global curve as it was. The Bel-Air "glare" was low contrast inside the façade, not blown highlights; items 3–6 fix it at the source.

## Status per finding

| id | status | before / after | note |
|---|---|---|---|
| oldtown-w12-19 (Bel-Air glare) | **improved** | `compare/oldtown-w12-19.png`, `compare/x-bel-air-tunnel.png`, `crops/cmp-a2-zoom.png` | The windows now read as dark glass, with head and jamb shadows and crisp frames. Mean luminance went from 128 to 119, and nothing clipped before or after. The cream exterior roller blinds stay pale, which is true of the real ones. |
| flon-w12-17 (stippled mullions) | **fixed** (mullions) | `crops/flon17-cmp.png`, `compare/flon-w12-17.png` | Ragged, stippled glass and frame edges are clean (item 1), and sub-pixel mullions fade instead of stippling (item 2). The dark, glossy Casino de Montbenon mansard is not done. |
| oldtown-w12-24 (stippled decal windows) | **improved, not verified at the spot** | `compare/oldtown-w12-24.png` | Same two causes. The chase view at the inspector's point frames an arcade pillar, not the windows. |
| gare-w12-20 (Place de la Gare offices) | **improved** | `crops/gare20-cmp.png`, `compare/gare-w12-20.png` | The windows read as dark glass with depth and reveal shadows instead of a beige blind grid. Per-building weathering and variety on these blocks are not done. |
| slopes-w12-28 (flat cream façades) | **improved** | `compare/slopes-w12-28.png` | Sunlit reveals now carry real recess shadows, and the interiors are darker. AO under the balconies belongs to `details.js` (buildings). |
| ouchy-w12-31 (blank side walls) | **improved where the wall is kind 2** | `compare/ouchy-w12-31.png`, `compare/x-lakefront-chase.png` | The white blank wall on the lakefront now reads weathered. The ochre wall in the QA view barely changes; plinth and eaves trim geometry is for buildings. |
| ouchy-w12-09, slopes-w12-16, oldtown-w12-10 (blank monoliths) | **not fixed: data** | `compare/<id>.png` | They are kind 3 ("historic stone", windowless by design). See *for buildings*. |
| oldtown-w12-09 (Bugnon) | **not fixed: data** | – | Building 783's polygon walls are kind 2 (too short for bays). They now get the knee and weathering (item 7), but still no windows. See *for buildings*. |
| stfrancois-w12-28 (Mon-Repos glare) | **not reproduced as clipping** | `compare/stfrancois-w12-28.png` | p99 is 209 sRGB. What the inspector saw is the pale paving albedo (ground or roads) and the rider's forearms (rider), not the façade or tone curve. |
| gare-w12-27 (roof speckle) | not fixed | `compare/gare-w12-27.png` | White dots on the cottage roof. It looks like orthophoto content or sparkle; not investigated in time. |
| oldtown-w12-30 (dashed seam) | **diagnosed, not mine** | `crops/seam-cmp.png` | A dashed dark line with a thin bright line beside it, identical before and after. This is the z-fight or T-junction pattern of overlapping coplanar walls at a party wall, not a UV seam. |
| flon-w12-12, stfrancois-w12-16, stfrancois-w12-18, gare-w12-21 | fixed in round 5, no regression | `compare/<id>.png` | Shop glass is only a little darker in sun. |
| slopes-w12-22, flon-w12-21, stfrancois-w12-15, flon-w12-28 | not done | `compare/<id>.png` | These are shop interior cards, passage tunnels, Galerie Saint-François and door panels: geometry or `details.js` work. |

Regression views (`compare/x-*.png`): the lakefront, cathedral (street and aerial), shaded old town and far arcade show no regressions. In the shaded street the windows are slightly darker, with no black holes.

## Tests

- `node --test test/buildings-facade.test.js test/buildings-facade-hidden.test.js test/post.test.js test/sky.test.js test/sky-atmosphere.test.js`: 35/35 pass, and 35/35 with `CI=true`. This includes a new test: shoulderPower 1 equals the Neutral hyperbola, and below 1 the highlights land lower while shade is unchanged.
- `npm test` (before the new test was added): 346/350. All four failures are outside my files, in data other fixers are re-baking right now:
  - `render geometry fits the budget` (roads)
  - `through-tunnels run on the grade between their portals` (roads)
  - `placement: shipped parked cars pass every rule` (traffic)
  - `walls: no wall point on a rideable way surface` (walls)

## Budget

- **Draw calls and triangles:** unchanged (no geometry). **No per-frame allocations, no new uniforms or textures.**
- **Shader:** for near glass pixels only, one extra `bOpening` plus about 15 ALU. On kind-2 façade walls, two value-noise calls. Everywhere else, one `min` in `bBox`, and the derivatives now come from `vViewPosition` instead of `vBWorld` (same count).
- **GPU time** (`perf-before*/`, `perf-after*/`, `perf/`): the machine's load average was 40–90 while other fixers ran browsers. The same build measured 6.0 and then 16.7 ms on `lake`, so a 10% delta can't be resolved. Best of the A/B runs, interleaved before → after → before → after:

| view | before (best of 2) | after (best of 3) |
|---|---|---|
| lake | 6.01 | 6.38 |
| cathedral | 6.67 | 7.29 |
| ouchy | 9.15 | 9.26 |
| flon | 12.26 | 6.46 |
| gare | 4.90 | 4.78 |

  These are level within noise. Please re-run `node tools/bench-render.mjs --only static,street --frames 60` on a quiet machine before you merge.

## For buildings (`pipeline/buildings/build.py`, `details.js`)

- **Blank monoliths (ouchy-w12-09: id 2579; slopes-w12-16: 2328; oldtown-w12-10: 776, the Ancien Évêché, and 722).**
  - These are kind 3, `K_STONE`, which the shader draws windowless on purpose.
  - The cause is at build.py ~1499–1521: any OSM building with a name, matched with `historic=*` (or `building=church|castle|chapel|cathedral`), gets `style='oldstone'`. Lines 2206–2207 then make every non-Château `oldstone` wall `K_STONE`.
  - Suggested fix: keep `K_STONE` for churches, chapels, the cathedral and towers (`building in church|chapel|cathedral` or `amenity=place_of_worship`). Every other historic building (mansions, the Évêché, Belle Époque civic blocks) should get `K_WALL_WIN` + `F_STONE`, the way `tall` Châteaux and ashlar do. The shader already draws windowed ashlar for that.
- **oldtown-w12-09, Rue du Bugnon (783).** The polygonal walls are kind 2 because each segment is shorter than a bay. Consider snapping bays across nearly collinear runs, or allowing a single centred window on segments of 1.6 m or more.
- **oldtown-w12-30.** Dashed seam on Rue Louis-Auguste-Curtat (165, −884): look for overlapping coplanar party-wall triangles or a T-junction between the two houses.
- **slopes-w12-28.** Contact shadow and AO under the balcony slabs (`details.js`).

## For others

- **Ground / roads:** stfrancois-w12-28. The pale Mon-Repos terrace paving albedo is high; it isn't clipped by the tone curve.
- **Rider:** stfrancois-w12-28. The forearm texture.
