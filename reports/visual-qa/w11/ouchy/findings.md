# Visual QA Report — Ouchy (`w11`, Round 3)

**Coverage:** 168 street & footpath stops (280 standard chase/kerb views across 36 streets and unnamed park/residential footpaths) + 53 round-2 verification, rider & Château d'Ouchy roof inspection views (`v00`–`v27`, `chateau-01`–`chateau-06`) + 5 targeted close-ups (`f01`–`f05`). Zero runtime or console errors during capture.

**Château d'Ouchy roof check:** Inspected Château d'Ouchy from 6 elevated angles — north, south, east, west, and two high overhead diagonals (`chateau-01-south-high.png` through `chateau-06-top-ne.png`) plus street views (`v00-spawn-default.png`, `v20-w10-20-catenary-chase.png`). **No roof hole was found:** all red beaver-tail pitched roofs, dormers, conical turrets, chimneys, and the recessed slate-grey flat courtyard roof are cleanly sealed.

## Round-2 Verification Summary (`w10` -> `w11`, 27 findings)

- **Fixed:** 2 (`ouchy-w10-03` AI vehicles swallowing/clipping the rider; `ouchy-w10-09` bicycle tires sunk below road surface)
- **Improved:** 10 (`ouchy-w10-01`, `ouchy-w10-02`, `ouchy-w10-04`, `ouchy-w10-05`, `ouchy-w10-06`, `ouchy-w10-07`, `ouchy-w10-08`, `ouchy-w10-10`, `ouchy-w10-11`, `ouchy-w10-12`)
- **Not fixed:** 15 (`ouchy-w10-13` through `ouchy-w10-27`)
- **Cannot tell:** 0

## Round-3 Findings Summary

**30 total findings** — **13 high**, **13 medium**, **4 low** (25 remaining/partially fixed from round 2 + 5 new defects uncovered largely by the new footpath stops and closer park inspection).

---

## Top 10 Issues Now (Most Visible First)

1. **Coarse terrain pyramids bursting through the Château de Denantou terrace wall, Élysée wall end, and a footpath facade (`ouchy-w11-01`, high, systemic, `prior_id: ouchy-w10-01`)**
   - While the main Avenue de l'Élysée retaining wall face and Chemin du Pont-du-Diable are now clean, a sawtooth row of huge green-and-stone terrain pyramids bursts straight through the yellow terrace wall below Château de Denantou (which also has apartment windows painted on it), two pyramids protrude beside the Élysée wall end, and a sharp pyramid erupts out of a building onto a footpath.
   - Images: `f04-p114-denantou-pyramids.png` (`crops/ouchy-w11-01.png`), `p114-unnamed-right.png`, `v01-w10-01-elysee-right.png`, `p019-unnamed-chase.png`.

2. **Jagged sunken terrain crater and collapsing stairs beside Avenue de Rhodanie at Bellerive (`ouchy-w11-02`, high, NEW)**
   - At `(-805, 665)`, a deep irregular sinkhole plunges directly between the Avenue de Rhodanie sidewalk and the tiled plaza, exposing stretched blurred cliffs and broken floating concrete stairs crashing into the pit.
   - Images: `f01-p083-bellerive-pit.png` (`crops/ouchy-w11-02.png`), `p083-unnamed-chase.png`.

3. **Residential footpath running straight into a building wall, clipping the rider inside (`ouchy-w11-03`, high, NEW)**
   - North of Beau-Rivage at `(-216.3, 523.8)`, a stone footpath leads directly into a beige exterior wall—slicing the cyclist in half and revealing the hollow interior—while an adjacent stone retaining wall covers ground-floor windows and a black railing shoots out of a nearby facade across the path.
   - Images: `p020-unnamed-chase.png` (`crops/ouchy-w11-03.png`), `f02-p020-building-footpath.png`, `p021-unnamed-chase.png`.

4. **Low conifer boughs burying the rider on footpaths and tree trunks inside paths & roofs (`ouchy-w11-04`, high, systemic, `prior_id: ouchy-w10-20`)**
   - Dense conifer branches hang at head height across Chemin de la Vuachère (`p134`), park paths (`p131`), and Quai d'Ouchy (`v04`), while tree trunks stand directly inside paved footpaths (`p053`, `p002`) and punch straight through a wooden shed roof on Chemin de Roseneck (`p015`).
   - Images: `p134-chemin-de-la-vuachere-chase.png` (`crops/ouchy-w11-04.png`), `p053-unnamed-chase.png`, `p002-chemin-des-mouettes-chase.png`, `p015-chemin-de-roseneck-chase.png`.

5. **Paper-thin zero-thickness kiosk/pavilion roofs and trees punching through a hovering Parc Olympique canopy (`ouchy-w11-05`, high, systemic, `prior_id: ouchy-w10-05`)**
   - The Quai des Savoyards kiosk butterfly roof (`v05`) and nearby cantilevered roofs (`p027`) remain razor-thin untextured tan planes, and a large tilted open-sided canopy slab in Parc Olympique (`f03`) hovers over slender posts with full-sized trees growing straight through its roof.
   - Images: `v05-w10-05-kiosk-left.png` (`crops/ouchy-w11-05.png`), `f03-p061-floating-pergola.png`, `p027-unnamed-right.png`.

6. **Circular cast-iron tree grates still spawning on green grass medians and verges (`ouchy-w11-06`, high, systemic, `prior_id: ouchy-w10-11`)**
   - Removed from steep Beau-Rivage lawns, but still sitting visibly on green turf along Jetée d'Osches (`p155`, `p158`), Quai d'Ouchy (`v25`), Chemin de Roseneck (`p015`), Chemin de Montolivet (`p031`), and park paths (`p135-right`, `p140`).
   - Images: `p155-jetee-d-osches-chase.png` (`crops/ouchy-w11-06.png`), `v25-w10-25-parking-meter.png`, `p015-chemin-de-roseneck-chase.png`.

7. **Pedestrian ball-joint shoulders, bench/path merging, and walking through the rider & conifers (`ouchy-w11-07`, high, systemic, `prior_id: ouchy-w10-07`)**
   - Faces improved clearly, but close-up pedestrians still have detached bulbous shoulders and clipping caps (`p145`), merge into two-headed figures on benches (`v26`) and paths (`v27`, `p147`), walk directly through the cyclist (`v05-chase`) and conifer trees (`p150-right`), and walk off Cap de Vaudaire toward the water (`p159`).
   - Images: `p145-quai-de-belgique-chase.png` (`crops/ouchy-w11-07.png`), `v26-w10-26-cap-vaudaire.png`, `v05-w10-05-kiosk-chase.png`, `p150-quai-jean-pascal-delamuraz-right.png`.

8. **AI cars driving across the pedestrian Espace Jacques-Rogge plaza and over a raised traffic island (`ouchy-w11-08`, high, systemic, `prior_id: ouchy-w10-12`)**
   - Cars still drive across the pedestrian plaza beside the Espace Jacques-Rogge PubliBike station (`p107`, `p108-right`), and a white cargo van cuts straight over the raised concrete island and crosswalk at Avenue du Général Guisan (`v12`).
   - Images: `p107-espace-jacques-rogge-chase.png` (`crops/ouchy-w11-08.png`), `v12-w10-12-guisan-junction.png`.

9. **Upside-down `ZONE 30` colliding with yellow bike-lane symbol & parked cars on grass verges (`ouchy-w11-09`, `ouchy-w11-10`, high)**
   - On Avenue Frédéric-César-de-La-Harpe, `ZONE 30` reads upside-down in backwards order and overlaps directly over the yellow bicycle-lane icon (`p077-avenue-frederic-cesar-de-la--chase.png`, `crops/ouchy-w11-09.png`), and on Chemin de la Métairie `30` still clips the cobbled gutter (`v10`).
   - A row of three parked cars still sits completely on the green grass verge behind the curb on Avenue d'Ouchy (`p014-avenue-d-ouchy-chase.png`, `crops/ouchy-w11-10.png`).

10. **Sawtooth quay-tip steps, Musée Olympique colonnade tree & opaque glass, and intersecting moored boats (`ouchy-w11-11`, `ouchy-w11-12`, `ouchy-w11-13`, high)**
    - At `(-340, 842)` south of Beau-Rivage, steps glitch with jagged sawtooth polygons into the white concrete quay coping (`f05-p098-quay-tip.png`, `crops/ouchy-w11-11.png`), and Cap de Vaudaire ends at a pale sandbar lump (`p159`).
    - A tall tree still grows into the Musée Olympique's right-hand marble colonnade (`v08-w10-08-olympic-facade.png`, `crops/ouchy-w11-12.png`), while its entrance glass is flat opaque navy (`p057`).
    - Moored boats along Jetée d'Osches intersect directly through neighboring hulls while stays stab into the concrete quay (`p155-jetee-d-osches-chase.png`, `crops/ouchy-w11-13.png`).

---

## What Now Looks Convincing

- **Player bicycle, tires, saddle, and first-person hands (`v09-w10-09-rider-side-cam.png`, `v09b-w10-09-rider-rear-wheels.png`, `v00-first-person.png`, `v00-first-person-pedaling.png`):** Both tires now rest cleanly tangent on top of the drawn asphalt with zero clipping under the road, the sprung leather saddle and helmet trim look crisp, and first-person hands/wrists on the handlebars read naturally.
- **Traffic clearing the rider & articulated TL trolleybuses (`v03-w10-03-pont-diable-traffic.png`, `f01-p083-bellerive-pit.png`):** Zero vehicles ran through or swallowed the rider across all 168 stops, and the blue-and-white articulated TL trolleybuses with poles contacting the overhead wires look authentic.
- **Château d'Ouchy, Place du Port, and Beau-Rivage Palace (`chateau-01-south-high.png`–`chateau-06-top-ne.png`, `v00-spawn-default.png`, `v09c-w10-09-rider-front.png`, `v13-w10-13-beaurivage-garden.png`):** Château d'Ouchy's masonry, keep tower, dormers, turrets, reflective winter garden, and fully sealed red-tile roofs look postcard-authentic from street and aerial angles alike, alongside Hôtel d'Angleterre, Hôtel du Port, Café du Vieil Ouchy, and the Beau-Rivage Palace.
- **Cleaned-up steep retaining walls & Avenue des Oscherins street view (`v01-w10-01-elysee-right.png`, `v02b-w10-02-oscherins-chase.png`, `p044-chemin-du-pont-du-diable-chase.png`):** The main retaining wall faces on Chemin du Pont-du-Diable, Avenue de l'Élysée, and Avenue des Oscherins now sit solidly down to grade with realistic dappled tree shadows.
