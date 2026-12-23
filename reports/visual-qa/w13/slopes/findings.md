# Visual QA — Round 5 (`w13`) — District `slopes`

**District:** Lower slopes: Av. d'Ouchy, Élysée, Harpe, Mon-Loisir, Montchoisi, Cour  
**Coverage:** 175 new stops ridden (293 views across 57 streets, footpaths included) + 73 round-4 verification views + 8 custom close-up views.

## Round-4 (`w12`) Verification Summary (29 findings)

| Status | Count | IDs |
|---|---:|---|
| **Fixed** | **4** | `slopes-w12-12` (Croix d'Ouchy signal in wall), `slopes-w12-13` (Musée Olympique shelter in berm), `slopes-w12-23` (car grilles/interiors), `slopes-w12-25` (dangling Ramuz trolleybus wire) |
| **Improved** | **9** | `slopes-w12-01` (Av. d'Ouchy barrel opened; Montolivet still sealed & cones remain), `slopes-w12-03` (cars now wait behind rider; edge/parking overlaps remain), `slopes-w12-05` (footbridge catenary mast gone; rail stub remains), `slopes-w12-06` (canopy has posts & sign/dots fixed; posts pierce awnings), `slopes-w12-11` (zebra bars separated; zig-zag & bike-lane clash remains), `slopes-w12-19` (shrub core greener/smaller; still visible & pitless trees remain), `slopes-w12-20` (metal grates cleared; gravel rings hover slightly), `slopes-w12-21` (eave soffits darkened; roof pinhole sparkles remain), `slopes-w12-28` (cream highlights tamed; AO still shallow) |
| **Not fixed** | **16** | `slopes-w12-02`, `04`, `07`, `08`, `09`, `10`, `14`, `15`, `16`, `17`, `18`, `22`, `24` (stop bar only; ped head orientation verified correct), `26`, `27`, `29` |
| **Cannot tell** | **0** | — |

## Round-5 (`w13`) Findings Summary (30 findings)

- **High:** 16 (each with crop in `crops/`)
- **Medium:** 11
- **Low:** 3

## Top 10 Issues Now (Most Visible First)

1. **`slopes-w13-01` (High — Underpass portal gaps & Montolivet wall):** Avenue d'Ouchy's newly opened barrel still has overhanging concrete abutment cones with a daylight gap underneath, interior vertical rib slits, an asphalt threshold hump, and the Closelet totem on the rail deck (`custom/c04-p022-ouchy-underpass-close.png`, `p022-avenue-d-ouchy-chase.png`), while Chemin de Montolivet underpass remains sealed dead (`verify/v-slopes-w12-01-ex1.png`).
2. **`slopes-w13-02` (High — Délices M2 trench spikes):** Massive stone-and-grass terrain spikes still erupt through both trench walls right in front of the south Délices M2 portal (`verify/v-slopes-w12-02.png`).
3. **`slopes-w13-03` (High — Vehicle overlaps & off-road clips):** Parked white cars clip bumper-to-fender beside an oversized parking-lot zebra crossing (`custom/c03-p170-zebra-car-overlap.png`), an SUV drives sideways up the Avenue d'Ouchy underpass abutment (`p022-avenue-d-ouchy-chase.png`), an SUV clips into a garage corner on Avenue Edouard-Rod (`p134-avenue-edouard-rod-chase.png`), an SUV parks on the sidewalk on Chemin Antoine-de-Chandieu (`p099-chemin-antoine-de-chandieu-chase.png`), and moving cars clip at Avenue d'Ouchy (`verify/v-slopes-w12-23.png`).
4. **`slopes-w13-04` (High — New: Passage plugged by terrain):** A rectangular pedestrian passage under a flat concrete terrace off Chemin de Beau-Rivage is plugged solid by jagged grey terrain mounds with vertical corner daylight slits and no upper terrace railings (`custom/c06-p147-terrain-in-passage.png`).
5. **`slopes-w13-05` (High — Retaining-wall terrain spikes):** Sharp green grass and stone sawtooth terrain pyramids still burst through retaining walls across Parc de Milan (`verify/v-slopes-w12-04.png`, `p067-unnamed-chase.png`, `p005-unnamed-chase.png`), the SBB rail corridor (`verify/v-slopes-w12-04-ex1.png`), Avenue des Alpes (`p041-avenue-des-alpes-chase.png`), and Musée Olympique (`verify/v-slopes-w12-04-ex2.png`).
6. **`slopes-w13-06` (High — Unguarded rooftop drop-offs):** Mapped footpaths still route the cyclist onto unguarded flat garage roof decks with sheer drop-offs and open sky gaps at Chemin de Beau-Rivage (`p169-unnamed-chase.png`), east of Avenue des Alpes (`verify/v-slopes-w12-07.png`, `p036-unnamed-chase.png`), and Montchoisi (`verify/v-slopes-w12-07-ex1.png`).
7. **`slopes-w13-11` (High — Blank concrete monoliths):** Civic/religious landmarks still render as completely featureless windowless concrete bunkers on Avenue de Montchoisi (`p156-avenue-de-montchoisi-left.png`), Chemin de Montolivet (`verify/v-slopes-w12-16.png`, `custom/c02-p164-car-off-road.png`), Chemin de Beau-Rivage (`p145-chemin-de-beau-rivage-chase.png`), and Croix d'Ouchy (`p123-avenue-d-ouchy-left.png`), plus the closed blank white Crêt de Montriond pavilion (`p070-unnamed-chase.png`).
8. **`slopes-w13-10` (High — Sidewalk polygons cutting into lanes):** Jagged pale concrete sidewalk slabs and triangular wedges still jut across dark asphalt lanes on Avenue des Alpes (`p041-avenue-des-alpes-chase.png`), Avenue du Grammont (`verify/v-slopes-w12-14.png`), Juste-Olivier (`verify/v-slopes-w12-14-ex1.png`), and Avenue d'Évian (`p045-avenue-d-evian-chase.png`).
9. **`slopes-w13-12` (High — New: Pencil-thin 7-storey apartment tower):** A ~3 m × 3 m, 7-storey freestanding residential tower covered in shuttered bedroom windows on all four sides rises out of Parc de Milan (`custom/c05-p067-skinny-tower.png`).
10. **`slopes-w13-13` & `slopes-w13-14` (High — New: Sliced ground-floor windows):** A blank mustard-yellow plinth wall along Avenue du Rond-Point slices diagonally across dark-framed ground windows above a sawtooth sidewalk (`p013-avenue-du-rond-point-chase.png`), and a diagonal triangle cuts a ground-floor window into a razor sliver on Chemin Antoine-de-Chandieu (`p099-chemin-antoine-de-chandieu-right.png`).

## What Now Looks Convincing

- **Shopfronts & commercial streets:** Avenue d'Ouchy (`p087-avenue-d-ouchy-left.png` — *Dimora Romeo*, *Labo Gelateria*, *Bold Coffee*), Avenue de Cour (`p078-avenue-de-cour-left.png` / `right.png` — *Olivier Massage*, *La Jonque*), Avenue F.-C.-de-La-Harpe (`p138-avenue-frederic-cesar-de-la--right.png` — *Tandem Coiffure*, *Harpe Beauté*), and Avenue de Montchoisi (`p023-avenue-de-montchoisi-chase.png` — *BENU* / *Denner*) look remarkably crisp and convincing with recessed glass, muted fascias, and well-mounted awnings/signs.
- **Vehicles & traffic behavior:** Cars now look vastly more realistic up close with crisp horizontal-slat grilles, side mirrors, Swiss VD license plates, and glossy glass revealing cabin headrests (`verify/v-slopes-w12-23-ex1.png`, `p118-unnamed-chase.png`), and moving cars now brake and wait politely behind the stationary rider (`verify/v-slopes-w12-03.png`).
- **Rider & pedestrians:** First-person rider hands on the handlebars and brake levers look natural (`verify/v-slopes-w12-23-ex2.png`), third-person rider shoulders/backpack read cleanly, and pedestrians sitting on benches (Jardin botanique `p075-right`, Promenade de la Ficelle `p125-chase`) and checking phones (`verify/v-slopes-w12-13-ex1.png`) add genuine street life.
- **Rail, footbridge, and eave fixes:** Clearing the catenary mast off the Juste-Olivier footbridge (`verify/v-slopes-w12-05.png`), opening the Avenue d'Ouchy underpass barrel (`p022-avenue-d-ouchy-chase.png`), darkening roof eave soffits (`verify/v-slopes-w12-21.png`), removing the dangling Ramuz trolleybus wire (`verify/v-slopes-w12-25.png`), and removing straddling metal tree grates (`verify/v-slopes-w12-20.png`) all produced clear visual wins.
- **Hillside panoramas:** Views down over Lausanne rooftops, Lake Geneva, and the Savoy Alps from Crêt de Montriond (`p069-unnamed-right.png`) look genuinely photogenic.
