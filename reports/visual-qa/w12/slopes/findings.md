# Visual QA Report — `slopes` (Round 4 / `w12`)

- **District:** Lausanne lower slopes between Ouchy and Gare (`x ∈ [-900, 700]`, `z ∈ [-150, 500]`)
- **Coverage:** 154 new street and footpath stops across 53 streets (258 standard chase/left/right views + 52 round-3 verification views + 13 custom free-camera and motion close-ups; 0 capture or console errors)
- **Round-3 verification (`verify.json`, 28 items):** **2 fixed**, **8 improved**, **18 not fixed**, **0 cannot tell**
- **Round-4 findings (`findings.json`, 29 items):** **16 high**, **11 medium**, **2 low** (all 16 high-severity crops in `crops/`)

---

## Round-3 Verification Summary

| Status | Count | Round-3 IDs |
|---|---:|---|
| **Fixed** | **2** | `slopes-w11-05` (retaining wall & dirt mounds blocking LA DÉGRIFFONNE on Avenue des Alpes removed), `slopes-w11-26` (low-hanging branches lifted clear of all Parc de Milan footpaths) |
| **Improved** | **8** | `slopes-w11-01` (Juste-Olivier road bridge raised & cleared of catenary; mast still slices adjacent footbridge), `slopes-w11-02` (pitch-black back box removed & south trench opened; jagged terrain spikes still choke trench & east track), `slopes-w11-04` (wall spikes reduced at Parc de Milan/Ramuz; still burst through walls at `p066`, `p087-right`, Alpes, `p147-right`), `slopes-w11-06` (Parc de Milan & Délices floating slabs removed, rail deck has posts; Église-Anglaise strip & Rond-Point slab remain), `slopes-w11-09` (Délices stair skirts added; flight still crooked), `slopes-w11-16` (grass-lawn tree grates eliminated on Acacias/Dapples/Montolivet; edge-straddling grates remain), `slopes-w11-19` (tree cleared from Métairie shelter; totems still lean, glass milky, Musée Olympique shelter clips into berm), `slopes-w11-28` (Janz Sports sign overlap gone; attic gable intersection remains) |
| **Not fixed** | **18** | `slopes-w11-03`, `slopes-w11-07`, `slopes-w11-08`, `slopes-w11-10`, `slopes-w11-11`, `slopes-w11-12`, `slopes-w11-13`, `slopes-w11-14`, `slopes-w11-15`, `slopes-w11-17`, `slopes-w11-18`, `slopes-w11-20`, `slopes-w11-21`, `slopes-w11-22`, `slopes-w11-23`, `slopes-w11-24`, `slopes-w11-25`, `slopes-w11-27` |
| **Cannot tell** | **0** | — |

---

## Top 10 Issues Now (Most Visible First)

1. **SBB railway road underpasses sealed dead by solid dark blocking walls (`slopes-w12-01`, high, remaining `slopes-w11-03`, systemic ×2)**
   At Avenue d'Ouchy (`verify/v-slopes-w11-03.png`), jagged grey terrain mounds still heave through the roadway and yellow bus zig-zags while a solid dark-grey wall blocks the tunnel mouth and a thin gravel deck lip overhangs; newly spotted at Chemin de Montolivet (`custom/c03-montolivet-underpass-blocked.png`, `p090-chemin-de-montolivet-chase.png`), an identical solid dark-grey wall seals the entire road underpass.
   - Full: `verify/v-slopes-w11-03.png` · Crop: `crops/slopes-w12-01-underpass-blocked.png`
   - Also: `custom/c03-montolivet-underpass-blocked.png`, `p090-chemin-de-montolivet-chase.png`

2. **Massive terrain spikes and mound choking the newly extended Délices south M2 trench (`slopes-w12-02`, high, remaining `slopes-w11-02`)**
   Removing the pitch-black back box and extending the trench ~30 m south fixed the footpath view, but inside the trench a beige stone-textured terrain mound bulges directly into the east M2 track (`custom/c01a-delices-south-portal.png`) and massive jagged stone-and-grass spikes erupt from both walls right in front of the south portal, pinching the M2 train (`custom/c01b-delices-south-trench-deep.png`).
   - Full: `custom/c01b-delices-south-trench-deep.png` · Crop: `crops/slopes-w12-02-delices-m2-spikes.png`
   - Also: `custom/c01a-delices-south-portal.png`

3. **AI traffic drives straight through the stationary cyclist, collides with other vehicles, cuts curbs, and climbs underpass banks (`slopes-w12-03`, high, remaining `slopes-w11-11`, systemic ×5)**
   On Avenue des Alpes (`verify/v-slopes-w11-05.png`), a dark wagon drove straight through the stationary rider with the white helmet sticking out of its roof; on Avenue d'Ouchy (`verify/v-slopes-w11-15.png`), a blue sedan and white van clip through each other; on Avenue Juste-Olivier (`verify/v-slopes-w11-11.png`), an SUV still cuts across the right sidewalk; and at Passage des Saugettes (`p020-passage-des-saugettes-chase.png`), a blue SUV tilts ~35° up the underpass bank.
   - Full: `verify/v-slopes-w11-05.png` · Crop: `crops/slopes-w12-03-car-through-rider.png`
   - Also: `verify/v-slopes-w11-11.png`, `verify/v-slopes-w11-15.png`, `p020-passage-des-saugettes-chase.png`

4. **Sawtooth green grass and stone-textured terrain pyramids still burst through retaining walls (`slopes-w12-04`, high, remaining `slopes-w11-04`, systemic ×7)**
   Despite lower peaks in a few places, sharp green grass and masonry-textured pyramids still poke straight through retaining walls in Parc de Milan (`p066-unnamed-left.png`, `p006-unnamed-left.png`, `verify/v-slopes-w11-04.png`), along the entire SBB rail retaining wall (`p087-unnamed-right.png`), on Avenue des Alpes (`verify/v-slopes-w11-04-alpes.png`, `p036`), and as a giant stone mound beside the Musée Olympique bus stop (`p147-avenue-fantaisie-right.png`).
   - Full: `p066-unnamed-left.png` · Crop: `crops/slopes-w12-04-retaining-wall-spikes.png`
   - Also: `p087-unnamed-right.png`, `p147-avenue-fantaisie-right.png`, `verify/v-slopes-w11-04-alpes.png`

5. **SBB catenary lattice mast and truss still slice through the Avenue Juste-Olivier pedestrian footbridge (`slopes-w12-05`, high, remaining `slopes-w11-01`)**
   The Avenue Juste-Olivier road bridge itself is now cleanly clear of catenary hardware, but a vertical SBB steel lattice mast and truss girder still punch directly through the adjacent pedestrian footbridge (way 1356399201), and the south ramp railing splits into a floating double-rail stub.
   - Full: `custom/c02-juste-olivier-footbridge-catenary.png` · Crop: `crops/slopes-w12-05-footbridge-catenary.png`
   - Also: `p087-unnamed-chase.png`

6. **Unsupported canopy slab slices across storefront lettering above a wildly tilted polka-dot interior card on Avenue du Rond-Point (`slopes-w12-06`, high, NEW)**
   At "AGORA SWISS NIGHT" / "GARAGE AUTO-LUMIERE" (`p012-avenue-du-rond-point-right.png`), a wide unsupported grey/white canopy slices straight across the top of the storefront lettering while the left shop window displays a steeply sloped black-and-white polka-dot interior texture above an undulating asphalt apron.
   - Full: `p012-avenue-du-rond-point-right.png` · Crop: `crops/slopes-w12-06-rondpoint-canopy-checker.png`
   - Also: `custom/c05-p012-rondpoint-canopy-checker.png`

7. **Mapped footpaths place the rider on or beside unguarded elevated flat garage roofs with sheer drop-offs (`slopes-w12-07`, high, remaining `slopes-w11-08`, systemic ×2)**
   OSM pedestrian way 48396709 (`p034-unnamed-chase.png`, `verify/v-slopes-w11-08.png`) still puts the rider on an unguarded elevated roof slab with a sheer drop-off and open sky gap beneath the rim; a second footpath (`p086-unnamed-chase.png`) steps directly onto a flat dark charcoal garage roof with gaps under its edge.
   - Full: `p034-unnamed-chase.png` · Crop: `crops/slopes-w12-07-rooftop-dropoff.png`
   - Also: `verify/v-slopes-w11-08.png`, `p086-unnamed-chase.png`

8. **Solid building walls and concrete annexes still dead-end mapped footpaths (`slopes-w12-08`, high, remaining `slopes-w11-07`, systemic ×6)**
   Footpaths and service ways still run dead into blank building walls at `p132-unnamed-chase.png`, `p056-unnamed-chase.png`, `p109-unnamed-chase.png`, Avenue des Alpes (`verify/v-slopes-w11-07.png`), and the w10-08 passage (`verify/v-slopes-w11-07-w10-08.png`, which still leaks a vertical corner daylight slit with a floating beige wall bar).
   - Full: `p132-unnamed-chase.png` · Crop: `crops/slopes-w12-08-wall-blocks-footpath.png`
   - Also: `verify/v-slopes-w11-07.png`, `verify/v-slopes-w11-07-w10-08.png`, `p056-unnamed-chase.png`

9. **Mangled, skewed concrete staircases cut diagonally across footpaths and hillsides (`slopes-w12-09`, high, remaining `slopes-w11-09`, systemic ×4)**
   Wide concrete stair flights jut diagonally straight across mapped footpaths at `p001-unnamed-chase.png` (also sinking the front wheel into the path step in `custom/c04-p001-crooked-stairs.png`) and `p133-unnamed-chase.png`, while hillside stairs at Parc de Milan (`p066-unnamed-left.png`) and Chemin des Délices (`verify/v-slopes-w11-09.png`) twist crookedly without handrails or stringers.
   - Full: `p001-unnamed-chase.png` · Crop: `crops/slopes-w12-09-skewed-stairs-path.png`
   - Also: `verify/v-slopes-w11-09.png`, `p066-unnamed-left.png`, `p133-unnamed-chase.png`

10. **Bare terrain ridges still bulge ~2 m into apartment ground floors (`slopes-w12-10`, high, remaining `slopes-w11-10`, systemic ×4)**
    A ~2 m grassy/rocky terrain ridge still bulges directly against the Montchoisi apartment facade and slices across its entrance door (`verify/v-slopes-w11-10.png`), while rising sidewalks still bury lower window halves on Rue Voltaire (`p058`) and near Juste-Olivier (`p087`).
    - Full: `verify/v-slopes-w11-10.png` · Crop: `crops/slopes-w12-10-terrain-in-facade.png`
    - Also: `p058-rue-voltaire-chase.png`, `p087-unnamed-chase.png`

*(Six additional high-severity findings in `findings.json`: fused yellow zebra stripes & bus-bay zig-zag collisions `slopes-w12-11`; traffic signal pole & head embedded in building corner `slopes-w12-12`; Musée Olympique bus shelter buried in a steep berm plus leaning TL totems & milky glass `slopes-w12-13`; junction sidewalk prongs & orphan curbs `slopes-w12-14`; bare pale-beige railway sand embankments on Quai Jurigoz & Chemin du Treyblanc `slopes-w12-15`; and blank windowless concrete monoliths on Chemin de Montolivet, Saugettes, Croix d'Ouchy & Parc de Milan `slopes-w12-16`.)*

---

## What Now Looks Convincing

- **Avenue Juste-Olivier road bridge & Avenue des Alpes shopfronts:** Raising the Avenue Juste-Olivier bridge deck (`verify/v-slopes-w11-01-chase.png`) completely eliminated the catenary poles and wires from the traffic lanes, and removing the stray retaining wall and dirt mounds outside "LA DÉGRIFFONNE" (`verify/v-slopes-w11-05.png`) leaves a crisp, believable Lausanne street front.
- **Clean park footpaths & grass-lawn tree bases:** Lifting tree crowns above mapped footways (`verify/v-slopes-w11-26.png`, `verify/v-slopes-w11-26-p068.png`) and removing circular metal tree grates from grass lawns (`verify/v-slopes-w11-16.png`, `verify/v-slopes-w11-16-dapples.png`, `verify/v-slopes-w11-16-montolivet.png`) made Parc de Milan, Chemin de la Vuachère (`p141`, `p146`), and residential avenues look genuinely natural.
- **Rider hands, handlebars, & first-person view:** In `custom/c11-rider-first-person.png`, the rider's hands, wrists, fingers on brake levers, bell, and stem look completely grounded and realistic, and the chase-camera riding posture (`custom/c12-rider-pedalling.png`) sits naturally over the bike.
- **Everyday residential avenues & street details:** Long stretches of Boulevard de Grancy (`p015`), Avenue de Florimont (`p031`), Chemin du Trabandan (`p035` with Alps backdrop), Avenue d'Ouchy (`p076`, `p129`), Avenue de la Harpe (`p117`, `p125`), and Chemin de la Vuachère (`p141` wooden bridge) now read strikingly close to real Lausanne street photos, with crisp Swiss Post mailboxes, street plaques, manhole covers, framed doors, and grounded pedestrians.
