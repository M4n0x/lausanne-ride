# Visual QA Report — `gare` District (Wave 11 / Round 3)

- **Coverage:** 162 road and footway stops (`p000`–`p161`, 270 automated chase + left/right kerb views across 42 streets, zero JS/console errors) plus 37 targeted round-2 verification and landmark close-up views (`verify/v01`–`v22`, `verify/ex01`–`ex03`).
- **Round-2 verification (`verify.json`, 22 findings):** **3 fixed**, **10 improved**, **9 not fixed**, **0 cannot tell**.
  - **Fixed (3):** `gare-w10-10` (Gare de Lausanne *Marquise* train shed roof verified against Wikimedia Commons aerial photos — matches the real 1916 pitched dark-grey standing-seam metal roof with central skylight ridge, open gables, greyer ballast, and visible SBB tracks/trains beyond both ends), `gare-w10-12` (bicycle saddle springs now properly mounted on horizontal rails attached to the seatpost clamp), `gare-w10-13` (articulated `tl` trolleybus twin roof poles now reach up cleanly to touch the overhead catenary wires, and 2D passenger cutouts are replaced by recessed cabin seats/poles).
  - **Improved (10):** `gare-w10-01` (MCBA), `gare-w10-02` (Fraisse underpass), `gare-w10-04` (terrain spikes/walls), `gare-w10-06` (traffic yields to cyclist, parked cars still on sidewalks), `gare-w10-09` (Ecole-Supérieure trees fixed, Grotte tree remains), `gare-w10-15` (Tissot asphalt clear, Place de la Gare grass bleed remains), `gare-w10-16` (pedestrian spacing/faces better, occasional overlaps remain), `gare-w10-18` (new framed residential doors, mannequin still in non-apparel shops), `gare-w10-19` (side window reflections added, front windshields & floating mirrors remain), `gare-w10-22` (warped 45° embankment tree grates removed, roof sparkle remains).
  - **Not fixed (9):** `gare-w10-03`, `gare-w10-05`, `gare-w10-07`, `gare-w10-08`, `gare-w10-11`, `gare-w10-14`, `gare-w10-17`, `gare-w10-20`, `gare-w10-21`.
- **Current findings (`findings.json`):** 27 total — **14 high**, **10 medium**, **3 low**.
- **Structured data:** [`verify.json`](verify.json) | [`findings.json`](findings.json) | **High-severity crops:** [`crops/`](crops/)

---

## Top 10 Most Visible Issues Now

1. **[gare-w11-01] MCBA museum has massive smooth overhanging upper box, windowless concrete-bunker north facade, and broken south diagonal triangle (HIGH, `gare-w10-01`)** — Replaces the old glass/blue-awning box, but still lacks Barozzi Veiga's pale brick vertical fins and tall recessed windows on the Plateforme 10 plaza side, keeps a huge smooth overhang block on top, and shows a protruding beige diamond triangle on the south trackside wall.
   - Images: `verify/v01-mcba-cu04.png`, `verify/v01b-mcba-north-facade.png`, `verify/v01c-mcba-south-tracks.png` | Crop: `crops/gare-w11-01-mcba-overhang-bunker.png`

2. **[gare-w11-02] Footways pass inside hollow single-sided Gare de Lausanne building & west-wing roof sky hole (HIGH, NEW)** — Footways `p084` and `p089` route straight inside the back-face-culled station building where window mullions and reversed `Lausanne Capitale Olympique` letters float in open sky, and a rectangular wall hole opens to the sky beneath the west wing's hipped roof (`p094`).
   - Images: `p089-unnamed-chase.png`, `p084-unnamed-left.png`, `p094-avenue-william-fraisse-chase.png` | Crop: `crops/gare-w11-02-gare-hollow-culled.png`

3. **[gare-w11-03] Freestanding mottled-stone retaining wall still blocks the M2 Lausanne-Gare entrance (HIGH, `gare-w10-03`)** — The ~1.5 m high stone wall remains directly across the flat Place de la Gare plaza in front of `[m] [m2] Lausanne-Gare` and McDonald's.
   - Images: `verify/v03-m2-direct-cu17.png`, `verify/v03b-m2-west-cu17b.png` | Crop: `crops/gare-w11-03-m2-blocked-by-wall.png`

4. **[gare-w11-04] Fraisse underpass has railway sleepers slicing through north ceiling & open-sky pit inside (HIGH, `gare-w10-02`)** — Portals and ceiling lights are much better, but rail track sleepers pierce the north tunnel ceiling, both tunnel bays terminate in solid black walls with an open-sky brick-cliff pit between them (`v02c`), and a grey terrain spike remains beside the south portal (`v02`).
   - Images: `verify/v02b-fraisse-north-cu18.png`, `verify/v02c-fraisse-inside.png`, `verify/v02-fraisse-south-cu05.png` | Crop: `crops/gare-w11-04-fraisse-sleepers-ceiling.png`

5. **[gare-w11-05] Brick/grey terrain pyramids still burst through facades, retaining walls & footways (HIGH, systemic ×14, `gare-w10-04`)** — Tall brick pyramids erupt from an apartment facade on Chemin de Mornex (`p009-right`), pierce retaining walls on Passage des Saugettes (`p152`, `v04`), Passage de Montriond (`p113`), and Rue du Simplon (`p115`–`p117`), jam footway `p003`, and the Fraisse retaining wall (`v04b`, `p111-right`) still buries ~90% of its building facade.
   - Images: `p009-chemin-de-mornex-right.png`, `p152-passage-des-saugettes-chase.png`, `p113-passage-de-montriond-chase.png`, `p003-unnamed-chase.png`, `verify/v04b-fraisse-wall-p066-left.png` | Crop: `crops/gare-w11-05-mornex-pyramids-floating-tree.png`

6. **[gare-w11-06] Glaring triangular sky hole in stone archway soffit across Rue de la Grotte (HIGH, NEW)** — An inverted triangle of blue sky cuts right through the stone building-passage ceiling while flat masonry partitions pinch the street with vertical sky gaps on both sides.
   - Image: `p026-rue-de-la-grotte-chase.png` | Crop: `crops/gare-w11-06-grotte-arch-sky-hole.png`

7. **[gare-w11-07] Oversized brown horizontal beam shoots ~15 m unsupported across mid-air over park stairs (HIGH, NEW)** — The thick brown coping/railing beam running along Promenade Derrière-Bourg / Avenue du Théâtre juts straight across the footpath and stairs at head height.
   - Images: `p033-unnamed-chase.png`, `p027-avenue-du-theatre-chase.png`, `verify/ex01-trolleybus-theatre.png` | Crop: `crops/gare-w11-07-floating-brown-beam.png`

8. **[gare-w11-08] Unsupported beige upper-story box & paper-thin roof slabs floating in mid-air (HIGH, systemic ×6, `gare-w10-05`)** — A large beige upper block cantilevers completely unsupported above a pink building on Boulevard de Grancy (`p114`), alongside unchanged floating beige slabs on Boulevard de Grancy (`v05`) and Avenue de la Gare (`p127`, `v21`).
   - Images: `p114-boulevard-de-grancy-chase.png`, `verify/v05-grancy-p080.png`, `p127-avenue-de-la-gare-chase.png` | Crop: `crops/gare-w11-08-grancy-floating-upper-box.png`

9. **[gare-w11-09] Place de la Gare north plaza still barren with umbrella slab, orphaned `k kiosk` pole & duplicate M2 sign overlap (HIGH, `gare-w10-08`)** — The lone single-pillar beige canopy, sharp dark asphalt rectangle, freestanding `k kiosk` pole with no kiosk, missing north-plaza `tl` bus shelters, and overlapping right M2 red `m` blade sign remain unchanged.
   - Images: `verify/v08-place-gare-p063-left.png`, `verify/v03-m2-direct-cu17.png` | Crop: `crops/gare-w11-09-place-gare-plaza-defects.png`

10. **[gare-w11-10] Skewed building leans into neighbor on Rue du Simplon & stops spawn inside buildings (HIGH, systemic ×3, `gare-w10-07`)** — The tilted wall still intersects the adjacent window while asphalt buries ground-floor storefronts (`v07`), and `v07b` still lands inside a hollow building interior.
    - Images: `verify/v07-simplon-p081-right.png`, `verify/v07b-petit-chene-p012-left.png` | Crop: `crops/gare-w11-10-simplon-skewed-building.png`

*(Also high severity in `findings.json`: **[gare-w11-11]** shopfront text/blade-sign window clipping & arch collisions in `p138-avenue-eglantine-left.png` and `verify/v11-kebab-ruchonnet-p009-left.png`; **[gare-w11-12]** parked cars fully on sidewalks/ramps in `p071-rue-beau-sejour-chase.png` and `p030-avenue-du-theatre-chase.png`; **[gare-w11-13]** floating 2nd-story tree in `p009-chemin-de-mornex-right.png` and tree inside asphalt junction in `verify/v09b-trees-grotte-p020.png`; **[gare-w11-14]** railway viaduct abutment dead-ending footway `p098-unnamed-chase.png`.)*

---

## What Now Looks Convincing

- **Gare de Lausanne hero facade & authentic 1916 *Marquise* train shed** (`verify/v13-trolleybus-cu01.png`, `verify/v10b-gare-tracks-wide-west.png`, `verify/v10c-gare-tracks-wide-east.png`, `p090-unnamed-right.png`): The sandstone station facade, `Lausanne Capitale Olympique` canopy, open-gabled pitched metal train shed with central glass skylight, greyer rail ballast, catenary gantries, and SBB double-decker trains match real Lausanne photography closely.
- **Articulated `tl` trolleybuses connected to overhead wires & traffic yielding to the cyclist** (`verify/ex01-trolleybus-theatre.png`, `verify/v06-traffic-tissot-p088.png`, `verify/v12-saddle-cu20.png`): Twin angled trolley poles now cleanly meet the overhead contact wires, bus interiors show real seats/poles, car side windows reflect surrounding facades, and moving cars reliably stop/clear away from the rider across all 162 stops.
- **Sprung bicycle saddle, reworked rider hands/wrists/helmet trim, and improved pedestrian faces** (`verify/v12-saddle-cu20.png`, `verify/v19b-rider-hands-cu16.png`, `verify/v19c-first-person-cu09.png`, `p087-rue-du-petit-chene-left.png`): The saddle springs now mount properly onto rails, hands grip the handlebars naturally, and pedestrians have notably better faces and proportions.
- **Framed residential street doors, clean commercial avenues, and Rue de l'Ecole-Supérieure** (`p009-chemin-de-mornex-left.png`, `p059-rue-belle-fontaine-chase.png`, `p078-avenue-de-la-gare-chase.png`, `p082-avenue-de-la-gare-chase.png`, `p119-passage-des-saugettes-chase.png`, `verify/v09-trees-ecole-sup-p029.png`): New recessed framed doors, PubliBike racks, `tl` glass bus shelters (`Lausanne Gare`), outdoor cafe tables on Rue du Petit-Chêne (`p087`), and cleared street trees give most streets a convincing Swiss urban look.
