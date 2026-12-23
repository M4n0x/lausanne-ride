# Round 5 (w12): buildings

Build `/tmp/fix5-buildings` on port 4303. The pipeline is `pipeline/buildings/build.py` → `encode.mjs`, and the colliders are byte-identical (`keep-colliders.mjs /tmp/fac-backup` + `cmp`). Before shots are in `before/`; after shots are in `after*/` (`after4` is the final build). `views.json`, `views-w12.json` and `v-*.json` hold the views.

## Changes (pipeline/buildings/build.py)

1. **Façade plane merge tolerance: 5 cm → 15 cm** (`planar_groups`).
   - LOD2 façades aren't quite planar; 896's west wall wanders 30 cm.
   - A fan triangle left by a passage cut sat 6 cm off the rest of its wall. It became a façade of its own, with its own window grid, flags and u origin, and read as a white wedge or a two-tone diagonal triangle.
   - Systemic: 34,105 → 33,097 façade planes.
2. **`cut_walls` intersects the corridor along the whole wall line** (±40 m), not only along each triangle's span. Every fan triangle of a plane now gets the same local passage ceiling.
3. **`floor_skirts`** (new). Where an upper LOD2 part's floor hangs more than 1 m over a lower roof of the same building, with no wall in between, a plain wall drops from the floor edge to that roof.
   - Edges over the terrain are left open (cantilevers, arcades, building bridges), because the rider can be under them.
   - 2 buildings, 56 triangles.
4. **Sloped-façade base snapped to the building's floor grid.** It is the first grid line at most 0.8 m under the uphill street point. In round 4 the base was the raw uphill height, so window rows stepped at the corners between a sloped façade and its neighbours.
5. **`canopy_posts`: post grid inset 0.4 → 0.7 m.**
   - At 0.4 m every corner post sat exactly on the corner of `fp.buffer(-0.4)`, whose joins are rounded, and was rejected. Every canopy fell back to one central post, so round 4's "unsupported canopy" rule dropped 27 real shelters.
   - Among them: the bike shelter 2786 (bikes standing under nothing), the Flugdach 2764 (a 604 m² street canopy), the covered bike parking 2798 and the covered footway 2795.
   - Now 2 are dropped and the other canopies stand on 2–22 posts (634 posts in total).

## Findings

| id | result | images | note |
|---|---|---|---|
| stfrancois-w11-04 / stfrancois-w12-06 | **fixed** | `before/stfrancois-w11-04.png` → `after2/stfrancois-w11-04.png` | The white wedge was a cut-fan triangle grouped as its own plane (ray: face of 896 at x 189.4, with different u, flags and era). Fixed by change 1. |
| oldtown-w11-14 / oldtown-w12-12 | **fixed** | `before/oldtown-w11-14.png` → `after2/oldtown-w11-14.png` | The pink/yellow diagonal triangle through the shutters is gone. Same cause as above: adjacent fan triangles were split into planes with different colour and era. |
| gare-w11-08 / gare-w12-09 | **improved** | `before/gare-w11-08*.png` → `after/gare-w11-08*.png` | Floor at 447.4 in 1529, with the own lower roof at 436.9/439.6. Walls now drop from the floor edges to the lower roof (change 3). The part that hangs over open ground is still open, by design. From above it reads like legs (`after/gare-w11-08-n1.png`). |
| gare-w11-06 / gare-w12-05 | **not mine: for heroes (hero-stfrancois)** | `before/gare-w11-06.png`, `after2/gare-w11-06.png` | Footprint 1131 is in hero-stfrancois `HIDDEN_IDS`. With `layers=sky,terrain,buildings` the arch is closed and has no hole. The archway with the sky triangle is the hero model. |
| flon-w11-09 / flon-w12-08 (château 992) | **not fixed** | `after2/flon-w11-09-cam.png` | Source roof of 992: overlapping flat tops at 521.8 / 522.0 / 523.0 / 524.2 with open edges between them. The "floating slabs" are their undersides, seen from below the ridge. There's no cheap generic fix. |
| slopes-w11-20 / slopes-w12-21, ouchy-w11-23 / ouchy-w12-19 | **for shopfronts (facade.js)** | `after2/slopes-w11-20-cam.png`, `after2/ouchy-w11-23-cam.png`, `ray-slopes20.png` | The ray hits roof triangles (aCol brown, roof kind). The beige "fascia triangles" are the eave soffits: roof back faces, DoubleSide, drawn in a bright soffit tone. Shading back-facing roof fragments darker (about ×0.45, no direct sun) would remove the "paper" look. Giving every eave a 0.2 m fascia would cost about 60k triangles (29.7k open eave edges), so I didn't do it. |
| stfrancois-w11-05 / stfrancois-w12-07, gare-w11-10 / gare-w12-12, stfrancois-w11-11 / stfrancois-w12-09, slopes-w11-25 / slopes-w12-26 | **not fixed** | `before/` vs `after2/` | No visible change from the plane merge here. These are intersecting parts inside a single LOD2 block. |
| item 7: dropped "unsupported canopies" | **fixed** (regression from round 4) | `after3/canopy-27{86,98,64}.png` → `after4/…` | See change 5. None of the 27 was tagged as a bus stop or shelter in OSM, but 2786, 2798 and 2764 are clearly real shelters, now back on posts. gare-w11-09 (Place de la Gare umbrella) is still clean: `after4/gare-w11-09.png`. |
| item 7: stepped window rows at corners | **fixed** | `after3/oldtown-w11-17.png` | See change 4. oldtown-w11-17 still starts at the uphill street. |
| oldtown-w11-09, slopes-w11-14, oldtown-w11-22, flon-w11-23, stfrancois-w11-13 | **not done** | — | No time. These are blank civic blocks and passage linings (material work). |

### Robot clusters (item 8): 25 actionable "buildings" clusters

- **OSM passages:** none. No way in any of the 25 clusters has `tunnel=building_passage` or `covered=*`. The only tunnel nearby (rank 7) is the layer −1 garage ramp 48358973, so nothing was opened.
- **Method:** `robot-walls.py` and `robot-coll.py` measure each way against the LOD2 ground walls and the shipped collider rings. The results are in `robot-walls.json`.
- **Excluded:** 20 ways were added to `reports/buildings-fix/exclude-ways.json` (44 → 64 entries, each with a `why` ending in "[w12 robot]"). These are the ways that run 2–30 m inside a collider, plus the door stubs: 48358974, 48246286, 1566675277, 23406978, 44613019, 375289926, 375289899, 48473261, 1266416183, 1330192747, 414813179, 988892691, 1060258414, 1077688689, 1388024388, 1267082122, 1281924459, 375442722, 46827172, 362585308. All 20 are in roads.json.
- **Not excluded, long ways that only graze a façade.** Each way's centreline stays outside the collider, but the robot's lateral offset touches the ring:
  - 44647283, Passerelle Lucy-Dutoit;
  - 916821899, the Ancien-Évêché sidewalk;
  - 46895346;
  - 48473271;
  - 360123309, Mon-Repos, 0.01 m from the ring.

  Excluding them would drop real streets from the robot.
- **Not reproduced: ranks 50 (1424) and 52 (17).** The current collider rings are 2.5–3.1 m from the stuck point, so the clusters are stale.
- 34 of the 44 older entries in the exclude list (the Rumine indoor ways and others) are no longer in roads.json. That's harmless.

## For other owners

- **For roads:**
  - The 20 excluded ways above run into building walls; stop their paint at the façade.
  - The 5 grazing ways' centrelines run 0–0.6 m from a façade; offset them about 1 m.
  - stfrancois-w12-04: footway 164687249 on the Mon-Repos roof park runs through a lift/stair shaft of 1012, a real LOD2 part.
- **For heroes (hero-stfrancois):** gare-w12-05. The sky triangle is in the hero model of 1131 (the Rue de la Grotte archway).
- **For shopfronts (facade.js):** shade roof back faces (eave soffits) darker; see slopes-w12-21, ouchy-w12-19 and oldtown-w12-09.
- **For terrain:** robot rank 8 (driveway 48246286 at Saint-Jacques): the rider stands in a pit of stone pyramids under the building (`robot-before/r8.png`).

## Tests, budget

- **Tests:** `CI=true npm test`: 329/332 pass. The 3 failures belong to other owners, and their data is being edited concurrently:
  - hero-gare "corridor ways still exist in roads.json";
  - roads "render geometry fits the budget";
  - trees "trunk colliders register" (20174 ≠ 20176).

  All buildings tests pass.
- **Budget:**
  - Building triangles: 572,711 (HEAD) → 576,549 (+3.8k, +0.7%), mostly canopy posts and 56 floor-skirt triangles.
  - Draw calls: unchanged (100 chunks, same materials).
  - No runtime code was changed, so there are no per-frame allocations.
- **Colliders:** byte-identical; `footprints.bin.gz` and `roofways.json` were restored from `/tmp/fac-backup`.
- **Tools:**
  - `reports/facades/ray2.mjs` is ray.mjs plus vertex attributes, `RAY_ALL=1` (all layers) and `RAY_CAM=x,y,z,tx,ty,tz`.
  - `sheet.py` makes contact sheets.

## Part 2

The views are taken from the inspectors' own view definitions (`findviews.py` → `v-p2.json`). Before shots are in `p2-before/`, from the part-1 build. After shots are in `p2-after/`.

### Changes (pipeline/buildings/build.py)

6. **`roof_wall_gaps` and eave bands.**
   - An open roof edge more than 1 m above the wall directly under it gets a plain wall band down to that wall's top. "The wall under it" is the highest wall triangle taller than 0.5 m within 1.2 m of the edge.
   - The old skirt rule compared eaves with the building-wide wall top. In 2500, 13 cm sliver triangles at the eave made that look closed.
   - Scope: 234 buildings, 3,302 triangles. `roofgap.py` lists them; the largest are 511, 1597, 1216, 1188 and 2500.
7. **Posts under roof wings beyond the footprint.** A wing must be more than 1 m outside the footprint, more than 2.2 m above the ground, 12–200 m² in area, and at least 2 m wide.
   - Larger wings are footprint mismatches (686, 1075, 653), not porches, so they get no posts.
   - Scope: 94 wings, 337 posts.
8. **Posts for open structures with only a few walls,** placed where the roof is more than 2 m from any wall: 472 posts.
9. `canopy_posts` returns 8 triangles per post. That count is what the post filters rely on, so it is unchanged.

**Effects:**
- **Colliders:** byte-identical.
- **Footprint ids:** unchanged; nothing was dropped or renumbered.
- **Triangles:** 576,549 → 586,057 (+9.5k, +1.6%). Since HEAD: 572,711 → 586,057 (+2.3%).
- **Draw calls:** unchanged.

### Findings

| id | result | images | note |
|---|---|---|---|
| ouchy-w12-01 | **fixed** | `p2-before/ouchy-w12-01--f01b-*.png` → `p2-after/…` | Building 2500: the LOD2 walls stop at +11.8 m and the hipped roof starts at +13.3–14.1 m. It is a source gap, not a round-4 regression: no cuts touch 2500 (checked with a debug dump of its walls after the cut stage), and walls in = walls out. The gap was never closed because the skirt rule's building-wide wall top (+14.3 m) came from 13 cm eave slivers. Change 6 closes it with a plain attic band. |
| ouchy-w12-02 | **improved, not visually verified** | `p2-after/ouchy-w12-02--f02-*.png`, `p2-after/ouchy-w12-02-low.png` | The wing is 137 m² of 2660's ("Offenes Gebaeude") roof, 14 m outside its footprint, so it is not part of the villa. Change 7 gives it posts, but the overhead view can't see under the roof and the street view is blocked by the hedge. |
| gare-w12-02 | **not fixed** | `p2-after/gare-w12-02--p075-*.png` | The curved slab is not a roof-only canopy: no wall-less footprint within 25 m. It is probably a wing of a walled building larger than the 200 m² post limit. No time to identify the owner footprint. |
| gare-w12-04 | **not fixed** | `p2-after/gare-w12-04--*.png` | The slatted canopy still reads as floating. The spikes through it are terrain, so this is for terrain. |
| slopes-w12-06 | **no change** | `p2-after/slopes-w12-06--c05-*.png` | A thin LOD2 overhang slab at fascia height over the garage storefront. It reads as a shop canopy, so I left it. |
| gare-w12-01 | **diagnosed, needs your OK (colliders)** | `p2-before/gare-w12-01--w11_03-*.png` | The "stone block" is the bottom fan triangles (446.6 → 452.2) of the plaza façade of 1261 at z ≈ −374. The ground floor (McDonald's, M2) is recessed about 8 m behind the LOD2 roof outline. `osm_gap_cuts` opens that strip only along the ways that cross it, so the rest of the strip's lower façade stays as a 3.5 m "wall" in front of the shops. The collider matches it, so the block is solid. Fix: open the whole arcade strip (swisstopo outline minus OSM outline where the strip is at least 2.5 m wide), both render and collider. That changes colliders; ask me if you want it. |
| gare-w12-10 | **not reproduced** | `p2-after/gare-w12-10--p126-*.png` | No doors on the grey wall at this spot in the current build. The part-1 rebuild with the new door rule placed 17,141 doors. |
| flon-w12-01 | **for roads** | `p2-before/flon-w12-01--p075-*.png` | The slab is the roof of 973: a building under the Passerelle du Grand-Pont, roof about 497.0, flush with the terrain there. The footbridge deck (bridges.json, ways 23406978 / 44613019, robot y ≈ 495.8) runs 1.2 m under that roof over 17–33 m. OSM tags the bridge as running onto the house ("attenant à une maison à 20 m du sol"). The roof is real; the deck should rise to about 497 where it crosses 973. Both ways are already in the robot exclude list. |
| stfrancois-w12-04 | **diagnosed, not fixed** | `w12-a/stfrancois-w12-04.png` | The cream box is an 8 m² collider island of 1012 at (526.9, −566.3), yMax 525.5: a stair/lift head left after open_ground. The render tris are emitted before the collider stage, so hiding it consistently means dropping small islands (< 12 m²) of a mostly-opened footprint in both render and collider. That changes colliders; I can do it with your OK. |
| oldtown-w12-08, stfrancois-w12-03, stfrancois-w12-08 | **not done** | `p2-after/oldtown-w12-08--*.png`, `p2-after/stfrancois-w12-0{3,8}--*.png` | Out of time. Change 6 may cover some of them (eave bands); not checked. |
| ouchy-w12-09, slopes-w12-16, oldtown-w12-09, oldtown-w12-10, flon-w12-12 | **not done** | `p2-after/…` | Out of time. These are façade or material work. oldtown-w12-09's eave triangles are the soffit shading already sent to shopfronts. |

### For other owners

- **For roads:** flon-w12-01. Raise the Passerelle du Grand-Pont deck to about 497 m where it runs over 973's roof.
- **For terrain:** gare-w12-04. Spikes through the Mornex canopy.

### Tests

`CI=true npm test`: 338/338 pass, including the hero and `buildings-facade-hidden` tests. The panels-vs-shopfronts mismatch that terrain reported passes in this run.

## Part 3: the two collider items (gare-w12-01, stfrancois-w12-04)

Neither change was shipped. Colliders are still byte-identical, and the build is the part-2 one (586,088 triangles).

### gare-w12-01: not a building

`reports/facades/ray2.mjs` now skips hits within 1.5 m of the camera, which were the bike paint. With that, the stone block in front of McDonald's / M2 Lausanne-Gare resolves to **`metro-structures`**: one triangle runs from (−347.1, 448.97, −374.9) to (−342.6, 451.97, −373.9). It is the M2 entrance structure, which belongs to the metro layer. My part-2 diagnosis ("fan remnant of 1261's façade") was wrong: that ray had hit 1261's façade behind the block.

1261's OSM outline covers its plaza front, so there is no arcade strip there. The only strip between the OSM outline and the swisstopo outline is 897 m² at the back (z −404…−376), and opening it would have been wrong. I tried an `ARCADE_STRIPS` cut, found this, and removed it.

**For metro:** the stone-clad M2 entrance block at about (−345, −374) is about 1.5 m tall across the Place de la Gare plaza (`p2-before/gare-w12-01--*.png`).

### stfrancois-w12-04: rule written, not shipped

I wrote the rule: drop collider islands under 12 m² in a footprint whose collider is less than half its outline, with the drawn triangles inside the island, and never touch hero or landmark ids. `hero_ids()` in build.py collects 58 ids from `public/data/hero-*`, `heroes` and `landmarks` JSON and the `HIDDEN_IDS` lists in `src/world/hero-*`, including 800, 919, 1131 and 874.

A fresh run dropped 26 islands: in 17, 195, 240, 401, 885 (×3), 887, 905, 909 (×3), 973 (×2), 1097, 1099 (×2), 1120 (×2), 1179, 1243, 1512, 1648 and 2022 (×2).

It did **not** drop 1012's 8 m² box. That pass also showed why the rule can't be shipped as written:

- **The shipped colliders are no longer what build.py computes.** The shipped colliders are restored from `/tmp/fac-backup`, which round 4 generated. On today's terrain and roads, a fresh build's footprints differ almost everywhere (3,787 vs 3,786 rings, but most rings changed).
- **1012 in particular:** the shipped 1012 has 40 rings (largest 170 m², with the 8 m² box), but a fresh build gives 27 rings up to 1,164 m². So the box doesn't exist in the fresh result.
- **The render side would go wrong.** The rule drops drawn triangles inside fresh-build islands, but the restored colliders keep the old islands. That leaves invisible blockers and drawn-but-open pieces.

So I reverted the rule. The unused `hero_ids()` and `LEFTOVER_MAX` helpers are still in build.py.

**Doing it right needs one of these:**

- **(a)** Run the leftover filter on the shipped ring set (`/tmp/fac-backup/footprints.bin.gz`), and drop drawn triangles inside exactly those rings. The ring list is fixed, so render and collider stay consistent, and only rings < 12 m² in mostly-opened, non-hero footprints are removed.
- **(b)** Re-baseline all colliders from today's build. That is a much bigger change and needs the robot plus a full QA.

I recommend (a). It is about 30 minutes; I'll do it if you OK it.

### Robot (`node tools/robot.mjs --quick --out reports/fix-w12/buildings/robot`)

The run used the shipped build (no collider change): 517 km, ways 99.9%, docks 21/21, 72 actionable spots.

- **Buildings-owned actionable clusters:** 25 at w11-final → **9** now, after the 20 excluded ways.
- **Left by design:** the grazing ways I chose not to exclude: 686 / 46895346, 973 / 44647283 (Lucy-Dutoit), 767 / 916821899 and 1012 / 360123305.
- **Not yet triaged against w11:** 1424 / 1330250780, 2758 / 1178132385 and 2753 / 1554168053.
- **Hero-owned:**
  - 901 / 871158718. 901 is a hero id, so it is not mine to drop.
  - hero-gare:station / 1006309927, which is for hero-gare.
- **Other owners:** terrain 46, bridges 12, props 3 and trees 2.

Details are in `robot/stuck.json` and `robot/README.md`.

**Tests:** I did not re-run them after the final Part 3 rebuild. The last full run (338/338 passed) was after Part 2. The Part 3 rebuild should match the Part 2 build because both attempted changes were reverted, and colliders are still byte-identical to `/tmp/fac-backup`.
