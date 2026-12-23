# Visual QA Report — `slopes` (Round 2 / `w10`)

- **District:** Lausanne lower slopes between Ouchy and Gare (`x ∈ [-900, 700]`, `z ∈ [-150, 500]`)
- **Coverage:** 152 road stops across 61 streets (254 standard views + 12 round-1 re-verification custom views + 5 targeted close-up follow-ups; 0 capture or console errors)
- **Round-1 verification (`verify.json`, 28 items):** **7 fixed**, **14 improved**, **7 not fixed**, **0 cannot tell**
- **Round-2 findings (`findings.json`, 26 items):** **13 high**, **11 medium**, **2 low** (all 13 high-severity crops in `crops/`)

---

## Round-1 Verification Summary

| Status | Count | Round-1 IDs |
|---|---:|---|
| **Fixed** | **7** | `slopes-01` (chase cam rider clip), `slopes-06` (pole in Jardin botanique shelter), `slopes-10` (asphalt white glare), `slopes-13` (Quai Jurigoz mid-air SBB catenary), `slopes-21` (tree trunk base ring seam), `slopes-25` (sports grounds & Piscine de Montchoisi), `slopes-26` (asphalt tar-crack loops & centerline seam) |
| **Improved** | **14** | `slopes-02` (Délices bridge/stairs), `slopes-04` (rebuilt cars & VD plates), `slopes-05` (car placement/collisions), `slopes-07` (steep embankments), `slopes-08` (articulated bus bellows & lifted tree crowns), `slopes-09` (vegetation lighting/placement), `slopes-11` (FP rider hands vs sunk wheels), `slopes-15` (Église Anglaise fixed vs blank Montolivet monolith), `slopes-17` (stringcourse z-fighting fixed vs clipped windows), `slopes-18` (awnings fixed vs blocky interiors/grass on sidewalk), `slopes-20` (signals consolidated to 2 poles vs facing/stop bar), `slopes-23` (grounded pedestrians vs merging), `slopes-27` (Horaire timetable fixed vs leaning totems), `slopes-28` (sunlit cream facade contrast) |
| **Not fixed** | **7** | `slopes-03` (floating roof/rail-yard slabs), `slopes-12` (wall blocking path & daylight slit), `slopes-14` (road junction seams & orphan curbs), `slopes-16` (M2 track buried at Délices), `slopes-19` (overlapping road markings), `slopes-22` (flat dark brown doors & sunken windows), `slopes-24` (protruding villa gable fascia slabs) |
| **Cannot tell** | **0** | — |

---

## Top 10 Issues Now (Most Visible First)

1. **Sawtooth terrain pyramids bursting through the new steep-street retaining walls (`slopes-w10-01`, high, NEW, systemic ×12)**
   The newly added concrete retaining walls do not recess the terrain heightfield behind them, so massive green grass pyramids, grey earth cones, and masonry-textured triangular wedges poke straight through the wall faces across sidewalks and into cobblestone gutters on Avenue des Alpes, Avenue des Tilleuls, Avenue de l'Église-Anglaise, Chemin des Allinges, Quai Jurigoz, Avenue Fantaisie, Avenue C.-F.-Ramuz, and Avenue du Rond-Point.
   - Full: `custom2/f02-p041-wall-closeup.png` · Crop: `crops/slopes-w10-01-retaining-wall-spikes.png`
   - Also: `p080-avenue-des-tilleuls-chase.png`, `p050-avenue-de-l-eglise-anglaise-chase.png`, `p146-chemin-des-allinges-chase.png`, `p018-quai-jurigoz-chase.png`, `p041-avenue-des-alpes-chase.png`

2. **Traffic cars drive through the rider and fill the chase camera with car roofs / hollow interiors (`slopes-w10-02`, high, NEW, systemic ×10)**
   Moving traffic vehicles do not yield to or avoid the player bicycle, clipping straight through the cyclist (`f02-p041`, `p041`, `p131`, `p146`) and parking their roofs or hollow translucent interiors right inside the chase camera (`p013`, `p092`, `p145`, `p038`).
   - Full: `p013-rue-du-simplon-chase.png` · Crop: `crops/slopes-w10-02-car-camera-clip.png`
   - Also: `p092-chemin-antoine-de-chandieu-chase.png`, `p145-chemin-des-allinges-chase.png`, `custom2/f02-p041-wall-closeup.png`, `p149-avenue-charles-ferdinand-ram-chase.png`

3. **Unsupported horizontal roof and rail-yard slabs still float in mid-air (`slopes-w10-03`, high, remaining `slopes-03`, systemic ×4)**
   Zero-thickness horizontal beige roof slabs still jut unsupported over Avenue de l'Église-Anglaise (`c04-p051`), Avenue de la Harpe (`p003`), and Avenue du Rond-Point (`p008`), and a massive elevated slab still stretches across the SBB rail yard on thin vertical posts (`p021-right`).
   - Full: `custom/c04-p051-floating-slab.png` · Crop: `crops/slopes-w10-03-floating-slab.png`
   - Also: `p003-avenue-frederic-cesar-de-la--chase.png`, `p021-chemin-du-treyblanc-right.png`, `p008-avenue-du-rond-point-chase.png`

4. **Terrain embankment still buries the right-hand open-air Metro M2 track at Délices (`slopes-w10-04`, high, remaining `slopes-16`)**
   Immediately north of the Chemin des Délices overpass, a pale beige terrain slope still bulges directly across and completely blocks the right-hand Metro M2 concrete guideway.
   - Full: `custom/c06-p057-m2-overpass-top.png` · Crop: `crops/slopes-w10-04-m2-track-buried.png`

5. **Chemin des Délices pedestrian staircase still mangled into disconnected crooked flights (`slopes-w10-05`, high, remaining `slopes-02`)**
   Although the floating handrails and right-abutment terrain cone are cleaned up, the concrete staircase on the left overpass abutment still breaks into jagged, disconnected overhanging stair treads over a dark dirt bank with no stringers or railings.
   - Full: `custom/c05-p057-delices-bridge.png` · Crop: `crops/slopes-w10-05-delices-stairs.png`
   - Also: `p057-chemin-des-delices-left.png`, `custom/c06-p057-m2-overpass-top.png`

6. **Cars still drive across curbs/sidewalks, park on sidewalks, and collide at junctions (`slopes-w10-06`, high, remaining `slopes-05`, systemic ×9)**
   A dark wagon drives diagonally across the right curb and sidewalk on Avenue Juste-Olivier (`p044`), parked rows straddle sidewalks on Chemin du Closelet (`p016`) and Chemin Antoine-de-Chandieu (`p091`), cars collide at Chemin des Allinges (`p146`), and a white car buries its nose into the Délices stair wall (`c06`).
   - Full: `p044-avenue-juste-olivier-chase.png` · Crop: `crops/slopes-w10-06-car-on-sidewalk.png`
   - Also: `p016-chemin-du-closelet-chase.png`, `p091-chemin-antoine-de-chandieu-chase.png`, `p103-chemin-de-montolivet-chase.png`, `p106-unnamed-chase.png`, `p118-avenue-de-l-elysee-chase.png`

7. **Jagged bare terrain ridge bulges ~2 m upward into an apartment building's ground floor (`slopes-w10-07`, high, NEW)**
   On the unnamed passage at `p087-left`, a massive rough grey terrain mound rises directly against the apartment facade, burying one basement window and slicing across all three entrance doors.
   - Full: `p087-unnamed-left.png` · Crop: `crops/slopes-w10-07-terrain-in-facade.png`
   - Also: `p008-avenue-du-rond-point-chase.png`

8. **Building walls still dead-end mapped passages with vertical daylight slits and floating bars (`slopes-w10-08`, high, remaining `slopes-12`, systemic ×2)**
   The solid grey building wall at `p058` still blocks the mapped path with an open bright vertical corner slit and a floating beige bar on the blank wall, and `p087` still grazes an overhanging blank wall.
   - Full: `p058-unnamed-chase.png` · Crop: `crops/slopes-w10-08-wall-blocks-path.png`
   - Also: `custom/c07-p058-wall-blocking-path.png`, `p087-unnamed-chase.png`, `custom/c08-p087-overhang-wall.png`

9. **Both bicycle tires and the rider's left shoe still sink ~10–15 cm below the asphalt (`slopes-w10-09`, high, remaining `slopes-11`, systemic)**
   While first-person rider hands and wrists look much better (`c01`), road-level front inspection (`c03b`) shows both bicycle tires clipped deep beneath the pavement.
   - Full: `custom/c03b-rider-front-cam.png` · Crop: `crops/slopes-w10-09-sunk-bike-wheels.png`

10. **Trees standing in bare asphalt roads and bushes exposing dark solid inner spheres in intersections (`slopes-w10-10`, high, remaining `slopes-09`, systemic ×6)**
    Bushes no longer blow out to white, but large shrubs with exposed dark charcoal core spheres still sit inside paved streets (`p027-right`, `p029`, `p104`) and full-size trees still grow straight out of paved asphalt with no tree pits (`p122`, `p036`, `p078-left`).
    - Full: `p027-avenue-de-florimont-right.png` · Crop: `crops/slopes-w10-10-bush-in-road.png`
    - Also: `p029-avenue-de-florimont-chase.png`, `p036-avenue-des-alpes-chase.png`, `p122-avenue-floreal-chase.png`, `p078-chemin-de-pre-fleuri-left.png`

*(Three additional high-severity issues in `findings.json`: road junction seams, dead-ending cobblestone gutters, and orphan curb blocks `slopes-w10-11`; bare pale-beige railway sand embankment along Quai Jurigoz `slopes-w10-12`; and massive blank windowless concrete walls on Chemin de Montolivet & Parc de Milan `slopes-w10-13`. Notable medium issues include flat matte-black car windshields/grilles `slopes-w10-14`, flat dark brown residential doors `slopes-w10-15`, overlapping road markings `slopes-w10-16`, merged pedestrians `slopes-w10-17`, protruding villa gable fascia slabs + roof white pinhole sparkles `slopes-w10-18`, and leaning TL bus stop totems `slopes-w10-20`.)*

---

## What Now Looks Convincing

- **Église Anglaise (Christ Church Lausanne):** Transformed from a blank yellow box into a genuine Neo-Gothic stone church with arched lancet windows, buttresses, spire, and slate roof (`p054-avenue-de-l-eglise-anglaise-chase.png`, `custom/c04-p051-floating-slab.png`) — one of the biggest visual wins in round 2.
- **Sports grounds & Piscine de Montchoisi:** Real red-clay tennis courts with crisp white court lines, lined asphalt sports courts (`p036-avenue-des-alpes-right.png`), and a turquoise outdoor swimming pool basin at Montchoisi (`p114-chemin-eugene-grasset-left.png`, `p141-avenue-de-l-elysee-left.png`) completely replace the flat orange-brown dirt planes of round 1.
- **Road surfaces & lighting:** Sunlit asphalt glare is gone (`p104`, `p115`, `p025`, `custom/c01-rider-fp.png`) and the artificial looped tar cracks / razor-straight centerline seam are eliminated (`p021`, `p088`). Dappled sun shadows across matte grey asphalt and granite cobblestone gutters look strikingly photographic on Avenue d'Ouchy (`p015`, `p120`), Avenue de l'Élysée (`p118`, `p142`), and Avenue de Jurigoz (`p089`).
- **Articulated TL buses & lifted avenue trees:** The articulated blue-and-white TL bus on Avenue William-Fraisse now has a properly aligned black ribbed bellows with overhead wires and lifted conifer crowns clearing the bus roof (`p002-avenue-william-fraisse-chase.png`, `custom2/f03-p002-bus-closeup.png`).
- **Rebuilt car silhouettes, varied Swiss plates & clean awnings:** Parked and moving cars now have clean modern proportions, wing mirrors, crisp rectangular lights, and individualized Swiss `VD` plates (`p006-avenue-edouard-dapples-left.png`). Ground-floor shop awnings now step cleanly downward along sloped streets (`p015-avenue-d-ouchy-right.png`, `p105-chemin-de-montolivet-left.png`), horizontal facade stringcourse z-fighting is gone (`p072`, `p102-right`), tree trunk base ring seams are eliminated (`custom/c09-p011-cam-clip-context.png`), and first-person rider hands and wrists gripping the handlebars look natural (`custom/c01-rider-fp.png`).
