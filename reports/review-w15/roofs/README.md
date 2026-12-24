# Roofs (review of wave 15)

`roofs.patch` is a binary git patch against the "Wave 15" commit: `git apply --binary reports/review-w15/roofs/roofs.patch`.
It already contains the only data file (`data-files.txt`), so nothing has to be copied. No other builder has to run:
`buildings.bin.gz`, `details.bin.gz`, footprints, shopfronts and all colliders are unchanged.
Run `pipeline/buildings/roofs.py` (about 25 s) again whenever `pipeline/buildings/build.py` has run.

## What changed

- **Colour per building.** Each roof has one material and colour for all its faces, taken from its sunlit planes in the aerial
  photo: 2,598 tile, 137 slate, 64 metal, 42 green. The photo now only adds its light and dark pattern. Tile rows, slates and
  metal seams are drawn near the camera. Roofs get 2.3 times the ambient light, because they see the whole sky.
- **Real chimneys and dormers** from the 2025 laser survey minus the building model: 8,479 chimneys, 5,728 dormers,
  499 skylights, 874 roof boxes. They use the buildings' own draw calls, shader, shadows and hiding.
- **Edges** within 95 m: gutter and fascia, ridge tiles, chimney caps and pots (4 instanced draw calls).
- **Jagged lines** along cornices: the relief fades out as pixels grow, and the gutter covers the top of the wall.
- **Town hall**: red-brown tile instead of black, on the roof and the turret.

## Colour against the photo (`cathedral-south-3`, median sRGB)

| Roof | Photo | Before | After |
|---|---|---|---|
| Sunlit tile | 187 148 125 | 147 123 110 | 197 144 119 |
| Shaded mansard | 118 93 85 | 61 51 48 | 109 79 65 |
| Far roof in shade | 118 93 85 | 20 13 15 | 72 52 52 |

The photo has one shaded sample, used for both shaded rows. Sunlit tile is within 6 %. The shaded mansard is 8 to 24 % too
dark depending on the channel, and the far roof about 40 %: the 15 % target is not met in the shade.

## Cost (M5 Pro, 1920 x 1080)

| | Before | After | Limit |
|---|---|---|---|
| GPU, flight over the cathedral | 5.81 ms | +0.21 ms | +0.3 |
| GPU, riding on Place de la Palud | 7.12 ms | +0.21 ms | +0.3 |
| GPU, riding at the cathedral | 7.74 ms | +0.16 ms | +0.3 |
| Triangles of the roof parts in view, flight | 0 | at most 94,000 | 200,000 |
| Building triangles, whole city | 580,417 | 715,877 | |
| Draw calls | | +4 to +5 | |
| Download | | +165 KB | +350 KB |
| Building the city's meshes at load | about 315 ms | about 380 ms | |
| Time to ready | about 2.6 s | about 2.5 s (no measurable change) | |
| Shader programs after `ready` | 0 | 0 | 0 |

GPU: median of the differences over 8 browser launches with the page order swapped. Single launches ranged from -0.30 to
+0.55 ms, since other work ran on the computer: read the figures as "about 0.2", not to the hundredth. Two identical builds
in one browser differ by up to 0.5 ms, so one run of an A/B comparison cannot settle 0.3 ms.

## Checks

On a fresh clone of Wave 15 with the patch: 401 of 401 tests (without `data-raw`, as in CI). `tools/robot.mjs --quick`
gives the same result with and without the patch: 515 km, 21 of 21 docks, 48 spots. It ran before the last change (fewer and
simpler edge pieces near the camera), which touches no collider.

## Still open

- Shaded roofs are darker than in the photos, most of all far away.
- Tile is a little too even and salmon in full sun; real roofs mix brown, red and grey tiles (`escaliers-3`).
- Skylights: only clear rectangles are found, many are missing.
- No verge boards on gables; a roof's edge there is still a thin sheet.
- Window surrounds show small steps when seen steeply from below at close range.
- From the lake the difference is small.
- Roofs of the other hand-made landmarks (station, Escaliers du Marché shelter, St-François) are unchanged.
- Dormers and chimneys throw no shadow in the flight's coarse shadow map; they do while riding.

## Pictures (not in git)

`sheet-photo-before-after.jpg` (seven photo views) and `sheet-flight-before-after.jpg` (flight at 4, 12, 20 and 30 s).
