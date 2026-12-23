# Visual QA Report — `slopes` (Lausanne Lower Slopes: Ouchy to Gare)

- **District bbox:** `x ∈ [-900, 700]`, `z ∈ [-150, 500]`
- **Coverage:** 152 road stops across 61 streets (254 standard views + 12 custom close-ups / rider / first-person / pedalling shots; 0 capture or console errors)
- **Findings summary:** **28 total** — **16 high**, **9 medium**, **3 low** (full structured data in `findings.json`, high-severity crops in `crops/`).

---

## Top 10 Issues (Most Visible First)

1. **Melted/deformed traffic car meshes & identical `VD 418` plates (`slopes-04`, high, systemic ×45)**
   Cars have pinched, lumpy low-poly bumpers, opaque matte-black windshields with no reflection or interior, jagged triangular taillights, and every single vehicle carries the exact same license plate (`418` / `D 418 2`).
   - Full: `p086-avenue-de-montchoisi-chase.png` · Crop: `crops/slopes-04-car-mesh-plate.png`
   - Also: `p069-avenue-de-cour-chase.png`, `p016-chemin-du-closelet-chase.png`, `p119-avenue-d-ouchy-chase.png`, `p062-rue-jean-jacques-cart-chase.png`

2. **Chase camera clips straight inside the rider's torso and legs (`slopes-01`, high, systemic ×2)**
   On narrow streets with low conifer branches or close walls behind the bike, the chase camera spring-arm collapses inside the rider mesh, blocking 50–70% of the viewport with back-face-culled grey trouser polygons.
   - Full: `p139-chemin-de-brillancourt-chase.png` · Crop: `crops/slopes-01-cam-clip.png`
   - Also: `p011-rue-de-l-eglise-anglaise-chase.png` (root cause in `custom/c09-p011-cam-clip-context.png`, `custom/c10-p139-cam-clip-context.png`)

3. **Sunlit asphalt roads & sidewalks blow out to blinding pure-white glare (`slopes-10`, high, systemic ×14)**
   Whenever riding toward or at a grazing angle to the sun, asphalt and concrete hit pure `#FFFFFF` specular clipping, wiping out road grain and markings.
   - Full: `p104-chemin-de-montolivet-chase.png` · Crop: `crops/slopes-10-asphalt-glare.png`
   - Also: `p115-avenue-de-mon-loisir-chase.png`, `p025-chemin-de-longeraie-chase.png`, `p052-avenue-d-ouchy-chase.png`, `custom/c02-rider-pedalling.png`

4. **Vehicles intersect each other, park onto sidewalks, or bury into roadside foliage (`slopes-05`, high, systemic ×8)**
   Two white cars merge through each other at Chemin Antoine-de-Chandieu, an entire row of cars parks halfway onto the sidewalk on Chemin du Closelet, and a white car buries its front corner into roadside conifer branches on Avenue de l'Élysée.
   - Full: `p092-chemin-antoine-de-chandieu-chase.png` · Crop: `crops/slopes-05-cars-intersecting.png`
   - Also: `p016-chemin-du-closelet-chase.png`, `p142-avenue-de-l-elysee-chase.png`, `p093-unnamed-left.png`, `p143-avenue-antoine-michel-servan-chase.png`

5. **Paper-thin horizontal roof/terrace slabs floating unsupported across streets & rail yards (`slopes-03`, high, systemic ×4)**
   Zero-thickness horizontal beige slabs jut 10+ m into mid-air over Avenue de l'Église-Anglaise, hover detached over Avenue de la Harpe, and stretch across the SBB rail yard on thin posts near Chemin du Treyblanc.
   - Full: `custom/c04-p051-floating-slab.png` · Crop: `crops/slopes-03-floating-slab.png`
   - Also: `p051-avenue-de-l-eglise-anglaise-left.png`, `p003-avenue-frederic-cesar-de-la--chase.png`, `p021-chemin-du-treyblanc-right.png`

6. **Steep railway & roadside embankments render as bare beige desert sand dunes (`slopes-07`, high, systemic ×9)**
   Along Quai Jurigoz, Avenue de l'Église-Anglaise, and Avenue C.-F.-Ramuz, steep slopes render as smooth pale sand mounds while stone retaining walls stop abruptly or clip in jagged teeth.
   - Full: `p018-quai-jurigoz-chase.png` · Crop: `crops/slopes-07-sand-embankment.png`
   - Also: `p047-quai-jurigoz-chase.png`, `p050-avenue-de-l-eglise-anglaise-chase.png`, `p149-avenue-charles-ferdinand-ram-chase.png`

7. **Délices Metro M2 overpass: mangled staircase, abutment terrain cone & buried M2 track (`slopes-02` & `slopes-16`, high)**
   The pedestrian staircase beside the Chemin des Délices overpass collapses into intersecting zigzag concrete triangles, a smooth grey cone protrudes from the stone wing-wall, and a pale terrain slope bulges right across and buries the northbound M2 concrete guideway.
   - Full: `custom/c05-p057-delices-bridge.png` & `custom/c06-p057-m2-overpass-top.png`
   - Crops: `crops/slopes-02-delices-bridge.png`, `crops/slopes-16-m2-track-buried.png`

8. **TL articulated buses & trolleybuses: missing bellows/stepped hull, blank rears, misaligned poles (`slopes-08`, high, systemic ×2)**
   On Avenue William-Fraisse the articulated bus is missing its accordion joint and its halves are laterally offset by ~30 cm with a conifer branch poking through the body; on Avenue C.-F.-Ramuz the trolleybus rear is a blank flat slab with neon-pink square taillights and poles pointing into empty sky beside the overhead wires.
   - Full: `p002-avenue-william-fraisse-chase.png` · Crop: `crops/slopes-08-bus-articulation.png`
   - Also: `p150-avenue-charles-ferdinand-ram-chase.png`

9. **Trees and white-glaring bushes standing directly inside paved roads & intersections (`slopes-09`, high, systemic ×7)**
   Bushes with blown-out white tops and exposed solid inner spheres sit directly in intersections (Avenue de Florimont, Chemin de Montolivet), and full-size trees grow straight out of asphalt carriageways without tree pits (Avenue Floréal, Avenue des Alpes, Avenue du Grammont).
   - Full: `p029-avenue-de-florimont-chase.png` · Crop: `crops/slopes-09-bushes-in-road.png`
   - Also: `p122-avenue-floreal-chase.png`, `p027-avenue-de-florimont-right.png`, `p104-chemin-de-montolivet-chase.png`, `p036-avenue-des-alpes-right.png`

10. **Bicycle wheels sunk 15–20 cm into asphalt & low-poly rider hands/body (`slopes-11`, high, systemic)**
    Close-up road-level inspection reveals both bicycle tires clipped deeply beneath the road mesh, while first-person and close-up views expose chunky sausage-cylinder fingers, smooth tube arms, and sharp elbow kinks.
    - Full: `custom/c03b-rider-front-cam.png` · Crop: `crops/slopes-11-sunk-bike-wheels.png`
    - Also: `custom/c01-rider-fp.png`, `p011-rue-de-l-eglise-anglaise-chase.png`

*(Other high-severity issues in `findings.json`: pole piercing the "Jardin botanique" bus shelter roof `slopes-06`, buildings blocking mapped paths with daylight corner slits `slopes-12`, SBB catenary wires ending in mid-air `slopes-13`, dead-ending cobblestone gutters and orphan curbs `slopes-14`, and Église Anglaise rendered as a blank yellow box `slopes-15`.)*

---

## What Already Looks Convincing

- **Authentic Lausanne local identity & signage:** Real local shop names pulled cleanly into the streetscape (`Bread Store` on Avenue d'Ouchy, `BENU` pharmacy with glowing green cross, `DENNER` on Sous-Gare, `COIFFURE LIBRE COUR`, `SEVDA COIFFURE ET BARBIER`, `Kiss The Ground` on Boulevard de Grancy), authentic TL bus stop totems (`Dapples`, `Jardin botanique`, `Mont-Fleuri`, `Jurigoz`, `Métairie`), yellow Swiss `La Poste` mailboxes, red Swiss fire hydrants, and crisp `ZONE 30` signs.
- **Street proportions, slopes, and vistas:** The steep Sous-Gare / Ouchy hill geometry, granite cobblestone roadside gutters, narrow residential *chemins*, and glimpses down toward Lake Léman, the Alps, and the SBB red-and-white double-decker trains along Quai Jurigoz immediately read as Lausanne.
- **Overhead trolleybus wire network & dappled tree shadows:** On main axes like Avenue d'Ouchy, Avenue de l'Élysée, and Avenue de Jurigoz, the overhead catenary web, weathered yellow Swiss pedestrian crossings, cast-iron manhole covers, and dappled sun shadows under avenue trees create a very strong first impression—especially in shaded areas (`p075-avenue-de-cour-chase.png`, `p118-avenue-de-l-elysee-chase.png`, `p129-avenue-edouard-rod-chase.png`).
- **Period Lausanne apartment silhouettes:** Many 19th-century and mid-century Lausanne apartment blocks (green shutters, iron balconies, warm ochre/cream/pink plaster palettes) already sit well together at medium distance (`p045-quai-jurigoz-chase.png`, `p126-avenue-edouard-rod-chase.png`, `p078-chemin-de-pre-fleuri-right.png`).
