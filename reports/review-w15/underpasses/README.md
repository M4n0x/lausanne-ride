# Open stairs to the pedestrian underpasses

The flat stone slabs are replaced by real pits: opening, walls, parapet or railing, steps, and a dark passage at the foot.
They use the same system as the M2 stairs (cut in the ground, collision walls, rideable floor) without metro sign, lit band or logo.
All dimensions are in `pipeline/metro/wells.py`. Pictures: `before-after.png` (same cameras, Wave 15 | now).

## How to apply

1. `git apply reports/review-w15/underpasses/underpasses.patch` on the Wave 15 commit.
2. Copy the files in `data-files.txt` from the working copy and delete the one listed there.

If other work has changed the metro or the terrain since Wave 15, apply the patch but rebuild those files instead of copying them:
`condition_corridors.py` (or only `level_wells.py`), `walls/build.py --wells`, roads, metro, `well_posts.mjs`, props, trees, grass,
people. In `metro.json` this work changes only `stairwells` and `entrances` (one sign 0.16 m higher at Vigie).

Checked in a fresh clone without `data-raw`: the patch applies, 401 of 401 tests pass.

## The stairs

| Stair | OSM way | Length x width, drop | Built as |
|---|---|---|---|
| Saint-François ouest | 8020205 | 10.4 x 6.2 m, 3.2 m | solid parapet, one escalator on the north side, hedge over the mouth |
| ... its end on the Petit-Chêne | 5118828 | 14 x 4.4 m, 0.5 m | nearly level ramp along the façade, railing, planting on top |
| Saint-François est, nord | 24607569 | 9.7 x 3.75 m, 4.0 m | 24 steps, balustrade in the middle |
| Saint-François est, sud | 44176030 | 9.7 x 4.0 m, 4.3 m | two escalators |
| Saint-François est, Kiosque | 338140490, 338140489 | 11.2 x 2.4 m, 2.75 m | two flights of 16 steps facing each other, passage between them |
| Chauderon | 25507656 | 14.5 x 4.6 m, 4.95 m | 10 + 20 steps with a landing, railing |
| Passage des Jumelles | 23413104 | U of 3 pieces, 4.6 m | 6 + 8 + 14 steps round a glass pyramid |
| Riponne nord | 61456949 | 6.9 x 2.15 m, 2.9 m | 17 steps, solid parapet |
| Vigie ouest | 1088119043 | 7.4 x 2.4 m, 3.6 m | railing (depth is a guess) |
| Vigie est | 1119973983 | 11.4 x 2.9 m, 4.3 m | two flights, vaulted roof on posts |

Riponne 61189065 was only checked: it already looked right and is unchanged.

**Sources:** position, width and slope from SWISSIMAGE 10 cm (2023) and swissALTI3D 0.5 m (2021); parapets and roof from
swissSURFACE3D (2025); step counts, escalators and handrails from OpenStreetMap; photos for comparison only.

**Guesses:**
- Vigie ouest: no survey shows its pit, so the depth (3.6 m) and the short opening (4.6 m) are assumed.
- Saint-François est, sud: open in the 2021 and 2023 data, flat in the 2025 surface model, still mapped in OSM. Built as open.
- Parapet heights (0.8 to 1 m), and the side on which the passage leaves at the Kiosque.

## What stays closed

The passages themselves are not built. A rider can go down to the foot of each stair and back up; a wall stands in the dark
behind it. So the lower ends of four ways (5118828, 25507656, 61456949, 1088119043) lead nowhere for the robot. They are on its
exclude list, like the stubs behind the metro station doors, and are ridden by `test/metro.test.js` instead.

## What else had to change

- **Ground:** the 2 m survey showed each pit as a hollow. 370 cells near the stairs are raised to the level around them,
  at most 4.54 m (Jumelles); all are listed in `changed-cells.txt`.
- **Two mapped centre lines** ran through a pit and now go round it: Rue du Petit-Chêne and Placette Nora-Gross.
- **Chauderon:** three posts of the bus stop canopy stood in or in front of the stair; they moved about 1 m sideways.
- **Walls:** two generated walls round old hollows (Jumelles, Vigie) are gone. A wall's stone and ivy depend on its number in
  the list, so the file now keeps the numbers of missing walls; all other walls look exactly as before.
- **Near the stairs only:** paving, 6 tree records, 4 hedge pieces, props and the pedestrian network. One bench (Riponne) and one bus
  shelter (Chauderon) are new: they were left out before because the ground was too steep. The fountain at the Kiosque
  moved to beside the parapet.

A full rebuild of trees, grass and walls also changes places far from the stairs, even without any change in the code.
Those differences are not in the delivered files.

## Checks

- **Tests:** new ones cover every stair: ground cut open, nothing drawn over it, no street through a wall, ride down and back up,
  and rides at it from every closed side (stays out, gets away again). They fail when the old paving, the old ground or no walls are put in.
- **Robot, both directions:** 0 stuck, ways 100 %, 95 actionable spots before and after, docks 62/63 before and after.
- **Robot, `--quick`:** 0 stuck, ways 100 %, docks 21/21, 47 or 48 actionable spots before, 48 or 49 after. The extra spot that stays is at
  (-627, -1000), where way 1492555154 meets building 679. It is not at a stair and not new: the run in both directions
  finds it in Wave 15 too, and a bike stops there in both versions. The quick run rides one direction only, and that changed.
- **Shader programs:** 143 before and after.
- **Speed:** each piece of ground now loops only over its own holes (at most 10) instead of all of them. Compared frame by
  frame in one page with a loop over 17 holes, as in Wave 15 (GPU, 1920 x 1080):

| View | Difference |
|---|---|
| Saint-François, west / east | -0.32 / -0.06 ms (noisy, other work on the GPU) |
| Flon | -0.20 ms |
| Riponne | -0.41 ms |
| Chauderon, Jumelles, Vigie | -0.31, -0.31, -0.40 ms |
| Ouchy, no stairs | -0.02 ms |

This measures the hole loop only. Whole-frame times of the two versions differed by 1 to 2 ms from run to run, even where
nothing changed, so they cannot show a 0.1 ms difference. Draw calls: up to 11 more per view.
