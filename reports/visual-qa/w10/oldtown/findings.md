# Visual QA Report — Old Town (`oldtown`, Wave 10 / Round 2)

- **Stops ridden:** 84 road/footway stops (140 street views across 47 streets) + 68 round-1 verification & landmark views (`v_*`, `x01`–`x07`) + 6 targeted follow-up close-ups (`f01`–`f06`) = **214 shots total**.
- **Round-1 verification (32 findings):** **6 fixed**, **18 improved**, **8 not fixed**, **0 cannot tell** (full breakdown in `verify.json`).
- **Round-2 findings:** **27 total** — **14 high**, **9 medium**, **4 low** (structured data in `findings.json`, high-severity crops in `crops/`).

---

## Round-1 Verification Summary

- **Fixed (6):** Hôtel de Ville floating chimney & left-arcade box (`oldtown-03`), buried ankle/knee-height slope awnings (`oldtown-04`), Château Saint-Maire rebuilt (`oldtown-09`), chest-height balconies on Promenade de la Solitude (`oldtown-12`), upturned awning side-gussets slicing fascia signs (`oldtown-20`), wall lantern floating over window glass on Rue Saint-Martin (`oldtown-30`).
- **Improved (18):** Palais de Rumine walls now solid double-sided stone (`oldtown-01`), Rue Pierre-Viret terrain mound replaced by retaining wall (`oldtown-07`), Église Saint-Laurent hand-built (`oldtown-10`), rebuilt cars with crisp taillights & VD plates (`oldtown-11`), stone parapets added along Esplanade du Château & Cathédrale terrace (`oldtown-14`), dashed facade seams eliminated almost everywhere (`oldtown-15`), off-road crosswalk removed near Rue Dr-César-Roux (`oldtown-16`), Cathédrale Portail Montfalcon/buttresses/ashlar added (`oldtown-17`), Pont Bessières arch phantom car shadows gone (`oldtown-18`), florist interiors changed (`oldtown-21`), tree-impaled bench removed (`oldtown-22`), first-person hands & wrists sculpted (`oldtown-23`), Fontaine de la Justice 2-step octagonal base & arcing water jets (`oldtown-24`), pedestrians grounded on stairs (`oldtown-25`), tapered tree branches & circular tree grates added (`oldtown-27`), Rue du Bugnon walkway/retaining walls added (`oldtown-28`), awning checkerboard dither fixed (`oldtown-31`), Palais de Rumine carved door & relief Vaud shields (`oldtown-32`).
- **Not fixed (8):** Rider clipping into arched wall on Terrasse Jean-Monnet (`oldtown-02`), detached protruding storefronts overlapping upper shutters (`oldtown-05`), road/paving z-fighting across squares & lanes (`oldtown-06`), floating beige slab over Place de la Riponne ramp (`oldtown-08`), giant tan ceiling slab hanging over Terrasse Jean-Monnet (`oldtown-13`), floating & buried ground-floor doors on steep hills (`oldtown-19`), blown-out sunlit pale facades & blank foundation skirts (`oldtown-26`), blurry stippled window decals & solid-brown doors (`oldtown-29`).

---

## Top 10 Issues Now (Most Visible First)

1. **Sharp triangular terrain mounds bursting straight through new stone retaining walls, lanes, and upper Escaliers du Marché steps (`oldtown-w10-01`, High, Systemic)**
   - Massive dark asphalt and grass pyramids erupt directly out of the newly added stone retaining walls on Rue Louis-Auguste-Curtat (`p027-rue-louis-auguste-curtat-right.png`, `p071-rue-louis-auguste-curtat-chase.png`), Avenue de Riant-Mont (`p005-avenue-de-riant-mont-chase.png`), Rue Dr-César-Roux (`v_p082-unnamed-chase.png`), and upper Escaliers du Marché (`v_c10-escaliers-upper-chase.png`; crop `crops/oldtown-w10-01-terrain-in-retaining-wall.png`).
2. **Rider & bicycle still clipping halfway inside arched building walls (`oldtown-w10-02`, High, Systemic)**
   - On Terrasse Jean-Monnet (`v_p106-terrasse-jean-monnet-chase.png`, `p080-terrasse-jean-monnet-chase.png`; crop `crops/oldtown-w10-02-rider-in-wall.png`) and Place Marc-Louis-Arlaud (`p051-place-marc-louis-arlaud-chase.png`), the footpath still embeds the rider directly inside the building facade.
3. **Floating horizontal beige slab & lumpy ramp on the west side of Place de la Riponne (`oldtown-w10-03`, High)**
   - Still hovering ~2 m above the ramp with pedestrians clipping underneath and stretched yellow crosswalk bars (`v_p047-place-de-la-riponne-chase.png`, `v_c19-riponne-ramp-glitch.png`; crop `crops/oldtown-w10-03-riponne-floating-slab.png`).
4. **Severe road/paving z-fighting across squares, streets, and road markings (`oldtown-w10-04`, High, Systemic)**
   - Cobblestone strips, grid tiles, and asphalt triangles still slice through Place de la Riponne (`v_p047-place-de-la-riponne-chase.png`), Rue du Valentin (`p038-rue-du-valentin-chase.png`; crop `crops/oldtown-w10-04-road-zfighting.png`), Rue William-Haldimand (`v_p060-rue-william-haldimand-chase.png`), and Rue du Bugnon (`p065-rue-du-bugnon-chase.png`).
5. **Giant featureless tan ceiling slab hanging across the sky over Terrasse Jean-Monnet (`oldtown-w10-05`, High, Systemic)**
   - Unchanged on Terrasse Jean-Monnet (`v_p109-terrasse-jean-monnet-chase.png`, `p083-terrasse-jean-monnet-chase.png`; crop `crops/oldtown-w10-05-floating-ceiling-slab.png`), with similar low overhangs on Place Marc-Louis-Arlaud (`p051-place-marc-louis-arlaud-chase.png`) and Rue de la Tour (`p042-rue-de-la-tour-chase.png`).
6. **Protruding storefront glass boxes & signs overlapping first-floor windows/shutters (`oldtown-w10-06`, High, Systemic)**
   - `BANG & OLUFSEN` (`v_p060-rue-william-haldimand-chase.png`; crop `crops/oldtown-w10-06-protruding-storefront.png`), `MAISON TRICOT` (`v_p101-rue-madeleine-chase.png`), and `Onaluah` (`v_p087-rue-du-bugnon-chase.png`) still jut in front of facades across upper-floor shutters and windows.
7. **Ancien Évêché (Musée Historique) & Place de la Riponne west block rendered as windowless concrete monoliths (`oldtown-w10-07`, High, Systemic)**
   - Directly adjacent to the upgraded Cathédrale, the Ancien Évêché renders as a massive blank concrete fortress (`p072-rue-mercerie-left.png`, `v_c14-cathedrale-terrace-chase.png`; crop `crops/oldtown-w10-07-ancien-eveche-monolith.png`), and the Place de la Riponne west block remains a windowless grey silo (`v_c19-riponne-ramp-glitch.png`).
8. **Coplanar overlapping building facades slicing diagonally through windows & shutters (`oldtown-w10-08`, High, Systemic, New)**
   - Sharp diagonal two-color z-fighting triangles split across neighboring walls on Rue Cité-Devant (`p057-rue-cite-devant-right.png`; crop `crops/oldtown-w10-08-facade-diagonal-zfighting.png`), Place du Tunnel (`p011-place-du-tunnel-chase.png`), and Rue du Valentin (`p003-rue-du-valentin-right.png`).
9. **OSM footway & pedestrians still routed inside Palais de Rumine + z-fighting across its front perron steps (`oldtown-w10-09` & `oldtown-w10-10`, High)**
   - Pedestrians and a lumpy cobblestone/asphalt path still run inside the enclosed Palais de Rumine hall (`v_c18-rumine-missing-wall-back.png`; crop `crops/oldtown-w10-09-rumine-footway-inside.png`), while dark horizontal striping z-fights across the lower center of its front perron staircase (`f05-rumine-perron-steps.png`; crop `crops/oldtown-w10-10-rumine-perron-zfighting.png`) and both Vaud shields read `"LIBERTE ET ATRIE"`.
10. **Pont Bessières broken north approach hump & Cathédrale buttress shop-sign clip (`oldtown-w10-11` & `oldtown-w10-13`, High)**
    - A lumpy hump and grey terrain pyramid still block the north entry to Pont Charles-Bessières (`v_c22-bessieres-on-bridge-chase.png`; crop `crops/oldtown-w10-11-bessieres-approach-mound.png`) alongside a torn white building triangle near the roundabout (`v_d04-bessieres-arch-clean.png`), while a black shop sign and rectangular storefront door clip inside the Cathédrale's north-west buttress (`f03-cathedrale-west-portal-clear.png`; crop `crops/oldtown-w10-13-cathedrale-buttress-shop.png`) beneath bright orange nave roofs (`v_d03-cathedrale-west-facade.png`).

*(Also High severity: floating ~2 m doors & half-buried ground-floor arches/doors on steep hills [`oldtown-w10-12`, `v_p018-chemin-de-couvaloup-right.png`], and SUVs parked sideways on grassy slopes plus boxy sunk-wheel delivery vans [`oldtown-w10-14`, `p022-avenue-montagibert-chase.png`, `p038-rue-du-valentin-chase.png`].)*

---

## What Now Looks Convincing

- **Château Saint-Maire (`v_c20-chateau-st-maire-south.png`, `v_c21-chateau-st-maire-west.png`, `p029-rue-cite-devant-chase.png`):** Night-and-day transformation — the molasse stone base, corbelled machicolations, iconic red-brick Lombard upper floor, round corner turrets with conical corbels, and yellow historic wing look unmistakably like Lausanne.
- **Église Saint-Laurent (`v_p105-rue-adrien-pichard-right.png`, `x02-st-laurent-north.png`):** Warm coursed molasse ashlar, neoclassical pilasters, tall arched windows, panelled wooden double doors, and bell cupola look genuinely architectural and grounded.
- **Hôtel de Ville & Fontaine de la Justice on Place de la Palud (`v_c02-palud-hdv-front.png`, `v_c03-palud-hdv-closeup.png`, `v_d01-fountain-full-statue.png`):** With the floating chimney anchored, the left-arcade box gone, the upturned awning fins fixed, and Fontaine de la Justice given a realistic 2-step octagonal basin with arcing water jets, Place de la Palud reads strongly as real Lausanne.
- **Cathédrale de Lausanne West Front & Terrace Parapet (`v_d03-cathedrale-west-facade.png`, `v_c14-cathedrale-terrace-chase.png`):** The Portail Montfalcon archivolts, stepped corner buttresses, coursed ashlar, and stone terrace parapet are major leaps forward.
- **Clean old-town street facades & awnings (`v_p021-rue-saint-martin-right.png`, `v_p058-rue-mauborget-chase.png`, `v_d09-rider-side-flat.png`):** Removing the dashed UV seams across 40+ facades, fixing buried knee-height awnings, and flipping awning gussets underneath canopies dramatically raised street-level realism.
- **First-person hands & cockpit (`f01-rider-first-person.png`):** Sculpted hands and wrists gripping the handlebars with brake levers, bell, gear indicator, and red frame look crisp and natural.
- **Rebuilt passenger cars & grounded pedestrians (`v_p050-rue-du-valentin-chase.png`, `p026-rue-saint-martin-chase.png`, `f05-rumine-perron-steps.png`):** Clean taillights, legible Swiss `VD` plates, and pedestrians walking cleanly across the Palais de Rumine steps eliminate several jarring round-1 eyesores.
- **Pont Charles-Bessières steel arch underside (`v_d04-bessieres-arch-clean.png`):** Clean green riveted arch over the M2 metro viaduct with no more phantom car shadows bleeding through.
