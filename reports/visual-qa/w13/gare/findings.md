# Visual QA Report — `gare` District (Wave 13 / Round 5)

- **Coverage:** 167 new road and footway stops (`p000`–`p166`, 279 chase + left/right kerb views across 44 streets, zero JS/console errors), plus 74 round-4 verification & rider views (`verify/w12_*`, `verify/rider_*`) and 9 targeted close-ups (`verify/cu01`–`cu09`) — 362 screenshots captured and inspected.
- **Round-4 verification (`verify.json`, 27 findings):** **6 fixed**, **10 improved**, **11 not fixed**, **0 cannot tell**.
  - **Fixed (6):**
    - `gare-w12-08`: **Floating 'Sushizen Grancy' blade sign** in the blue sky above Rue du Simplon removed; fascia board sits cleanly beneath the 1-story roofline (`verify/w12_08-p141-rue-du-simplon-right.png`).
    - `gare-w12-10`: **Residential doors on low retaining wall** (`p126` footway east of Av. de l'Avant-Poste) completely removed (`verify/w12_10-p126-unnamed-chase.png`, `p142-unnamed-chase.png`).
    - `gare-w12-13`: **Gare de Lausanne hollow kerb view (`p084-left`) & east-wing eave hole** sealed by making hero-gare stone/roof materials double-sided (`verify/w12_13-w11_02_ex-p084-unnamed-left.png`, `verify/cu02_east_canopy_underside.png`).
    - `gare-w12-21`: **Clothing racks + cardboard mannequins in non-apparel shops** (`CADSCHOOL ATC`, `Aïfé`, `CHAUSSEURS DE GRANCY`, `Épicerie de Florimont`) replaced with interior retail shelving (`verify/w12_11_ex-p114-avenue-de-la-rasude-right.png`, `verify/w12_21_ex-w11_21-v18-simplon-p081-left.png`).
    - `gare-w12-24`: **Detached floating car wing mirrors** replaced by properly stalk-mounted side mirrors with improved grilles, seats, steering wheels, and reflections (`verify/w12_24-cu14-car-front-windshield.png`).
    - `gare-w12-26`: **Dark grey inner core blobs inside roadside hedges** fixed with fuller leaf coverage and deeper shadowed-green inner cores (`verify/w12_09_ex-w11_26-v21-hedges-p054.png`, `verify/w12_26_ex-w11_26_ex-p102-avenue-du-mont-d-or-right.png`).
  - **Improved (10):** `gare-w12-01` (new M2 glass-balustrade stairwell replaced the stone wall in front of M2/McDonald's, but a freestanding stone wall still blocks Interdiscount/Salt on Place de la Gare and two remain on Rue du Petit-Chêne), `gare-w12-03` (`p139` Passage des Saugettes cleaner, though brick/grey terrain wedges still burst through retaining walls and facades across 14 spots), `gare-w12-06` (Fraisse underpass now has an open lit barrel with ceiling lights and far mouth visible, though a north asphalt hump clips cars at hood height and the south portal has a sky-strip leak + brick spikes), `gare-w12-09` (Grancy box gained rear piers, but front still overhangs and the blank Av. de la Gare skybridge + floating eaves remain), `gare-w12-11` (procedural arch/fascia collisions fixed at BARNES SUISSE, Little Persia, CADSCHOOL ATC, H Coiffure, etc., while projecting awnings still slice sign lettering at `ROBERTO PESI`, `AUX DÉLICES`, `MR SHARK BARBER & TATTOO`, `Le Sémaphore`), `gare-w12-14` (Rue de la Grotte junction tree `v09b` removed; `Le Sémaphore` awning tree and courtyard/sidewalk trees remain), `gare-w12-16` (Av. de la Gare stairs `v14` now have real 3D steps instead of painted stripes, still missing handrails and pale sidewalk triangles still overlap asphalt), `gare-w12-18` (Place de la Gare grass smudges noticeably desaturated, faint olive-green bleed remains), `gare-w12-22` (fewer pedestrian overlaps overall, though pairs still clip occasionally and walkers clip straight into the new M2 stairwell balustrade), `gare-w12-27` (eave window-slicing fixed at `p132`/`p138`, cottage tile roof speckling remains at `v22`).
  - **Not fixed (11):** `gare-w12-02`, `gare-w12-04`, `gare-w12-05`, `gare-w12-07`, `gare-w12-12`, `gare-w12-15`, `gare-w12-17`, `gare-w12-19`, `gare-w12-20`, `gare-w12-23`, `gare-w12-25`.
- **Current findings (`findings.json`):** 27 total — **16 high**, **8 medium**, **3 low**.
- **Structured data:** [`verify.json`](verify.json) | [`findings.json`](findings.json) | **High-severity crops:** [`crops/`](crops/)

---

## Top 10 Most Visible Issues Now

1. **[gare-w13-01] Massive ~30 m curved white roof canopy floats completely unsupported at east Place de la Gare (HIGH, `gare-w12-02`)** — Spans mid-air at second-floor height along Gare de Lausanne's east wing with zero columns or posts.
   - Images: `p085-unnamed-chase.png`, `verify/w12_02-p075-avenue-de-la-gare-right.png`, `verify/cu02_east_canopy_underside.png` | Crop: `crops/gare-w13-01-east-floating-canopy.png`

2. **[gare-w13-02] Floating paper-thin slatted canopy pierced by diagonal bars & brick pyramids on Chemin de Mornex (HIGH, `gare-w12-04`)** — Huge white slatted canopy hovers across the apartment frontage with jagged black V-bars and brick pyramids bursting through it, flanked by two disconnected blank concrete slabs.
   - Images: `p006-chemin-de-mornex-left.png`, `verify/w12_04-p006-chemin-de-mornex-right.png` | Crop: `crops/gare-w13-02-mornex-slatted-canopy-spikes.png`

3. **[gare-w13-03] Glaring inverted triangular sky hole in stone archway soffit over Rue de la Grotte (HIGH, `gare-w12-05`)** — Footprint 1131's stone archway ceiling still has a missing triangle opening straight to blue sky, with narrow masonry partitions and vertical sky slits on both sides.
   - Image: `verify/w12_05-w11_06-p026-rue-de-la-grotte-chase.png` | Crop: `crops/gare-w13-03-grotte-arch-sky-hole.png`

4. **[gare-w13-04] Freestanding grey wall pillar blocks the middle of Passage Belle-Rose archway (HIGH, NEW)** — On Chemin des Trois-Rois, a thick rectangular grey wall stands right in the center of the Passage Belle-Rose building opening, blocking the roadway, with vertical sky slits along both jambs.
   - Image: `p042-chemin-des-trois-rois-right.png` | Crop: `crops/gare-w13-04-belle-rose-passage-pillar.png`

5. **[gare-w13-05] Tall brick/grass/grey terrain pyramids still burst through retaining walls, sidewalks & facades (HIGH, systemic ×14, `gare-w12-03`)** — Prominent wedges protrude on Avenue de la Gare (`p078`), a lone grey pyramid erupts out of the flat Avenue Juste-Olivier sidewalk (`p135-left`), plus Chemin de Mornex (`p009-right`), Rue du Simplon (`p116`, `p121`), Chemin des Épinettes (`p114-right`), concrete fins through the Avenue d'Ouchy stone wall (`p126-left`), and the Fraisse retaining wall burying its building (`v04b`).
   - Images: `p078-avenue-de-la-gare-chase.png`, `p135-avenue-juste-olivier-left.png`, `p114-chemin-des-epinettes-right.png`, `p126-avenue-d-ouchy-left.png` | Crop: `crops/gare-w13-05-gare-terrain-wedge.png`

6. **[gare-w13-06] Pedestrians walk into the sunken M2 Lausanne-Gare stairwell pit & clip through its glass balustrade (HIGH, NEW)** — Although the new glass-balustrade M2 stairwell looks great, pedestrians are not excluded from its rectangle and walk straight through the glass railing into the descending stairs (and clip through the cyclist's front wheel).
   - Images: `p088-unnamed-chase.png`, `verify/cu01_m2_stairwell_overview.png` | Crop: `crops/gare-w13-06-m2-stairwell-pedestrian-clip.png`

7. **[gare-w13-07] Remaining freestanding mottled-stone walls block Place de la Gare (Interdiscount/Salt) & Rue du Petit-Chêne square (HIGH, systemic ×3, `gare-w12-01`)** — While the wall in front of M2/McDonald's is gone, a long ~1.5 m mottled-stone wall still cuts across the plaza in front of Interdiscount/Salt and two similar U-shaped stone walls sit on the Rue du Petit-Chêne cobbled square.
   - Images: `p093-unnamed-chase.png`, `verify/cu05_w12_19_plaza_north_wide.png`, `p089-rue-du-petit-chene-chase.png` | Crop: `crops/gare-w13-07-plaza-stone-wall.png`

8. **[gare-w13-08] Instanced residential street doors stamped straight across ground-floor windows (HIGH, systemic ×6, NEW)** — Thick white-framed brown/grey doors overlap directly over the lower halves of ground-floor glass windows along Chemin des Magnolias (`p036-right`, `p035`), Rue Orient-Ville (`p054-right`), `p039-right`, and `p013`.
   - Images: `p036-chemin-des-magnolias-right.png`, `p039-unnamed-right.png`, `p054-rue-orient-ville-right.png` | Crop: `crops/gare-w13-08-doors-over-windows.png`

9. **[gare-w13-09] Projecting shopfront awnings slice across shop sign lettering (HIGH, systemic ×5, `gare-w12-11`)** — While procedural arch/fascia collisions are fixed, awnings still slice horizontally across the bottom half of wall lettering on Rue du Midi (`ROBERTO PESI`), Rue du Simplon (`AUX DÉLICES`), Rue Belle-Fontaine (`MR SHARK BARBER & TATTOO`), and Avenue d'Ouchy (`Le Sémaphore`).
   - Images: `p024-rue-du-midi-left.png`, `p123-rue-du-simplon-right.png`, `p138-rue-belle-fontaine-right.png`, `verify/w12_11_ex-p111-avenue-d-ouchy-left.png` | Crop: `crops/gare-w13-09-awning-slices-sign.png`

10. **[gare-w13-10] Unnamed footway north of SBB tracks still mangled into trench & dead-ends into beige pillar (HIGH, `gare-w12-07`)** — Footway at (-774, -467) drops through a warped grey chute and terminates nose-first against a solid beige building pillar beside a sheer cliff.
    - Images: `verify/w12_07-p002-unnamed-chase.png`, `verify/w12_07_ex-cu02-p002-pillar-trap.png` | Crop: `crops/gare-w13-10-p002-pillar-trench.png`

*(Other high-severity findings in `findings.json`: **[gare-w13-11]** Avenue William-Fraisse north-portal asphalt ridge clipping cars at hood height + south sky-strip leak & spikes in `verify/w12_06-w11_04-v02b-fraisse-north-cu18.png`; **[gare-w13-12]** Rue du Simplon leaning wall & kerb/footway spawns inside walls in `verify/w12_12-w11_10-v07-simplon-p081-right.png` & `p162-unnamed-right.png`; **[gare-w13-13]** blank grey skybridge & dangling wire on Av. de la Gare + origami folded eaves at `p114-chemin-des-epinettes-left.png`; **[gare-w13-14]** tree growing through `Le Sémaphore` awning in `verify/w12_11_ex-p111-avenue-d-ouchy-left.png`; **[gare-w13-15]** terrain wedge bursting through Promenade Derrière-Bourg railing in `p030-unnamed-chase.png` + broken sheer terrace edge in `verify/w12_15-p030-unnamed-chase.png`; **[gare-w13-16]** cars sunk nose-down into sloped sidewalks on Rue du Simplon `p158` & Avenue de la Gare `p075`/`p078`.)*

---

## What Now Looks Convincing

- **New M2 Lausanne-Gare open stairwell on Place de la Gare** (`verify/w12_01-w11_03-v03-m2-direct-cu17.png`, `verify/cu01_m2_stairwell_overview.png`): Replacing the ugly mottled-stone wall in front of McDonald's with a crisp concrete upstand, glass balustrade, descending steps, and red `[m]` totem transforms the heart of Place de la Gare (once pedestrians are kept outside its rectangle).
- **Cleaned-up ground-floor shopfronts, muted fascias & interior shelving** (`verify/w12_11-p060-avenue-du-theatre-right.png`, `verify/w12_11_ex-p009-avenue-louis-ruchonnet-left.png`, `verify/w12_11_ex-p114-avenue-de-la-rasude-right.png`, `verify/w12_08-p141-rue-du-simplon-right.png`, `p111-boulevard-de-grancy-left.png`): Suppressing procedural arches behind shopfront panels, removing sky-floating blade signs (`Sushizen Grancy`), muting saturated fascia bands, and swapping generic clothing racks for shelving in non-apparel shops (`CADSCHOOL ATC`, `Aïfé`, `Épicerie de Florimont`) makes commercial frontages look dramatically more natural.
- **Vehicles, hedges, rider hands & hero architecture** (`verify/w12_24-cu14-car-front-windshield.png`, `verify/rider_hands_closeup.png`, `verify/w12_13-w11_02_ex-p084-unnamed-left.png`, `verify/w12_09_ex-w11_26-v21-hedges-p054.png`, `verify/gare_wide_tracks_and_mcba.png`, `p149-unnamed-chase.png`): Stalk-mounted car mirrors with interior cabins and skyline reflections, fuller deep-green hedges, articulated rider fingers/thumbs and backpack straps, double-sided Gare de Lausanne masonry, 3D Avenue de la Gare stairs, and park promenades with fountains and benches now read remarkably close to street photography.
