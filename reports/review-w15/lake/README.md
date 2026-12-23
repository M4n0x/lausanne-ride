# Lake, quays and clouds

![Before and after, same light](before-after.jpg)

## What changed
- **Clouds** (`src/world/clouds/`): cut from a sky photo instead of computed. The picture holds cloud cover and brightness only; colour, glow around the sun and haze come from our own sky. It is turned so that its sun meets ours, drifts 0.012° per second, wraps without a seam and also shows in the lake. The cloud-shadow texture (`ctx.cloudShadow`) is gone: nothing used it.
- **Water** (`src/world/water/shader.js`, `ripples.js`): one tileable ripple texture at five sizes replaces twelve noise evaluations per pixel. The GPU averages it along the line of sight, so crests stay visible sideways as short dashes; what is averaged away becomes roughness.
- **Mirror image** (`reflection.js`): the pale columns were plain blocks standing in for the château. The real landmarks of Ouchy are now drawn there (within 700 m, near the water), and the clouds always.
- **Quays** (`quays.js`): the existing `road-dressed` stone, a row of coping stones, damp runs, a wet band and algae at the water.
- **Foam**: a thin lace on beaches, a trace along walls.

## Colour against the photos (median sRGB, final light)
| | Photo | After |
|---|---|---|
| Open lake, near (`from-lake-3`) | 71/106/147 | 64/92/130 |
| Open lake, far (`from-lake-3`) | 93/127/167 | 116/133/156 |
| Ouchy, near (`ouchy-1`) | 38/70/109 | 55/88/123 |

The far lake is greyer than the photo partly because it mirrors clouds; the photo's sky is clear.

## Cost
GPU ms at 1920 × 1080, old and new files alternating, two runs each, lower median shown. Other work was running (load 12 to 45), so read this as "not dearer", not as an exact gain. Measured before the last sky change.

| | Lake main | Lake mirror | Ouchy main | Ouchy mirror |
|---|---|---|---|---|
| Before | 8.45 | 5.10 | 5.32 | 3.78 |
| After | 6.23 | 2.65 | 4.57 | 2.21 |
| Before, `?q=low` | 7.63 | 3.51 | 4.35 | 3.40 |
| After, `?q=low` | 4.11 | 2.30 | 2.83 | 3.28 |

Single runs overlap for the mirror pass (Ouchy 3.78 and 5.69 before, 4.74 and 2.21 after).

- Download: +161 KB, never awaited. Upload to the GPU: 7 ms, once.
- Texture units: water 13, quays 8, clouds 1. No new shader variants of these three after `ready`.
- The mirror pass still pauses in the city, and `setScale` works.
- Shimmer, mean change of the far lake in grey levels: 1.4 after one frame (1.1 with the water stopped), 4.7 after 100 ms. The old water: 1.3 and 3.5. It grows with time, so it is waves moving, not twinkling.

## Asset
`public/data/clouds/fair.webp`: "Kloofendal 48d Partly Cloudy (Pure Sky)", Greg Zaal and Jarod Guest, Poly Haven, CC0-1.0, https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky. Made by `pipeline/clouds/build_sky.py`. One cloud with a retouching hole was left out.

## For others
- `src/world/water/quays.js` meets the ground with a step near x −335, z 832: the terrain dips below the slab's inner edge (terrain or roads).
- Row 11 (x −885.6, z 725.3): what still looks bare there is the ground on top of the quay, not the wall.
- `ARCHITECTURE.md` may still describe the computed clouds.

## Not checked
Windows, phones, Retina resolution, a long session (the drift was not watched over minutes), and shimmer while riding: it was measured with a still camera.
