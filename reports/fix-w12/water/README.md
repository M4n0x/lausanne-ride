# Round 5 fixes: water / boats

Build: `/tmp/fix5-water`, port 4316. Views: `views.json` here (inspector coordinates, plus a few close-ups).
Shots: `before/` (round-4 build, before my edits) and `after/` (final build); same file names.
Note: other fixers re-baked terrain and walls while I was working, so some differences between before
and after shots that aren't on the water or boats come from them. For example, the v26 parapet wall is gone.

## Findings

| id | result | before → after | note |
|---|---|---|---|
| ouchy-w11-13 (boats intersect, rigging clips quay) | **fixed** | `before/w11-13-pair-close.png` → `after/w11-13-pair-close.png`; also `w11-13-p155-jetee`, `w11-13-port-rows`, `w11-13-p087`, `w11-13-p156` | Cause (systemic): berth spacing in `pipeline/boats/build.mjs` used `len × beam`, but the rendered kit is bigger. The raked bow reaches 0.55 L ahead, the motor swim platform 0.58 L aft, and fenders stick out 13 % past the beam. So neighbours overlapped by up to 0.7 m, and bows/forestays sat about 0.5 m nearer the quay than intended. |
| ouchy-w11-18 (green terrain teeth through basin wall) | **fixed** | `before/w11-18-19-v14-right-cam.png` → `after/…`; `before/w11-13-boats-close.png` → `after/…` (Jetée d'Osches outer face, worst case) | Cause (systemic, all 3178 quay segments): in `quays.js` the coping top was the *mean* ground across the slab, which sits below the shore cell's land vertex. Also, the face stood where the terrain triangle was still above the lake. Both are fixed at runtime (see below). One small tooth is left on the jetty outer face. |
| ouchy-w11-11 (quay-tip steps sawtooth, stray stub) | **improved** | `before/w11-11-f05-quay-tip.png` → `after/…` | The coping now sits cleanly over the foot of the steps: no more sawtooth or green wedge. The "stray concrete stub" at the waterline is the bottom of the **roads** stairs for OSM way 338980868, which run past the quay face down the terrain's shore slope (probe: `roads:tile:10` at (−350.6, 372.3, 837.2)). See "for roads". |
| ouchy-w11-19 (steamer windows flat black) | **fixed** | `before/w11-18-v14b-pier.png` → `after/…`, `before/w11-18-19-v14-right-cam.png` → `after/…` | Saloon and wheelhouse panes now show a warm, lamp-lit interior that varies from window to window, under a Fresnel sky/lake reflection with a floor, so they never read as voids. The change is in the `material.js` emissive stage, for steamer `PART.WINDOWS` panes only. |
| ouchy-w11-29 (parapet ends on Cap de Vaudaire / Quai de Belgique) | **not mine** | `before/w11-29-v26-cap-vaudaire.png` → `after/…`, `w11-29-p105` | These parapets are walls-layer meshes (OSM barrier=wall), not quays. In the after build the v26 wall was already gone (walls re-bake). See "for walls". |

## What changed

- **`pipeline/boats/build.mjs`** (re-run; produces `public/data/boats/boats.json`):
  - Overlap test and bow clearance now use the rendered footprint (`footprint()` in `format.js`).
  - Quay-row bows stay ≥ 1.5 m off the quay face (was 1.0 m, measured from len/2).
  - Bow-line `gap` is measured from the real bow.
  - A new SAT "nudge" pass pushes neighbours apart sideways (≤ 0.9 m each) before the old narrow/shorten/drop pass.
  - Vidy rows are packed on each boat's real beam.
  - Result: 799 → 741 moored boats (Vidy 387 → 361; Ouchy, CGN and the rest 412 → 380). 512 nudges, 61 drops, 0 overlaps left.
- **`src/world/boats/format.js`**: adds `FOOT` / `footprint(b)`, shared by the build and the test.
- **`src/world/boats/material.js`**: adds `GLASS_EMISSIVE` (steamer panes only). Program cache key is now `boats-v2`.
- **`src/world/water/quays.js`** (runtime, live heightfield; no re-bake of `build_quays.py`, so no terrain lock taken):
  - The coping top is raised to the highest terrain under the slab. The raise is capped at 0.9 m over the mean; a bigger rise is treated as a real step.
  - That floor is spread 3 hops along the wall, at most 0.25 m above the local floor, then smoothed, so recurring teeth give one level ledge instead of humps.
  - The face offset is set per endpoint: it moves out (≤ 1.2 m) to where the terrain drops under the lake, then is smoothed along the wall (never below what that endpoint needs).
  - Trade-off: on parts of Quai d'Ouchy (p087) the coping now stands about 0.3 m proud of the asphalt as a kerb-like ledge, instead of green teeth.

## Tests

- `node --test test/boats.test.js`: 12/12 pass. The "no two moored hulls touch" test now checks the rendered footprint. It fails on the old `boats.json` (I checked) and passes on the new one.
- `node --test test/water.test.js`: 8/8 pass.
- `npm test`: 328/330 pass. The two failures are outside my area and follow the concurrent terrain/walls bakes (`height.bin` and `walls.json.gz` modified by those fixers):
  - `corridor: sampled ways — steps ≤ 0.3 m …`
  - `walls: no wall point on a rideable way surface`

## Budget

- Draw calls: unchanged (boats 6, quays 1).
- Triangles:
  - Quays: same vertex and index count. Only the positions move.
  - Boats: 58 fewer moored instances, so slightly fewer triangles.
- Per frame: no new work. The steamer shader adds a few ALU ops on window fragments only.
- Load time: `quays.js` makes about 3178 × 100 `getHeight` calls once at load (a few ms).

## For other owners

- **roads**: clip the stairs of way 338980868 (quay tip south of Beau-Rivage) where they cross the shoreline. The lower end follows the terrain's shore slope down to 372.3 m and sticks out past the quay face over the water as the "stray concrete stub". The same may apply to 338980869 (east side of the tip). The OSM steps really lead down to the lower walled terrace (footway area 338980343), not into the lake.
- **walls**: ouchy-w11-29. Lakeside parapets on Cap de Vaudaire (v26) and Quai de Belgique (p105) need end piers or tapered ends. On the Jetée d'Osches outer face, the walls-layer wall stands about 1.5 m inland of the quay coping, with a low terrain strip between them.
- **terrain**: the 2 m shore cells along the Jetée d'Osches and the CGN basin alternate between ledge and promenade heights (pyramids about 1 m tall). The quay now hides them, but recessing those vertices would let the coping sit lower and flatter (p087).
- **boats/breakwater (open)**: the second half of ouchy-w11-13 (v21: offshore breakwater as a smooth sandbar with no riprap or beacon) is the terrain/landcover mound. I ran out of time for it; it's the next thing to do here.

# Part 2 (round-4 QA ids)

Views: `views-p2.json`. Shots: `p2-before/` (part-1 build, before the part-2 edits) and `p2-after/`, with the same file names.
The w12 inspectors shot the round-4 build, so `p2-before/` already includes the part-1 fixes.

## Findings

| id | result | before → after | note |
|---|---|---|---|
| ouchy-w12-11 (shore edges break down, n=5) | **fixed at 3 of 5 spots, 1 improved, 1 not mine** | see the rows below | Per spot. |
| ↳ Tour Haldimand (f06, p125) | fixed | `w12-11-f06-haldimand`, `w12-11-p125` | The sawtooth grass wedges were already gone after part 1 (coping floor and face offset). The edge is a continuous masonry coping with a skirt; there's no balustrade (no OSM wall there). |
| ↳ Beau-Rivage quay tip (v11, p089) | fixed | `w12-11-v11-quay-tip`, `w12-11-p089` | With the roads stairs fix, the stub over the water is gone. The steps now meet the coping cleanly. Pedestrians near the tip still sink up to their knees: they walk the shore-cell terrain slope at about 372.6 m, under the coping at 373.4 m. See "for people". |
| ↳ Sentier des Rives du Lac (p144-left) | fixed | `w12-11-p144-left` | The floating U-shaped slab was an isolated 4–8 m quay fragment around a notch in the water mask. Quay chains shorter than 14 m are now dropped at load (`dropFragments`; 12 of 3178 segments). What's left is a small grassy inlet. |
| ↳ open wall ends (all quays) | fixed | (systemic) | Every chain end now gets an end cap that closes the face/coping/skirt cross-section, so no quay ends as an open shell. |
| ↳ Cap de Vaudaire tip (v11b) | not mine | `w12-11-v11b-cap-vaudaire` | The quay ring is there (54 segments). The "sandbar mound" is the terrain inside it: lumpy, pale landcover about 0.5 m above the end of the asphalt. See "for terrain". |
| ouchy-w12-12 (boats intersect + breakwater sandbar) | **fixed** | boats: `w12-12-p136`, `w12-12-p135`, `w12-12-p135-right`; breakwater: `w12-12-v13-breakwater`, `w12-12-breakwater-aerial` | Boat spacing was fixed in part 1. The breakwater is new (below). |
| ouchy-w12-24 (teeth at the CGN basin) | fixed (part 1) | `w12-24-25-v18-right-cam`, `w12-24-25-v18-right` | The "extra grey parapet block" on the Débarcadère coping (v18b) is a walls-layer mesh, not mine. |
| ouchy-w12-25 (steamer windows) | fixed (part 1) | `w12-24-25-v18b-pier`, `w12-24-25-v18-right-cam` | |

## Breakwater (riprap and harbour light)

- **Island:** the rubble-mound breakwater west of the Jetée d'Osches isn't tagged man_made=breakwater in OSM. `pipeline/boats/build.mjs` finds it as the only DTM island in the box x −800…−660, z 940…1070: 185 cells.
- **Boulders:** 669 boulders on a jittered 1.35 m grid, covering the island plus a 3 m submerged toe.
- **Light:** at the island end nearest the Jetée tip (−699, 1007), on a crest 1.6 m above the lake.
- **Data:** `boats.json` gets `breakwater: { rocks: [x, z, y, r, yaw, seed]…, light: [x, z, crest] }` (+23 KB, now 64 KB). The build reads committed `public/data/terrain`, not `data-raw`.
- **`src/world/boats/breakwater.js`:**
  - Boulders are jittered, flat-shaded icosahedra (angular quarry stone), set a quarter of their height into the mound. Their y is re-sampled from the live heightfield.
  - The harbour light is a concrete plinth with a white tower, two green bands, a glass lantern and a green cap (starboard-hand green).
  - It's merged into the pontoon mesh, so there's no new draw call.
- **Material:** new parts `PART.ROCK` (limestone with per-boulder tone and speckle, lichen on top, wet algae band at the waterline, lower roughness when wet) and `PART.GREEN`. Program cache key is now `boats-v3`.

## Tests

- New `breakwater: riprap boulders on the island…` (boats.test.js).
- New `quays: isolated fragments shorter than 14 m are dropped` (water.test.js).
- `npm test`: **337/337 pass**.

## Budget (part 2)

- Draw calls: +0.
- Pontoon mesh: +13.5k triangles and +40k vertices, static, with no per-frame work.
- Quays: −12 segments, plus one cap quad per chain end (a few dozen).
- Load: the breakwater geometry is built once.

## For other owners (part 2)

- **terrain**: Cap de Vaudaire tip around (−548, 1078). The terrain inside the quay ring is a lumpy mound about 0.5 m above the end of the promenade, with pale "sand" landcover. Flatten it to the promenade grade (about 373.1 m) and give it paving. The quay coping will follow the live heightfield.
- **people**: at the Beau-Rivage quay tip (footway area 338980343) and similar spots, pedestrians are routed onto the shore-cell slope, which sits up to 0.8 m below the quay coping. Keep pedestrian paths about 2 m inland of the shoreline (water mask sd ≤ −2), or clamp their y to the quay top.
- **walls**: the extra grey parapet block on the Débarcadère coping (ouchy-w12-24, v18b).
