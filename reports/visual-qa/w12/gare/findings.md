# Visual QA Report — `gare` District (Wave 12 / Round 4)

- **Coverage:** 147 new road and footway stops (`p000`–`p146`, 245 automated chase + left/right kerb views across 47 streets, zero JS/console errors), plus 62 round-3 verification views (`verify/w11_*`) and 15 targeted close-up views (`verify/cu01`–`cu15`) — 322 full-resolution images inspected.
- **Round-3 verification (`verify.json`, 27 findings):** **5 fixed**, **8 improved**, **14 not fixed**, **0 cannot tell**.
  - **Fixed (5):**
    - `gare-w11-01`: **MCBA museum** completely rebuilt as Barozzi Veiga's pale grey-beige brick monolith with 3D vertical brick fins, deep-set windows, fair-faced concrete entrance box, incised east gable, and authentic south historic arched locomotive-hall gable (`verify/w11_01_ex-v01b-mcba-north-facade.png`, `verify/w11_01_ex-v01c-mcba-south-tracks.png`).
    - `gare-w11-07`: **Floating brown beam** across Promenade Derrière-Bourg footpath/stairs (`p033`) completely removed (`verify/w11_07-p033-unnamed-chase.png`).
    - `gare-w11-12`: **Parked cars** cleared off sidewalks (Rue Beau-Séjour), stepped ramps & BUS lanes (Avenue du Théâtre), and grassy slopes (Avenue Louis-Agassiz), and sit neatly inside carriageway bays (`verify/w11_12-p071-rue-beau-sejour-chase.png`, `p142-boulevard-de-grancy-chase.png`).
    - `gare-w11-15`: **Circular metal tree grates** removed from green grass lawns and verges (`verify/w11_15-p141-avenue-gabriel-de-rumine-left.png`).
    - `gare-w11-19`: **Bicycle front tire** now rests cleanly on the Place de la Gare asphalt without sinking (`verify/cu13-rider-tire-clean.png`).
  - **Improved (8):** `gare-w11-02` (Gare west-wing roof hole fixed & corridors enclosed in chase views, kerb view `p084-left` still exposes hollow exterior shell + tiny east-wing eave hole), `gare-w11-04` (Fraisse sleepers through ceiling & pit gone, now flat pitch-black dead-end walls + south spike), `gare-w11-05` (`v04` cleaner & Mornex tree grounded, brick/grey terrain pyramids remain widespread), `gare-w11-09` (umbrella slab, asphalt patch, `k kiosk` pole, duplicate M2 sign gone; north-plaza `tl` shelters still missing), `gare-w11-11` (`M3 KEBAB & PIZZA` & `AIMÉ POULY` blade fixed; fascia/arch collisions remain widespread), `gare-w11-13` (Mornex tree grounded & SUBWAY clear; Grotte junction, Florimont courtyard, and `Le Sémaphore` awning tree remain), `gare-w11-16` (parked car over `BUS` gone; `ZONE 30` still overlaps yellow bus line + Eglantine dark triangles remain), `gare-w11-22` (car windshields now have reflection and interior seats; wing mirrors still float detached).
  - **Not fixed (14):** `gare-w11-03`, `gare-w11-06`, `gare-w11-08`, `gare-w11-10`, `gare-w11-14` *(note: close-up `verify/cu09-p098-viaduct-turn.png` clarifies the gravel footway turns west along the retaining wall rather than dead-ending, though the unpillared concrete beam still overhangs the hillside)*, `gare-w11-17`, `gare-w11-18`, `gare-w11-20`, `gare-w11-21`, `gare-w11-23`, `gare-w11-24`, `gare-w11-25`, `gare-w11-26`, `gare-w11-27`.
- **Current findings (`findings.json`):** 27 total — **15 high**, **9 medium**, **3 low**.
- **Structured data:** [`verify.json`](verify.json) | [`findings.json`](findings.json) | **High-severity crops:** [`crops/`](crops/)

---

## Top 10 Most Visible Issues Now

1. **[gare-w12-01] Freestanding stone wall still blocks the M2 Lausanne-Gare metro entrance (HIGH, `gare-w11-03`)** — The ~1.5 m mottled-stone low building footprint still cuts directly across the flat Place de la Gare plaza in front of `[m] [m2] Lausanne-Gare`, McDonald's, and Salt (plus a similar stray stone block at `p012-rue-du-petit-chene-chase.png`).
   - Images: `verify/w11_03-v03-m2-direct-cu17.png`, `verify/w11_03_ex-v08-place-gare-p063-left.png` | Crop: `crops/gare-w12-01-m2-blocked-by-wall.png`

2. **[gare-w12-02] Massive ~30 m curved white roof canopy floats completely unsupported at east Place de la Gare (HIGH, NEW)** — A huge white curved concrete roof slab hovers at second-floor height across the east end of Place de la Gare with zero columns or posts beneath it.
   - Images: `p075-avenue-de-la-gare-right.png`, `verify/cu15-p075-canopy-wide.png` | Crop: `crops/gare-w12-02-gare-floating-canopy.png`

3. **[gare-w12-03] Tall brick/grey terrain pyramids still burst through retaining walls, facades & shopfronts (HIGH, systemic ×16, `gare-w11-05`)** — Massive brick-and-grass terrain wedges protrude straight through railway retaining walls on Passage des Saugettes (`p139`) and Rue du Simplon (`p106`, `p107`), apartment walls on Chemin de Mornex (`p009-right`), a shop window on Rue du Petit-Chêne (`p012`), and the Fraisse retaining wall still buries ~90% of its adjacent building (`v04b`).
   - Images: `p139-passage-des-saugettes-chase.png`, `verify/w11_05-p009-chemin-de-mornex-right.png`, `p106-rue-du-simplon-chase.png`, `p012-rue-du-petit-chene-chase.png` | Crop: `crops/gare-w12-03-saugettes-terrain-pyramids.png`

4. **[gare-w12-04] Floating paper-thin slatted canopy pierced by jagged spikes & orphan concrete slabs on Chemin de Mornex (HIGH, NEW)** — A huge thin white slatted canopy floats horizontally in front of the Chemin de Mornex apartment block while inverted-V black/beige spikes and brick pyramids burst through it, alongside two disconnected blank concrete slabs.
   - Images: `p006-chemin-de-mornex-right.png`, `verify/cu11-p006-mornex-canopy.png` | Crop: `crops/gare-w12-04-mornex-slatted-canopy-spikes.png`

5. **[gare-w12-05] Glaring inverted triangular sky hole in stone archway soffit over Rue de la Grotte (HIGH, `gare-w11-06`)** — Footprint 1131's stone archway ceiling still has a missing triangle opening straight to blue sky, with narrow flat masonry partitions and vertical sky slits on both sides.
   - Image: `verify/w11_06-p026-rue-de-la-grotte-chase.png` | Crop: `crops/gare-w12-05-grotte-arch-sky-hole.png`

6. **[gare-w12-06] Avenue William-Fraisse underpass portals are flat pitch-black dead-end walls + south spike (HIGH, `gare-w11-04`)** — Removing the dug box fixed the ceiling sleepers and open-sky pit, but both underpass mouths now terminate in flat pitch-black walls (zero depth on north) that cars drive straight into, and a tall brick terrain spike remains beside the south portal.
   - Images: `verify/w11_04-v02b-fraisse-north-cu18.png`, `verify/w11_04_ex-v02-fraisse-south-cu05.png` | Crop: `crops/gare-w12-06-fraisse-black-portal-wall.png`

7. **[gare-w12-07] Pedestrian footway north of railway tracks mangled into rock trench & dead-ends into beige pillar (HIGH, NEW)** — Footway `p002` drops along a jagged terrain chute with a rock ridge cutting through the path and places the cyclist nose-first against a solid beige building pillar.
   - Images: `p002-unnamed-chase.png`, `verify/cu02-p002-pillar-trench.png` | Crop: `crops/gare-w12-07-p002-pillar-trench.png`

8. **[gare-w12-08] Black 'Sushizen Grancy' blade sign floats ~3 m high in empty blue sky above 1-story roof (HIGH, NEW)** — On Rue du Simplon, a projecting black blade sign hovers completely detached in mid-air above the 1-story restaurant roofline with no wall or pole behind it.
   - Images: `p141-rue-du-simplon-right.png`, `p141-rue-du-simplon-chase.png` | Crop: `crops/gare-w12-08-sushizen-sky-sign.png`

9. **[gare-w12-09] Unsupported beige upper-story boxes, blank grey skybridge & detached slabs floating in mid-air (HIGH, systemic ×7, `gare-w11-08`)** — Raised LOD2 boxes on Boulevard de Grancy (`p114`, `v05`), a huge windowless grey skybridge block on Avenue de la Gare (`p072-left`), and detached roof/canopy overhangs (`p127`, `v21`) still float with no support below.
   - Images: `verify/w11_08-p114-boulevard-de-grancy-chase.png`, `p072-avenue-de-la-gare-left.png`, `verify/w11_08_ex-v05-grancy-p080.png` | Crop: `crops/gare-w12-09-grancy-floating-box.png`

10. **[gare-w12-10] Full-height residential doors pasted onto a low ~2.5 m garden/retaining wall (HIGH, NEW)** — Along footway `p126`, two brown framed residential doors sit directly on a low grey retaining wall with open sky immediately above, and the second doorframe sticks above the wall top.
    - Images: `p126-unnamed-chase.png`, `p126-unnamed-left.png` | Crop: `crops/gare-w12-10-p126-doors-on-low-wall.png`

*(Also high severity in `findings.json`: **[gare-w12-11]** shopfront lettering/box collisions across arched windows in `p060-avenue-du-theatre-right.png` & `p009-avenue-louis-ruchonnet-left.png`; **[gare-w12-12]** skewed leaning facade on Rue du Simplon & camera spawns inside walls in `verify/w11_10-v07-simplon-p081-right.png` & `p109-unnamed-chase.png`; **[gare-w12-13]** hollow kerb view `verify/w11_02_ex-p084-unnamed-left.png` & small east-wing eave hole at Gare de Lausanne; **[gare-w12-14]** tree growing through `Le Sémaphore` awning in `p111-avenue-d-ouchy-left.png` & tree inside Rue de la Grotte junction; **[gare-w12-15]** broken sheer retaining-wall terrace edge on Promenade Derrière-Bourg `p030-unnamed-chase.png`.)*

---

## What Now Looks Convincing

- **Brand-new MCBA museum at Plateforme 10** (`verify/w11_01_ex-v01b-mcba-north-facade.png`, `verify/w11_01_ex-v01c-mcba-south-tracks.png`, `verify/w11_01-v01-mcba-cu04.png`, `p004-avenue-william-fraisse-chase.png`): A huge leap in photorealism — Barozzi Veiga's pale long-brick volume with crisp 3D vertical fins, deep-set tall glazed slots, fair-faced concrete entrance box, incised east gable, and authentic south historic arched locomotive-hall gable facing the SBB tracks now looks genuinely recognizable as real Lausanne.
- **Gare de Lausanne hero exterior, closed west-wing roof & Marquise train shed** (`verify/cu05-p075-gare-floating-canopy.png`, `verify/w11_02_ex-ex03-gare-west-roof-hole.png`, `verify/w11_ref-v10b-gare-tracks-wide-west.png`, `verify/w11_18_ex-v13-trolleybus-cu01.png`): The west-wing roof hole is gone, the arched glass canopy, PubliBike rack, sandstone masonry, `tl` trolleybus with interior seats/grab poles (`verify/cu13-rider-tire-clean.png`), and 1916 *Marquise* train shed look remarkably convincing.
- **Boulevard de Grancy & residential avenues with cleared parked cars, improved car glass & clean grass verges** (`p142-boulevard-de-grancy-chase.png`, `verify/cu14-car-front-windshield.png`, `verify/w11_12-p071-rue-beau-sejour-chase.png`, `verify/w11_15-p141-avenue-gabriel-de-rumine-left.png`, `p118-avenue-de-la-gare-chase.png`): Parked cars now sit cleanly in blue-zone bays off sidewalks and ramps, car windows show realistic reflections and cabin seats/headrests, grass-verge trees no longer carry metal grates, and bicycle tires & rider hands look natural (`verify/cu13-rider-tire-clean.png`, `verify/w11_19_ex-v19b-rider-hands-cu16.png`).
