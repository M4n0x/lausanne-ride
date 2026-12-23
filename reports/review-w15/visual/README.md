# Wave 15: realism review

**What gives it away:** the light is too even, not the models too simple. In 20 photo/game pairs, 13 % of the photos' non-sky pixels are near-black, against 1 % of ours, and photos have about twice the pixel-to-pixel contrast. Arches, passages, windows and tree crowns never go dark. After that come pale see-through trees, blue featureless asphalt, cream façades and airbrushed lawn edges.

Proposals 1–7 are working patches in `patches/`. They add no draw calls, triangles or download.

![Photo, now, all patches](img/0-all-with-photos.jpg)
![Now, all patches: riding camera and intro flight](img/0-all-riding-and-intro.jpg)

| Non-sky pixels, 13 pairs | 2nd percentile | median | 98th percentile | fine contrast | near-black (< 0.12) |
|---|---|---|---|---|---|
| Photos | 0.038 | 0.359 | 0.876 | 0.051 | 16.2 % |
| Now | 0.161 | 0.433 | 0.760 | 0.026 | 1.0 % |
| Patches 1–5 | 0.137 | 0.503 | 0.832 | 0.035 | 1.6 % |

Contrast and highlights move toward the photos, but the deep blacks are still mostly missing. The median moves **away**: the prototype is a little too bright. Lower `meterKey` (−1.95) first when tuning.

**Cost of patches 1–5, measured:** same draw calls and triangles. GPU time was noisy because other agents used the GPU (the same view gave 6 to 12 ms). Comparing the lowest of three medians per view, now → patched: Ouchy 5.7 → 5.6 ms, Flon 7.7 → 8.1 ms, Gare 6.4 → 6.4 ms. Repeat this on a quiet machine.

## Proposals, by realism gained for the effort

### 1. Let the light fall off, and expose like a camera (`1-light.patch`)
![](img/1-light.jpg)
- **Cause:** `src/world/sky/chunks.js` gives every surface the full open-sky light (`diffuseFill`, ×2). Screen-space AO only reaches 1.6–9 m. Exposure is fixed, so shaded squares stay dull.
- **Change:** a new `src/world/sky/visibility.js` renders the city from above once and works out how much sky each 2 m cell sees at 0, 6 and 18 m. One line in `chunks.js` applies it to all standard materials. `src/render/` gets eye adaptation (a 1×1 pass), a tone toe and light sharpening. `envSkySaturation` goes from 0.5 to 0.25, which removes the blue shade.
- **Cost:** one extra texture read per pixel, 15 MB of GPU memory (4 MB on a 4 m grid), and an 82 ms one-off stall at start. Hide the stall behind the loading screen or read back asynchronously.
- **Risk:** medium. It adds one texture to every standard material and the limit here is 16. No shader errors on this Mac; check Windows and phones. Narrow streets such as Rue de Bourg may now be slightly too dark. Remove the URL overrides in `main.js`; they are for tuning only.

### 2. Darker, fuller trees (`2-trees.patch`)
![](img/2-trees.jpg)
- **Cause:** leaf colour is too light, the inside of the crown is barely shaded, and leaf cards leave gaps (`src/world/trees/materials.js`, `geometry.js`).
- **Change:** leaf colour × 0.62–0.66, stronger inner shading, cards 25 % larger, same card count.
- **Risk:** low. Very close leaves look a little large (cathedral terrace). More overdraw under trees.

### 3. Asphalt with a history (`3-asphalt.patch`)
![](img/3-asphalt.jpg)
- **Cause:** asphalt fills the lower 40 % of the riding view and is one bluish tone. Sunlit asphalt in the photos is neutral, about sRGB 116–153. (`src/world/roads/index.js`, `TARGET`)
- **Change:** neutral and slightly lighter, visible aggregate, and rectangular utility trenches with bitumen seams aligned to the street.
- **Risk:** low. Trenches are cut where a curved street changes heading step. Earlier QA disliked round blobs; these are straight-edged.

### 4. Less cream, darker glass (`4-facades.patch`)
![](img/4-facades.jpg)
- **Cause:** the plaster palette is too yellow. From the lake, the city's median colour is 110/116/124 in the photo and 158/137/112 in the game. Rooms behind windows are too bright. (`src/world/buildings/facade.js`)
- **Change:** pull plaster toward neutral, vary brightness per building, dim the rooms.
- **Risk:** low. A modest gain alone. Hero buildings use their own materials and need the same treatment.

### 5. Clearer air (`5-haze.patch`)
![](img/5-haze.jpg)
- **Cause and change:** `lakeHaze` in `src/world/sky/atmosphere.js`, from 0.6e-5 to 0.27e-5. The middle image already has patches 1–4.
- **Risk:** low. The Alps get crisper; check that the edge of the map stays hidden.

### 6. Lawns that end (`6-lawn-edges.patch`)
![](img/6-lawn-edges.jpg)
- **Cause:** the aerial photo's blurred green is blended straight into the paving (`src/world/terrain/ground-shader.js`).
- **Change:** cut it with a ragged, tuft-sized threshold. The right-hand images have all patches.
- **Risk:** low. It does not correct lawns that are in the wrong place, as on the paved Ouchy promenade.

### 7. Grand-Pont in dark stone (`7-grandpont-stone.patch`)
![](img/7-grandpont-stone.jpg)
- **Change:** darker stone tints for this bridge only (`src/world/roads/bridges.js`). The real piers are rough, dark grey rubble.
- **Risk:** low.

### 8. Real façade content on the main streets (no prototype)
![](img/8-facade-content.jpg)
- **Cause:** this is the largest gap left after 1–7. Long blocks share one colour and window grid, ground floors are blank, and balconies are missing on Avenue d'Ouchy. The Escaliers houses are separate white, salmon and grey houses in reality.
- **Change:** in `pipeline/buildings/`, split merged blocks into houses and take each colour from Panoramax street photos (statistics only, as `reports/realism/research.md` proposes). Limit it to the main riding route. Use the existing instanced balconies and awnings.
- **Cost (estimate):** about 15 KB for colours, plus instances in existing draw calls. **Risk:** medium.

### 9. Lake reflections (no prototype)
![](img/9-water.jpg)
- **Symptom:** near Ouchy, reflections smear into tall pale columns. The photo shows a broken but recognisable château.
- **Where to look:** the six-tap vertical spread and `wRough` in `src/world/water/shader.js`. I have not confirmed the cause.

## Landmarks that are wrong
![Photo, game](img/landmarks.jpg)

| Landmark | Photo | Game |
|---|---|---|
| Cathedral belfry | Open two-storey arcades, a ring of pinnacles | Plain shaft with a few spikes |
| Cathedral stone | Grey-brown, stained; yellow only in evening sun | Yellow everywhere |
| Cathedral south side | Buttresses, small turrets, red-roofed porch | Mostly flat wall |
| Avenue d'Ouchy, White Horse building | White, balconies and pediments, red ground floor | Plain yellow wall |
| Hôtel d'Angleterre, Ouchy | Rows of shuttered windows, dull tiled roof | Partly blank wall, bright red roof |
| Château d'Ouchy | Muted, patterned red roof | Saturated red roof |
| Saint-François banks and post office | Deep columns, cornices, sculpted roofline | Relief nearly flat |
| Église Saint-François | Grey-brown stone, brown-red roof | Cream stone, orange roof |
| Place de la Palud, west side | Salmon house with a brasserie front | Plain grey-cream wall |

## Tried and rejected
- **Contrast and exposure alone:** arches and passages stay grey.
- **Blurring the roof photo and adding tile texture:** nearby roofs became more speckled.

## Not checked
- Commons limited my requests, so I had **no matching photo** for the start, Petit-Chêne, Rue de Bourg, the open side of Riponne or the Pont Bessières deck. I judged those without one.
- Several fixed cameras are a few metres off the photo, and the sun differs.
- People, cars and street clutter were seen but not studied. No low-quality preset, phone, Windows or `?nopost` test.
- Patches 6 and 7 are not in the table or the timings.

## Tests
All seven patches apply together. The road, building, tree, sky, post, water, terrain, ground and grass tests pass 87 of 87, the same as without them. I did not run the full suite. An earlier, wider run of patches 1–4 had one failure (`render geometry fits the budget`), which also failed on the untouched copy.

`effort_hours` in `plan.json` is agent time including checks, a rough estimate.
