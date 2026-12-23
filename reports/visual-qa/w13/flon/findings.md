# Flon District Visual QA — Round 5 (w13)

District: **Flon, Place de l'Europe, Grand-Pont, Chauderon, Montbenon, Bel-Air, Rue de Genève** (`flon`, bbox `[-900, -900, -160, -550]`).  
Stops ridden: **191 stops** across **33 streets** (319 street views + 67 round-4 verification views + 13 targeted close-ups = 399 screenshots inspected).

## Round-4 Verification Summary (30 findings)

| Status | Count | IDs |
|---|---:|---|
| **Fixed** | **3** | `flon-w12-22`, `flon-w12-26`, `flon-w12-27` |
| **Improved** | **15** | `flon-w12-01`, `03`, `04`, `06`, `07`, `08`, `09`, `12`, `14`, `16`, `18`, `20`, `24`, `29`, `30` |
| **Not fixed** | **12** | `flon-w12-02`, `05`, `10`, `11`, `13`, `15`, `17`, `19`, `21`, `23`, `25`, `28` |
| **Cannot tell** | **0** | — |

Round-5 findings tally: **30 total** — **13 high**, **15 medium**, **2 low** (including 3 newly surfaced high-severity issues and 1 backpack-strap regression on the reworked rider).

---

## Top 10 Issues Now (Most Visible First)

1. **[HIGH] Grand-Pont north full-width vertical deck step slicing trolleybuses, missing left parapet, and south drop notch (`flon-w13-01`)** — `extra/x-w13-grand-pont-north.png` (crop: `crops/flon-w13-01-grand-pont-step.png`). A ~0.7 m vertical step across the north deck slices directly through both passing articulated TL trolleybuses, clips the chase camera at `p057`, leaves the elevated left drop unguarded, and pairs with a sharp vertical notch at the south bridge approach (`p189-rue-du-grand-pont-chase.png`).
2. **[HIGH] Five-peak M-W-M-W zigzag retaining wall above Place de l'Europe & broken/pierced retaining walls district-wide (`flon-w13-02`)** — `p080-place-de-l-europe-chase.png` (crop: `crops/flon-w13-02-zigzag-wall.png`). Five giant saw-tooth wall peaks with green triangles remain under Grand-Pont, alongside broken floating wall blocks on Rue de la Vigie (`p012-rue-de-la-vigie-left.png`) and huge grassy blocks bursting through retaining walls on Chemin de Villard (`p147`) and Avenue de Savoie (`p150-left`).
3. **[HIGH] Deep unguarded rocky/grassy pit beside Interface Flon lift tower & torn tram-track paving (`flon-w13-03`)** — `p081-place-de-l-europe-left.png` (crop: `crops/flon-w13-03-europe-pit.png`). While the crater beside the tram tracks and the track hedge are gone, a second ~4 m deep unguarded pit still gapes right beside the red lift tower (with a tree trunk rising out of its pit wall) and torn beige polygons still scar the tram rails (`verify/v-flon-w12-04.png`).
4. **[HIGH] Remaining sidewalk terrain pyramids & shark-fin spikes swallowing storefronts (`flon-w13-04`)** — `p189-rue-du-grand-pont-left.png` (crop: `crops/flon-w13-04-sidewalk-pyramids.png`). Rue des Côtes-de-Montbenon sidewalks are now flat, but large grey mounds still erupt across the sidewalk in front of Portes Saint-François (`p189-left`), beside the Place de l'Europe crosswalk (`p078-right`, `p081-left`), on Chemin de Mornex (`extra/x-w13-mornex-monolith.png`), and along Rue du Petit-Chêne (`verify/v-flon-w12-06-ex2.png`).
5. **[HIGH] Paper-thin floating roof slabs, awning-clipping cantilever, detached hollow turret & hollow château roof (`flon-w13-05`)** — `p189-rue-du-grand-pont-right.png` (crop: `crops/flon-w13-05-floating-roofs.png`). A long white flat slab cantilevers through a green shop awning beneath a jagged floating roof sliver and detached hollow turret at Rue du Grand-Pont south, a wide grey canopy floats unsupported on Chemin de Mornex (`extra/x-w13-mornex-monolith.png`), and the twin-turret château above Grand-Pont still has an open roof hole (`verify/v-flon-w12-08-ex2.png`).
6. **[HIGH] Diagonal vertical asphalt step on Rue du Petit-Chêne & warped cliff ridge on Chemin des Charmettes (`flon-w13-06`)** — `p176-rue-du-petit-chene-chase.png` (crop: `crops/flon-w13-06-petit-chene-step.png`). A ~30 cm vertical step cuts diagonally across Rue du Petit-Chêne right beneath the bike, and Chemin des Charmettes (`p173-chemin-des-charmettes-chase.png`) still warps into a steep ridge next to an unguarded cliff drop.
7. **[HIGH] Footways trapping rider in 1 m sheer dead-end concrete canyons & unguarded sawtooth Montbenon drops (`flon-w13-07`)** — `p158-unnamed-chase.png` (crop: `crops/flon-w13-07-dead-end-canyon.png`). Way `45779956` traps the rider inside 1 m-wide vertical wall canyons (`p158`, `p161`) and against walls (`p163`), while the Montbenon terrace edge (`p164`, `extra/x-w13-montbenon-sawtooth.png`) shows sawtooth concrete wall notches above an unguarded drop.
8. **[HIGH] Stone fountain trough blocking Montbenon footpath & two trees growing through reflecting pool coping (`flon-w13-10`, NEW)** — `p098-unnamed-chase.png` (crop: `crops/flon-w13-10-montbenon-fountain.png`). A drinking-fountain trough sits smack across the cobblestone lane on Esplanade de Montbenon while two tree trunks pierce the curved stone rim and water basin of the adjacent circular pool (`extra/x-w13-montbenon-fountain.png`).
9. **[HIGH] Overlapping double shop-awning text on Rue du Grand-Pont (`flon-w13-12`, NEW)** — `p054-rue-du-grand-pont-left.png` (crop: `crops/flon-w13-12-awning-overlap.png`). `Dubaï Fast Food` and `SIAM THAÏ FOOD LAUSANNE` are printed directly on top of each other as garbled white lettering on the same red awning valance beside a stucco wedge cutting across the neighbouring glazing.
10. **[HIGH] Blank grey occlusion box blocking Rue de Genève arcade & freestanding Chemin de Mornex monoliths (`flon-w13-13`, `flon-w13-11`)** — `p042-rue-de-geneve-chase.png` (crop: `crops/flon-w13-13-geneve-box.png`) and `p159-unnamed-right.png` (crop: `crops/flon-w13-11-mornex-monoliths.png`). A giant blank grey box wall still seals the arched bays along Rue de Genève (`p042`, `p045`), and two tall freestanding concrete slabs jut straight out of the sloping asphalt ramp overlapping doors at `p159-right`.

---

## What Now Looks Convincing

- **Terrasse Jean-Monnet (`verify/v-flon-w12-03.png`, `p047`, `p051`, `verify/v-flon-w12-30-ex1.png`):** A standout transformation — the giant concrete monolith is completely gone, the parapet railing is closed cleanly all the way around, the stray diagonal footway strip disappeared, and the warm terracotta paving, wooden planters, and parasols overlooking Bel-Air look genuinely photorealistic.
- **Place de l'Europe TL pavilion & tram corridor (`verify/v-flon-w12-04.png`, `p072`, `verify/v-flon-w12-16.png`, `verify/v-flon-w12-18.png`):** The rebuilt glazed TL agency pavilion with black mullions and planted roof, the finished `métro` sign back, the cleared tram tracks (no more hedge or trackside crater), the crisp unobstructed zebra crossing, and the deduplicated bus totem make the plaza far more believable.
- **Chapelle de Guillaume Tell on Esplanade de Montbenon (`p117-unnamed-right.png`, `p120-unnamed-left.png`, `verify/v-flon-w12-14-ex2.png`):** Rebuilt in pale Vaudois freestone masonry with a steep tiled roof and arched grille door — completely unrecognizable from the old yellow wooden shed.
- **Flon & Rue du Grand-Chêne shopfronts (`verify/v-flon-w12-12.png`, `verify/v-flon-w12-22.png`, `verify/v-flon-w12-27.png`, `extra/x-w13-riding-flon.png`):** Lausanne Palace's arches now read as real reflective glass with interior depth, fascia signs (`POMPES FUNÈBRES`, `Punk Bar`, `KFC`) sit cleanly on unobstructed transom bands, the protruding glass fin on Rue Grand-Saint-Jean is gone, `Candies` no longer displays hanging clothes, and Rue des Côtes-de-Montbenon sidewalks (`p096`, `p104`) are now completely flat and free of terrain pyramids.
- **Vehicles, benches & first-person rider cockpit (`extra/x-w13-v-flon-w12-26.png`, `p057-rue-du-grand-pont-left.png`, `extra/x-w13-first-person.png`):** Estate wagons and sedans now have clean tailgates, attached mirrors, grilles, and grounded tyres; bench-seated pedestrians sit cleanly in front of backrests; and the rider's reworked fingers, thumb, handlebars, and brake cables look natural in first-person view.
