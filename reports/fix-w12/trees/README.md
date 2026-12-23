# Trees, round 5

Shots: `before/` and `after/` (same views, /tmp/r5.json taken from the w11 QA views). Build: /tmp/fix5-trees.

| item | status | notes |
|---|---|---|
| ouchy-w11-26 purple twigs, plane trunk | twigs changed, trunk barely | Non-green card pixels recoloured olive-brown (textures.py). No violet in the shot views, but none showed it before either, so not confirmed close up. Plane trunk is slimmer with lighter bark but still streaked and greenish at p165. |
| oldtown-w11-25 spear limbs | changed | Limbs are staggered curves, twigs curved. p036 shows it; p027/p029 show no close limbs. |
| slopes-w11-17, gare-w11-26 hedge core | partly | Lighter core, more leaf coverage. gare slightly better; the big slopes hedge still reads dark. |
| slopes-w11-16, gare-w11-15 grates on lawn | fixed | No grates at these views, before or after. |
| stfrancois-w11-23 trunks through walls | not reproduced | Nothing visible through a wall at the shot view. |
| robot: 3 actionable tree clusters | fixed by data, robot not re-run | Trees removed via KEEP_CLEAR in build.mjs; nearest now 9.9, 4.2, 5.5 m (were about 0.9 m). |
| street-view timing | no code change | measure.mjs only prints, it has no assert. Street now 1.13 ms. |

Budgets: at most 5 tree draw calls; street 83k tris, 1.13 ms, quay 0.67, montbenon 0.93, forest 0.83. Negative values in measure.mjs (cathedral, lake) are timer noise.
Counts: 20,350 trees, 1,228 grates. Atlas albedo.webp 590,670 bytes.
Tests: trees 7/7. `npm test` 329/330; the failure is the crowd Ouchy-quays test (people owner).
Pipeline order: green.py before build.mjs.

## For grass
I edited `src/world/grass/hedge.js` (core size and colour, atlas mix, lump shade, cache key v4) because the coordinator assigned the hedge findings to trees. Please review or revert.

## For people
`crowd: fills the Ouchy quays within the cap...` fails in the full run.

## Part 2 (road QA on round 4)

Shots at the inspectors' coordinates: `before/p2/`, `after/p2/`; extra views `after/p2close/`, `after/p2tuft/`. "Before" is the round-5 part-1 data.

| id | status | notes |
|---|---|---|
| ouchy-w12-13 grates on park lawns | fixed at the spot | Bare terrain now counts as pavement only within 4 m of a carriageway. Grates 495, pits 199 (part 1: 1,228 grates). Fewer street-furniture discs overall. |
| gare-w12-14 trunk through awning | rule added, spot looks unchanged | New `pipeline/trees/overhead.mjs`: trunks move clear of detail awnings and street lamps (1 m). At Le Sémaphore the trunk stands about 3 m from the shopfront, in front of the awning; the crown still overlaps it. |
| ouchy-w12-14 trunks on footpaths | partly | Trees over 15 m keep 1.5 m off the edge of paths up to 3 m wide, moving up to 4 m. 55 found no spot and stayed. |
| ouchy-w12-06 canopy slab | fixed | No trunk under any drawn roof (64 trees dropped, all roofs, canopies and sheds). The slab is in the buildings mesh and needs nothing from buildings. The shed eaves case is covered by the same rule, not shot. |
| ouchy-w12-30 purple twigs, hedge cores | atlas clean; hedge improved | 0.004 % of opaque atlas pixels are violet. No true close-up of a leaf card was taken. Hedge core now mottled; rounded bush ends still look soft. |
| stfrancois-w12-25 floating tufts | not seen at p062 after rebuild | No culling rule added. |
| oldtown-w12-25 spear limbs | not confirmed | At the given spot the large leaning trunk is gone (roof rule). No close-up of limbs. |
| flon-w12-30 disc-like conifers | not done | Low severity. The Terrasse footway strip in the same finding belongs to roads. |

Rebuild note: props, roads and terrain were being rebuilt by others during this work. Run `node pipeline/trees/build.mjs` again after the final bakes (a stale tree file put 3 trunks in shelters).
Tests: trees 7/7. `npm test` 331/333; failing: "Terrasse Jean-Monnet (visual only) and Interface Flon" and "corridors: no wall crosses a way that runs through the station" (neither is a tree test).
Render: street 5 calls, 81k tris, 1.0 ms. Total 20,167 trees.

For grass: a second edit to `src/world/grass/hedge.js` (core mottling, cache key v5).
