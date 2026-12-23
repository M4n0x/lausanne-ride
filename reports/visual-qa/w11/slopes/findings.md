# Visual QA Report — `slopes` (Round 3 / `w11`)

- **District:** Lausanne lower slopes between Ouchy and Gare (`x ∈ [-900, 700]`, `z ∈ [-150, 500]`)
- **Coverage:** 170 street and footpath stops across 57 streets (284 standard chase/left/right views + 47 round-2 re-verification views + 9 targeted free-camera close-ups; 0 capture or console errors)
- **Round-2 verification (`verify.json`, 26 items):** **3 fixed**, **8 improved**, **15 not fixed**, **0 cannot tell**
- **Round-3 findings (`findings.json`, 28 items):** **15 high**, **11 medium**, **2 low** (all 15 high-severity crops in `crops/`)

---

## Round-2 Verification Summary

| Status | Count | Round-2 IDs |
|---|---:|---|
| **Fixed** | **3** | `slopes-w10-04` (north Délices M2 right track burial cleared), `slopes-w10-09` (bicycle tires & shoes now sit flush on asphalt), `slopes-w10-17` (merged/tree-clipped pedestrians fixed & faces improved) |
| **Improved** | **8** | `slopes-w10-01` (wall spikes gone on Tilleuls/Église-Anglaise/Allinges/Jurigoz, still present on Alpes/Parc de Milan/Ramuz/Messidor/Beauregard), `slopes-w10-02` (0/284 chase-cam car clips, but 1 car drove through stationary rider in `c06`), `slopes-w10-06` (parked cars off Closelet sidewalk, turning cars still cut Juste-Olivier curb), `slopes-w10-10` (Florimont street bush removed, trees in asphalt & exposed shrub cores remain), `slopes-w10-14` (windshields mildly reflective, grilles still flat matte-black), `slopes-w10-15` (new framed 3D street doors with handles, ground-floor windows still buried on steep slopes), `slopes-w10-16` (`ZONE 30` order fixed, bike/parking lines still cross stencils & bus zig-zags), `slopes-w10-22` (grates removed at `p150-right`, grates on grass lawns / oversized trunks / pole trunks / floating leaves remain) |
| **Not fixed** | **15** | `slopes-w10-03`, `slopes-w10-05`, `slopes-w10-07`, `slopes-w10-08`, `slopes-w10-11`, `slopes-w10-12`, `slopes-w10-13`, `slopes-w10-18`, `slopes-w10-19`, `slopes-w10-20`, `slopes-w10-21`, `slopes-w10-23`, `slopes-w10-24`, `slopes-w10-25`, `slopes-w10-26` |
| **Cannot tell** | **0** | — |

---

## Top 10 Issues Now (Most Visible First)

1. **SBB railway catenary poles, truss gantry, and wires punch straight through Avenue Juste-Olivier road bridge (`slopes-w11-01`, high, NEW)**
   On the Avenue Juste-Olivier bridge over the SBB tracks, railway overhead catenary masts with brown insulators rise directly out of the asphalt lane next to the rider, while a steel lattice truss and live contact wires slice across the carriageway and oncoming cars.
   - Full: `custom/c01-p045-juste-olivier-catenary.png` · Crop: `crops/slopes-w11-01-juste-olivier-catenary.png`
   - Also: `p045-avenue-juste-olivier-chase.png`

2. **Both open-air Metro M2 tracks buried inside the south Délices tunnel portal, with an unlit pitch-black portal box protruding beside the footpath (`slopes-w11-02`, high, NEW)**
   While the north Délices M2 burial (`slopes-w10-04`) is fixed, at the south Délices M2 tunnel portal both guideways crash straight into a solid grey terrain hump filling the entire portal mouth, and the back of the portal sticks up above ground as a giant pitch-black unlit box right beside the Chemin des Délices footpath.
   - Full: `custom/c02b-p080-delices-black-box-north.png` · Crop: `crops/slopes-w11-02-delices-m2-portal-buried.png`
   - Also: `p080-chemin-des-delices-chase.png`, `p120-chemin-des-delices-chase.png`

3. **Avenue d'Ouchy SBB railway underpass obstructed by terrain mounds through the asphalt and a blocking wall inside the tunnel (`slopes-w11-03`, high, NEW)**
   At the Passage Inférieur d'Ouchy under the SBB tracks, jagged grey terrain waves heave straight through the roadway and yellow bus zig-zags, a solid grey concrete wall closes off almost the entire tunnel interior, a razor-thin gravel deck lip protrudes past the portal, and huge abutment pyramids spill onto both flanks.
   - Full: `custom/c03-p022-ouchy-underpass.png` · Crop: `crops/slopes-w11-03-ouchy-underpass-mounds.png`
   - Also: `p022-avenue-d-ouchy-chase.png`

4. **Sawtooth terrain pyramids still burst through steep-street and park retaining walls (`slopes-w11-04`, high, remaining `slopes-w10-01`, systemic ×8)**
   Spikes were cleared on several streets, but massive green grass and masonry terrain pyramids still burst straight through retaining walls in Parc de Milan (`p006-right`, `p065`, `p070`), Avenue des Alpes (`v-slopes-w10-01`), Avenue Charles Ferdinand Ramuz (`p157`), Chemin Messidor (`p040`), Avenue Beauregard (`p075-right`), and the Juste-Olivier SBB rail cut (`c01`).
   - Full: `p006-unnamed-right.png` · Crop: `crops/slopes-w11-04-retaining-wall-spikes.png`
   - Also: `verify/v-slopes-w10-01.png`, `p065-unnamed-chase.png`, `p157-avenue-charles-ferdinand-ram-chase.png`

5. **Concrete retaining wall and twin dirt mounds placed directly in front of ground-floor shopfronts on Avenue des Alpes (`slopes-w11-05`, high, NEW)**
   Outside "LA DÉGRIFFONNE" on Avenue des Alpes, a thick standalone concrete retaining wall flanked by dark soil cones sits directly in front of the arched retail windows, burying the storefront up to its red canopies.
   - Full: `custom/c06-p029-alpes-shop-wall.png` · Crop: `crops/slopes-w11-05-alpes-shop-wall.png`
   - Also: `p029-avenue-des-alpes-chase.png`

6. **Unsupported horizontal roof/canopy slabs and an elevated rail-yard deck still float in mid-air (`slopes-w11-06`, high, remaining `slopes-w10-03`, systemic ×6)**
   Zero-thickness cantilevered roof slabs remain on Avenue de l'Église-Anglaise, Avenue de la Harpe, and across the SBB rail yard at Chemin du Treyblanc, joined by newly spotted floating slabs beside the Parc de Milan footpath (`p007`) and a single-post brown plank canopy at Chemin des Délices (`p120-left`).
   - Full: `p007-unnamed-chase.png` · Crop: `crops/slopes-w11-06-floating-roof-slab.png`
   - Also: `verify/v-slopes-w10-03.png`, `verify/v-slopes-w10-03b-p021r.png`, `p120-chemin-des-delices-left.png`

7. **Solid building walls and concrete annexes dead-end mapped footpaths and service ways (`slopes-w11-07`, high, remaining `slopes-w10-08`, systemic ×5)**
   Including footpaths in round 3 surfaced several dead-end wall collisions: a concrete building annex blocks the Avenue des Alpes service way (`p037` / `c05`), footpaths slam into solid walls at `p107`, `p032`, and `p151`, and the round-2 passage (`v-slopes-w10-08`) still has the exact same blocking wall, vertical corner daylight slit, and floating horizontal bar.
   - Full: `custom/c05-p037-alpes-blocking-wall.png` · Crop: `crops/slopes-w11-07-wall-blocks-footpath.png`
   - Also: `p107-unnamed-chase.png`, `p032-unnamed-chase.png`, `verify/v-slopes-w10-08.png`

8. **Mapped pedestrian way spawns rider on an unguarded elevated flat roof slab with sheer drop-off (`slopes-w11-08`, high, NEW)**
   On OSM pedestrian way 48396709 (`p035`), the rider sits on a flat grey garage/building roof deck at second-floor elevation with five dark trapezoid shadow cutouts along the rim and no railings overlooking the courtyard below.
   - Full: `custom/c04-p035-floating-roof.png` · Crop: `crops/slopes-w11-08-pedestrian-on-roof.png`
   - Also: `p035-unnamed-chase.png`

9. **Chemin des Délices pedestrian staircase beside the M2 overpass remains mangled (`slopes-w11-09`, high, remaining `slopes-w10-05`)**
   The staircase descending the left overpass abutment still splits into disconnected, crooked overhanging stair flights floating over a steep dark slope with no stringers or handrails.
   - Full: `verify/v-slopes-w10-05.png` · Crop: `crops/slopes-w11-09-delices-mangled-stairs.png`

10. **Bare terrain ridges bulge ~2 m into apartment ground floors and bury windows (`slopes-w11-10`, high, remaining `slopes-w10-07`, systemic ×6)**
    The rough terrain mound at `v-slopes-w10-07` still buries the ground-floor window and slices across the newly framed entrance doors, and steep asphalt slopes similarly bury ground-floor windows on Avenue du Rond-Point (`p011`), Rue de l'Église-Anglaise (`p018-right`), Chemin de Beau-Rivage (`p164`), and unnamed footpaths (`p014`, `p105-left`).
    - Full: `verify/v-slopes-w10-07.png` · Crop: `crops/slopes-w11-10-terrain-in-facade.png`
    - Also: `p011-avenue-du-rond-point-chase.png`, `p105-unnamed-left.png`, `p164-chemin-de-beau-rivage-chase.png`

*(Five additional high-severity findings in `findings.json`: turning cars cutting across the Avenue Juste-Olivier sidewalk & occasional rider collision `slopes-w11-11`; road junction sidewalk wedges & orphan curbs `slopes-w11-12`; bare pale-beige railway sand embankments on Quai Jurigoz `slopes-w11-13`; blank windowless concrete monoliths on Chemin de Montolivet, Saugettes, Beau-Rivage, and Parc de Milan `slopes-w11-14`; and fused/distorted yellow zebra crossing stripes on Avenue d'Ouchy & Avenue de Mon-Loisir `slopes-w11-15`. Notable medium findings include circular tree grates still spawning on grass lawns `slopes-w11-16`, bike/parking lines crossing the newly fixed `ZONE 30` stencils `slopes-w11-18`, severely leaning TL bus stop totems `slopes-w11-19`, villa gable fascia slabs & roof white pinhole sparkles `slopes-w11-20`, grass poking through retail sidewalks `slopes-w11-21`, and low-hanging park branches blocking footpaths `slopes-w11-26`.)*

---

## What Now Looks Convincing

- **Player bicycle grounding & rider polish:** Both bicycle tires and the rider's shoes now sit flush on the asphalt with crisp contact shadows (`verify/v-slopes-w10-09.png`), and the sprung saddle, helmet trim, sunglasses, and hands gripping the handlebars (`verify/v-slopes-w10-09b-c01.png`) look natural and grounded.
- **New framed street doors & shop canopies:** Upgrading flat brown rectangles into recessed framed doors with panels and handles (`verify/v-slopes-w10-15.png`, `p057-avenue-edouard-dapples-left.png`, `p168-chemin-auguste-pidou-right.png`) and giving shop canopies real thickness (`p021-passage-des-saugettes-left.png`, `p012-avenue-edouard-dapples-left.png`) dramatically elevates street-level realism.
- **Traffic clearing away from the chase camera & cleaner pedestrians:** Across all 284 standard round-3 stops, zero vehicles clipped into the chase camera or rode through the cyclist (`verify/v-slopes-w10-02.png`, `verify/v-slopes-w10-09.png`), parked cars stay off sidewalks on Chemin du Closelet (`verify/v-slopes-w10-06b-p016.png`), and pedestrians now space cleanly with recognizable facial features (`p150-avenue-de-montchoisi-right.png`, `verify/v-slopes-w10-17.png`).
- **North Délices M2 open-air guideway & cleaner steep streets:** Both M2 concrete tracks now run smoothly into the north Délices tunnel portal without terrain burial (`verify/v-slopes-w10-04.png`, `custom/c07-m2-open-track-overview.png`), and removing wall spikes on Avenue des Tilleuls (`v-slopes-w10-01b-p080`), Avenue de l'Église-Anglaise (`v-slopes-w10-01c-p050`), and Chemin des Allinges (`p148`) plus fixing `ZONE 30` word order (`p152`, `p165`) and adding crisp retail corners like Avenue de la Harpe (`p125`) and Piscine de Montchoisi (`p144-right`) makes large stretches of the district read genuinely like Lausanne street photography.
