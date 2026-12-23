# Visual QA Report — Old Town (`oldtown`, Wave 11 / Round 3)

- **Stops ridden:** 142 road & footway stops (238 views across 53 streets, including footpaths) + 68 round-2 verification & landmark views (`v*`, `x01`–`x04`) + 7 targeted follow-up close-ups (`f01`–`f07`) = **313 shots total**.
- **Round-2 verification (27 findings):** **0 fixed**, **9 improved**, **18 not fixed**, **0 cannot tell** (full breakdown in `verify.json`).
- **Round-3 findings:** **30 total** — **17 high**, **9 medium**, **4 low** (structured data in `findings.json`, all 17 high-severity crops in `crops/`).

---

## Round-2 Verification Summary

- **Improved (9):** Terrain spikes cleared on Avenue de Riant-Mont & Rue Dr-César-Roux and much cleaner on upper Escaliers du Marché (`oldtown-w10-01`); Terrasse Jean-Monnet deck removes the old arched-wall clip at `[-303.2, -823.8]` (`oldtown-w10-02`); checkerboard road z-fighting gone on Rue du Valentin & Rue du Bugnon (`oldtown-w10-04`); Pont Charles-Bessières bridge deck surface smoother (`oldtown-w10-11`); ~2 m floating doors on Chemin de Couvaloup & Rue Louis-Auguste-Curtat replaced by grounded framed street doors (`oldtown-w10-12`, `oldtown-w10-15`); pedestrians now have painted facial features and yield better on squares (`oldtown-w10-20`); bare asphalt trees removed on Place du Tunnel and paving grates present (`oldtown-w10-22`); rider now sits on the drawn road with a sprung saddle, refined helmet trim, and reworked hands/wrists (`oldtown-w10-25`).
- **Not fixed (18):** Floating beige slab on Place de la Riponne (`oldtown-w10-03`), giant tan ceiling slabs over Terrasse Jean-Monnet / Rue de la Tour (`oldtown-w10-05`), protruding translucent shopfront boxes (`oldtown-w10-06`), Ancien Évêché & Riponne west windowless monoliths (`oldtown-w10-07`), diagonal coplanar facade z-fighting on Rue Cité-Devant (`oldtown-w10-08`), OSM footway routed inside Palais de Rumine (`oldtown-w10-09`), Palais de Rumine perron z-fighting / `'LIBERTE ET ATRIE'` / orange dome (`oldtown-w10-10`), Cathédrale `'TOUR DU BE...'` sign & storefront + orange roofs (`oldtown-w10-13`), parked cars tilted on hills & black-windowed boxy vans (`oldtown-w10-14`), blown-out sunlit cream facades (`oldtown-w10-16`), colliding shop signs & Lego florist cubes (`oldtown-w10-17`), Esplanade parapet clip & Cathédrale terrace stair-gap smear (`oldtown-w10-18`), floating benches on slopes (`oldtown-w10-19`), barren sand hospital grounds around Rue du Bugnon (`oldtown-w10-21`), Passage de l'Hôtel de Ville blank grey tunnel & St-Laurent cobble wedge (`oldtown-w10-23`), blocky Fontaine de la Justice statue/wedge (`oldtown-w10-24`), crosswalk over Place du Tunnel kerb (`oldtown-w10-26`), dashed seam on Rue Louis-Auguste-Curtat (`oldtown-w10-27`).

### Note on the Cathédrale Sign (Previously Unreproducible)
We located and probed the exact sign at the base of Cathédrale de Lausanne:
- **Exact coordinates:** `layer:signs` mesh `signs-main`, world bounding box **`x ∈ [68.12, 68.38], y ∈ [528.51, 529.12], z ∈ [-927.90, -926.41]`** (center **`x = 68.25, y = 528.82, z = -927.15`**).
- **Location:** On the **west face of the southwest tower bay**, immediately south of the Portail Montfalcon entrance (not the northwest corner, and ~15 m north of `z = -911`).
- **What appears:** Black fascia and blade signs reading **`TOUR DU BE...`** (*Tour du Beffroi*), plus a close-LOD modern brown-framed glass storefront with clothing racks that only pops in when the camera/player is nearby (`p123-place-de-la-cathedrale-left.png`, `v13b-cathedrale-nw-buttress-close.png`, `f07-cathedrale-sign-exact.png`; crop `crops/oldtown-w11-06-cathedrale-tour-du-beffroi-sign.png`).

---

## Top 10 Issues Now (Most Visible First)

1. **Tunnel de la Barre portal choked by vertical grey terrain ramp & giant shark-fin spikes (`oldtown-w11-01`, High, New)**
   - At Place du Tunnel (`x=100.7, z=-1265.7`), a steep grey terrain wall completely seals the tunnel mouth while massive dark-grey triangular spikes burst out of the flanking stone retaining walls up to portal-roof height (`f04-barre-tunnel-portal-close.png`, `p017-place-du-tunnel-chase.png`; crop `crops/oldtown-w11-01-barre-tunnel-portal.png`).
2. **Sharp terrain pyramids still bursting through retaining walls across Old Town (`oldtown-w11-02`, High, Systemic)**
   - Three sharp green grass cones erupt out of the retaining wall and warped steps on Rue Dr-César-Roux (`p105-rue-dr-cesar-roux-right.png`; crop `crops/oldtown-w11-02-terrain-spikes-retaining-wall.png`), alongside huge concrete/asphalt pyramids on Place de la Riponne (`p053-place-de-la-riponne-chase.png`), Rue Louis-Auguste-Curtat (`v01a-curtat-retaining-wall-right.png`, `v01c-curtat-south-chase.png`), and Avenue Alexandre-Vinet (`p003-avenue-alexandre-vinet-left.png`).
3. **Rider floating 8 m in mid-air outside the new Terrasse Jean-Monnet deck railing (`oldtown-w11-03`, High, New)**
   - At `x=-335.4, z=-826.9`, the footway spawns the rider hanging outside the metal railing over the street below (`v15a-terrasse-jm-windows-chase.png`, `f06-terrasse-jm-rail-drop.png`; crop `crops/oldtown-w11-03-terrasse-jm-floating-rider.png`), while at `v02a-terrasse-jean-monnet-wall-chase.png` the rider scrapes the railing beside a lumpy concrete trench.
4. **Massive featureless tan cantilevered ceiling slabs across the sky (`oldtown-w11-04`, High, Systemic)**
   - Giant tan slabs hang over west Terrasse Jean-Monnet above lumpy terrain hills burying the arcades (`p141-terrasse-jean-monnet-left.png`, `p140-unnamed-chase.png`; crop `crops/oldtown-w11-04-floating-ceiling-slab.png`), Rue de la Tour (`p066-rue-de-la-tour-left.png`), Place de la Palud (`v25d-rider-pedalling-chase.png`), Place René Auberjonois (`p129-place-rene-auberjonois-left.png`), and Rue Chaucrau (`p135-rue-chaucrau-left.png`).
5. **Footpaths & footbridges dead-ending into solid walls, head-height slabs, and concrete corridors (`oldtown-w11-05`, High, Systemic, New)**
   - Including footpaths this round exposed blocked/broken pedestrian routes: footbridge `way 241870268` sealed by a tan ceiling slab grazing the rider's helmet (`p038-unnamed-chase.png`; crop `crops/oldtown-w11-05-footbridge-ceiling-blocked.png`), `way 1330183715` blocked by grey partition walls (`p074-unnamed-chase.png`), Ruelle du Lapin-Vert blocked by a solid grey wall (`p087-ruelle-du-lapin-vert-chase.png`), `way 347619285` trapped in a windowless concrete canyon (`p114-unnamed-chase.png`), and `way 375442722` routed on an elevated concrete roof with a floating lantern (`p072-unnamed-chase.png`).
6. **`TOUR DU BE...` shop signs & glass storefront embedded in Cathédrale de Lausanne (`oldtown-w11-06`, High)**
   - Exact coordinates `x=68.25, y=528.82, z=-927.15` on the west face of the southwest tower bay (`p123-place-de-la-cathedrale-left.png`, `v13b-cathedrale-nw-buttress-close.png`, `f07-cathedrale-sign-exact.png`; crop `crops/oldtown-w11-06-cathedrale-tour-du-beffroi-sign.png`), plus bright flat orange cathedral nave/aisle roofs (`v13d-cathedrale-west-facade.png`).
7. **Floating horizontal beige slab over west Place de la Riponne ramp (`oldtown-w11-07`, High)**
   - Still hovers ~2 m above the lumpy ramp with pedestrians clipping underneath and stretched crosswalks (`v03a-riponne-slab-chase.png`, `v03b-riponne-ramp-cam.png`; crop `crops/oldtown-w11-07-riponne-floating-slab.png`).
8. **Rider clipping into stone parapets & building facades (`oldtown-w11-08`, High, Systemic)**
   - Rider embedded inside the Esplanade du Château stone parapet corner (`p046-esplanade-du-chateau-chase.png`; crop `crops/oldtown-w11-08-rider-in-parapet.png`) and halfway inside a wall on Place Marc-Louis-Arlaud (`v02b-marc-louis-arlaud-chase.png`).
9. **Ancien Évêché & Place de la Riponne west block as windowless concrete monoliths (`oldtown-w11-09`, High, Systemic)**
   - Blank grey-beige windowless concrete fortress volumes right next to the Cathedral (`v07a-mercerie-eveche-left.png`, `p120-unnamed-left.png`; crop `crops/oldtown-w11-09-ancien-eveche-monolith.png`) and across Place de la Riponne (`v03b-riponne-ramp-cam.png`).
10. **Protruding storefront glass boxes & Palais de Rumine indoor footway / perron z-fighting (`oldtown-w11-10`, `oldtown-w11-11`, `oldtown-w11-12`, High)**
    - `BANG & OLUFSEN` (`p138-rue-william-haldimand-left.png`; crop `crops/oldtown-w11-10-protruding-storefront.png`), `MAISON TRICOT`, and `DAVIDSON` jut out over upper shutters; footway `744363601` still routes inside Palais de Rumine (`p079-unnamed-chase.png`; crop `crops/oldtown-w11-11-rumine-footway-inside.png`); and dark striping still z-fights across Palais de Rumine's lower perron steps beneath `'LIBERTE ET ATRIE'` shields (`v10a-rumine-perron-steps.png`; crop `crops/oldtown-w11-12-rumine-perron-zfighting.png`).

*(Also High severity: Pont Bessières north approach hump & obelisk pyramid [`oldtown-w11-13`], coplanar diagonal facade z-fighting on Rue Cité-Devant [`oldtown-w11-14`], road/plaza polygon overlap on Place de la Riponne [`oldtown-w11-15`], parked cars tilted on hills & boxy black-windowed vans [`oldtown-w11-16`], and ground-floor windows/arches sinking into sloped pavements [`oldtown-w11-17`].)*

---

## What Now Looks Convincing

- **Grounded framed street doors (`v12a-couvaloup-doors-right.png`, `v01c-curtat-south-chase.png`, `p042-chemin-de-couvaloup-left.png`):** The new street doors completely eliminated the jarring ~2 m floating doors on Chemin de Couvaloup and Rue Louis-Auguste-Curtat.
- **Cleaner carriageways & road markings (`v04a-valentin-zfight-chase.png`, `p034-avenue-montagibert-chase.png`, `p075-place-de-la-riponne-chase.png`, `v11c-bessieres-deck-north-cam.png`):** Rue du Valentin and Rue du Bugnon asphalt is clean, `ZONE 30` and `BUS` markings render crisply, and the Pont Bessières bridge deck itself is smooth and well-aligned.
- **Trolleybus poles & traffic yielding (`v03b-riponne-ramp-cam.png`, `f06-terrasse-jm-rail-drop.png`):** TL trolleybus poles reach cleanly up to the overhead catenary wires on Place de la Riponne and Place Bel-Air, and cars stop clearly ahead of the bike instead of driving through the rider.
- **Rider & bike upgrades (`v25b-rider-closeup-side.png`, `v25c-rider-first-person.png`):** The bike tires sit cleanly on the drawn road, the sprung leather saddle and helmet trim read cleanly, and the reworked hands and wrists look natural in first-person view.
- **New Terrasse Jean-Monnet deck & Tour Bel-Air vista (`v02a-terrasse-jean-monnet-wall-chase.png`, `v15a-terrasse-jm-windows-right.png`):** Aside from the railing/footway offset, the tiled terrace with benches, planters, and Tour Bel-Air rising behind it looks genuinely architectural.
- **Historic landmarks (`x01-palud-hdv-front.png`, `x04-chateau-st-maire-south.png`, `v25e-escaliers-pushing.png`, `p126-escaliers-du-marche-chase.png`):** Hôtel de Ville, Château Saint-Maire, Église Saint-Laurent, and the timber-framed Escaliers du Marché with café terraces at the base look unmistakably like real Lausanne.
