# Performance review, wave 15

Base: commit 951d7f3. Machine: M5 Pro, Chrome (ANGLE Metal), headless. No integrated GPU was available; "8x slower" below means every frame was rendered 8 times.
Unless noted, savings are wall time per frame at pixel ratio 2 (1728x1117 window, 7.7 Mpx), builds interleaved. Repeats differ by about 1 ms, so smaller savings are not proven.

## What we found

- **The light preset is broken.** With `?q=low`, which the menu recommends for laptops, the ground shader does not compile and no ground is drawn.
- **Pixels are the main cost.** About three quarters of a Retina frame scales with pixels. A floor of 5-6 ms (triangles and CPU) remains at any size.
- **This Mac already holds 60 fps**, apart from hitches around the Gare and in the first seconds. The gains here are headroom, battery and heat. The gains in frame rate are for weaker GPUs.
- **The existing dynamic resolution works, but late and not far enough.** On Retina it starts at 2x, takes 4-5 s to sink to 1.5x and stays there. Its floor is too high for a weak GPU, and it never touches the effects.

## All patches together

| | now | with `all.patch` |
|---|---|---|
| Frame at ratio 2: Gare / Flon / old town / Ouchy | 15.2 / 20.2 / 19.5 / 17.1 ms | 13.3 / 12.6 / 15.3 / 12.3 ms |
| 8x slower stand-in, Flon, 1080p window | 19 fps | 33 fps (lower resolution and effects) |
| 4x slower stand-in, Flon, 1080p window | 38-47 fps | 51 fps |
| Ready at 25 Mbit/s | 5.0 s, 14.1 MB | 4.3 s, 10.7 MB |
| JS memory after a ride | 851 MB | 607 MB |

After the first 5 seconds a Retina player is at 1.5x, so the saving in milliseconds is smaller there than in this table.
Pictures: [before and after](shots/sheet-before-after.webp), [crops at full size](shots/sheet-crops.webp) (now, p3, all).

## Ranked fixes

Effort is for an agent applying the finished patch and re-running tests and screenshots, not for writing it again.

| # | Fix | Measured gain | Effort | Risk |
|---|---|---|---|---|
| 1 | **Ground back in the light preset** ([p0](p0-low-ground.patch), [pair](shots/p0-low-ground-gare.webp)) | Ground is drawn again; the preset takes 3.5-5.5 ms at 1080p | 0.1 h | very low |
| 2 | **Lighter for weak GPUs, right size from the start** ([p4](p4-governor.patch), [steps](shots/p4-governor-flon.webp)) | 8x slower: 19 to 24 fps alone, 33 with the rest. 4x slower: no clear gain alone | 0.5 h | medium |
| 3 | **Tunnel-hole test only where there are holes** ([p8](p8-holes.patch), needs p0, [pair](shots/p8-holes-flon.webp)) | Flon 3.8, Ouchy 3.9, old town 1.5, Gare 0.2 ms | 0.2 h | low |
| 4 | **No lake mirror when no water is visible** ([p2](p2-reflection.patch), [city](shots/p2-reflection-flon.webp), [lake](shots/p2-reflection-lake.webp)) | Flon 4.0, old town 3.5, Gare 0.7, Ouchy 0.2 ms | 0.2 h | low |
| 5 | **Stop re-uploading walls, fences and far trees** ([p1](p1-uploads.patch), [pair](shots/p1-uploads-flon.webp)) | About 8.6 MB per riding frame gone; JS per frame 4.7 to 3.6 ms, p99 about halved | 0.1 h | low |
| 6 | **Landmark materials after the start** ([p7](p7-late-materials.patch), [pair](shots/p7-late-materials-flon.webp)) | Ready 5.0 to 4.2 s at 25 Mbit/s, 11.5 to 8.6 s at 10 Mbit/s | 0.2 h | low |
| 7 | **Lighter effects on dense screens** ([p3](p3-post.patch), [pair](shots/p3-post-oldtown.webp)) | Old town 2.4, Gare 1.7, Ouchy 1.2, Flon 0.5 ms; noisy | 0.1 h | low |
| 8 | **Free geometry and texture copies after upload** ([p5](p5-memory.patch), [pair](shots/p5-memory-flon.webp)) | JS memory 851 to 575 MB | 0.5 h | medium |
| 9 | **Rail and metro in 250 m tiles** ([p6](p6-tiles.patch), [pair](shots/p6-tiles-flon.webp)) | 1.1-1.8 M fewer triangles per frame; 0.6-0.8 ms at 1080p | 0.2 h | low |

Causes and details:

1. `terrain/ground-shader.js` declares `HOLE_MAX` and the hole uniforms inside `#ifdef TERR_NEAR`, but the variant without near detail uses them too. Add a test for that variant.
2. `main.js` judges the load by the GPU timer, which reads 1.6-1.8x too high on Apple GPUs. The patch uses the frame interval, starts at 4.4 Mpx, then reduces post effects, mirror and shadow maps, and goes down to about 0.55 Mpx. It climbs back when there is room. The lowest step is visibly softer.
3. Every ground pixel loops over all holes, and `discard` disables early depth rejection. The patch compiles this only into chunks that touch a hole.
4. The mirror pass runs in every view. The patch asks the GPU whether any water pixel was drawn. When water comes back, the mirror can lag by a frame or two.
5. The chase camera changes its field of view with speed, and every change re-uploads whole instance buffers. The patch waits for a 1.5 degree change and uploads only the used part.
6. About 3.4 MB of landmark materials load before `ready`. The patch starts them at `ready` and hands out one set every two frames. Landmarks show flat colours a moment longer.
7. From 1.4 device pixels per CSS pixel: MSAA 4 to 2, ambient occlusion 3x6 to 2x4 samples.
8. The browser keeps a second copy of everything already on the GPU. After a lost WebGL context the patch reloads the page, because the copies are gone. **That path is untested.**
9. Rail alone draws 0.74-0.87 M triangles in every view, plus about 0.6 M in the shadows. Adds 40-65 draw calls at the Gare and Flon.

## How to apply

`git apply --3way` in this order: p0, p8, p1, p2, p3, p4, p5, p6, p7. `all.patch` is the same result in one file. Each patch also applies alone, except p8, which needs p0. Last checked against the working tree with the other agents' edits.

## Where the frame goes (ratio 2, ms saved when switched off)

| Pass | Gare | Flon | Ouchy | | Layer | Gare | Flon |
|---|---|---|---|---|---|---|---|
| MSAA 4x | 3.7 | 4.1 | 4.5 | | Terrain | 5.2 | 9.8 |
| Ambient occlusion | 3.4 | 3.8 | 3.3 | | Clouds | 1.9 | 2.8 |
| Lake mirror | 2.3 | 2.3 | 2.4 | | Roads | 0.9 | 2.1 |
| Shadows | 1.5 | 0.9 | 3.8 | | Metro | 0.2 | 1.9 |
| Bloom and glare | 1.7 | 0 | 1.3 | | Shopfronts | 0.2 | 1.7 |
| | | | | | People | 0.8 | 1.4 |

All layers and passes are in `data/`.

## Stutter

- **Riding:** median 16.7 ms. At the Gare the current build had a p99 of 33 ms and a worst frame of 67 ms in one run, 150 ms in another. The other places stayed at 16.8 ms in the clean run. The first run, on a busy machine, was worse everywhere (worst 200 ms).
- **Still open:** the first 7 s after the start keep single hitches of 60-100 ms, with and without the patches. Causes seen: texture-array uploads, resolution steps, mipmaps and shader links.
- The game makes 50-110 MB of garbage per second. No long pause could be pinned on it.

## Stutter, second pass: the first seconds

Done in the project, not as a patch. Same machine, pixel ratio 2, ride = first 10 s, flight = 44 s including the landing.
"All lines" adds [stutter-other-files.patch](stutter-other-files.patch), for files that belong to other agents.

| | before | now | now + all lines |
|---|---|---|---|
| Programs created after `ready` (ride / flight) | 83 / 86, while drawing | 44 / 46, all linked ahead in parallel | 41 / 43, same |
| Programs linked while drawing after `ready` | not separated | 0 | 0 |
| Ride: frames over 50 ms, longest (2 runs each) | 9 and 10, 259 ms | 2 and 2, 67 ms | 0 and 0, 50 ms |
| Flight: frames over 50 ms, longest (1 run each) | 14, 250 ms | 2, 100 ms | 1, 67 ms |
| `ready` (3 runs each) | 2.2-2.5 s | 2.2-2.8 s | 2.2-2.4 s |
| First visit, ride (1 run each): `ready` | 3.1 s | 3.8 s | 4.0 s |
| First visit, ride: longest freeze | 4.5 s | 2.2 s | 2.7 s |

The goal of no frame over 50 ms is met for the ride with all lines, not yet for the flight. "Before" was disturbed by another job in one ride and in the flight.

**First visit.** macOS keeps compiled shaders between runs, so normal runs flatter us. `COLD=1` in `trace.mjs` makes every shader new. Then the driver is still busy when `ready` comes, and the picture freezes once right after it. `ready` itself is 0.7-0.9 s later than before, but `ready` plus the freeze is 6.0-6.7 s instead of 7.6 s. Keeping the loading screen until the driver is done would hide the freeze and move `ready` back by its length. Not done: it is a product decision.

What changed:

- `src/core/warm.js` finds new objects before their first frame, links their programs in parallel (scene, shadow and mirror variants) and shows them when ready, 4 s later at most. It also reports shaders that do not link, because `checkShaderErrors` is now off.
- `src/core/upload.js` gives all late textures one budget of 8.5 MB per frame. Big images go up in strips straight from the image. An `<img>` is decoded off the main thread first.
- `src/core/pbr.js`: `pbrMaps()` gives a material neutral 1x1 maps from the start.
- `src/core/slice.js` queues the building work of late layers (rail, metro, traffic, signs, Gare), so that two layers no longer build in the same frame.
- The sky-visibility bake and the tree impostors are spread over frames.

**Same picture.** Fixed camera, crowd and traffic hidden: [before left, now right](shots/stutter-before-after.webp). Mean difference 1.0-1.1 of 255, the same as between two runs of the old build. 0.11-0.17 % of pixels differ by more than 24 (old against old: 0.03-0.06 %); where we looked, they were leaves in the wind. The pictures were taken before the last merge of the other agents' work.

**Checks.** `test/warm.test.js` fails when a material gains its first map after start-up. `tools/console-check.mjs` lists programs linked while drawing and shaders that do not link; it was clean over eight places. The full suite passes in the project (396 of 396).

**Not checked:** Safari, Firefox, Windows, a slow network, and switching quality in the menu, which still relinks materials while drawing.

To repeat, serve the builds as `/<name>/` on port 4314 (or set `PORT`), then:

```
QUIET=60 bench/runs.sh ride 10 warm:before warm:now cold:before cold:now
QUIET=60 bench/runs.sh flight 44 warm:before warm:now
node bench/count.mjs now ride 10      # counts only, works on a busy computer
node bench/prof.mjs now ride 5        # which module makes a frame long
```

`QUIET` waits for film renders and other browsers to finish; a disturbed run is marked.

## Memory

- **JS after a ride:** 851 MB, of which 431 MB geometry and about 110 MB texture pixels. Largest geometry: roads 56, Ouchy 53, rail 47, Flon 35, terrain 34 MB.
- **GPU, estimated:** textures about 690 MB (terrain 160, horizon 69, heroes 44), geometry about 430 MB, shadow maps about 50 MB. The MSAA scene target takes about 460 MB at 2x and 260 MB at 1.5x.

## Not prototyped, worth a look

- `buildings.bin.gz` is 4.4 MB, the largest file before `ready`. Coarser positions or loading distant buildings later would help most on slow lines.
- Clouds at 0.35 instead of 0.5 resolution save 0.5-1.3 ms. The look was not judged.

## Tried and dropped

- Smaller HDR format (R11G11B10F) and drawing the terrain last: no reliable gain.
- Shorter range for near ground detail: 0.1-0.4 ms.
- Grass mask downloaded twice: only happens with caching switched off, as in the benchmark.

## Not checked

- A real integrated GPU, Windows, Safari, Firefox, and 120 Hz screens. Repeating frames also repeats CPU work, so the stand-in is only a rough guide.
- The intro flyover with any patch. p2 and p7 affect it most.
- The full test suite, the riding robot, and rides longer than 60 s. The 85 tests of the touched areas pass with all patches.
- Changing quality in the menu while p4 is active.
- Pairs for p1 and p5-p8 were compared at the Gare and Flon only. The Flon differences for p5, p6 and p8 were mapped and lie almost entirely in moving leaves.

## Files

`bench/` has the measuring scripts. They need Playwright and builds served on port 4311, one folder per build. `data/` has the raw numbers behind the tables; ride, memory and loading runs were only logged and are quoted above.
