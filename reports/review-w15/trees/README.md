# Wave 15: trees, hedges, bushes

Sheets, same cameras, before | after: `trunks.png` (2.6 m), `crowns.png` (15 m), `hedges.png`, `distance.png` (60 m and
beyond), `faults.png` (Montbenon basin, Montriond pits). `ref/` holds comparison photos only: never commit it.

## What changed

- **Bark.** Six CC0 barks (plane camouflage, furrowed, flaky, birch, pine, cedar) with relief from the same texture fetch, in
  metres, without mirroring or a seam. Dark, damp, mossy foot. Trunks took the crown's aerial-photo tint (hence pink and
  violet ones): they no longer do.
- **Trunks.** 20 sides, root flare with 4-5 buttresses, slight flutes, lean and bend; thicker, closest to real girths for planes.
  Limbs start on the stem's real axis; cedars and spruces have boughs.
- **Crowns.** More and smaller leaf cards (poplar leaves were about 27 cm), not stretched, more light passes through.
- **Distance.** Far pictures ignored raised crowns, so street trees grew leaves to the ground beyond 220 m; fixed. They were
  also about twice as bright (sRGB) as the mid models in dense stands; now matched by eye.
- **Hedges.** The core shows leaves in two depths and breaks up at its outline.
- **Pits and grates.** They floated 9.5 cm: a lift from when paving was drawn above the terrain. Now 4.5 / 2.5 cm, with a rim
  that goes into the ground.
- **Placement** (`pipeline/trees/build.mjs`, 20,411 -> 20,314 trees). 0.6 m of air to roof edges, awnings and lamps; out of
  fountain basins; belfry forecourt kept open; low trees at the very edge of a way dropped (the Epinettes bush).

## Cost

| | before | after |
|---|---|---|
| near model, triangles (mean over the city) | 2327 | 2079 |
| mid model | 189 | 187 |
| GPU ms: lake / cathedral / ouchy | 6.03 / 4.64 / 3.54 | 6.09 / 4.37 / 3.51 |
| GPU ms: flon / gare / montbenon / monrepos | 5.50 / 4.86 / 4.91 / 4.91 | 5.08 / 4.61 / 4.73 / 4.88 |
| shader programs at `ready` / after the tour | 79 / 134 | 79 / 133 |

GPU: 1920x1080, best of two interleaved rounds of each round's 20th percentile, because other work shared the GPU: rounds
differ by up to 3 ms, so 0.1 ms is below what this could resolve. `tools/bench-render.mjs` ran twice per build and was too
disturbed to use alone. The tree layer adds no draw calls; totals differ by 0-3 with traffic. GPU memory about +6 MB
(calculated). Download +631 KB (barks 795 KB, leaf atlas 164 KB smaller).

Tests: 382 pass (whole suite, before the last brightness constant; tree and grass tests again after it). Robot, old against
new trees: the same 8 spots near trees, none new.

## Run again after the ground changes

    .venv/bin/python pipeline/trees/green.py
    node pipeline/trees/build.mjs        # about 8 s
    node --test test/trees.test.js

Textures only if their scripts change: `sh pipeline/trees/fetch_cc0.sh`, then `textures.py` and `barks.py` in the same folder.

## Left

- The shed on Chemin de Roseneck: the nearest trunk is 3.5 m from the roof; it only lines up with it from the road.
- Two hedge segments remain beside the Epinettes steps, (-835.9, -359.6) and (-842.8, -359.9): data of `pipeline/grass`.
- Hedges in front of house doors (slopes-w13-23): same data, not touched.
- Conifers still show whorls from afar. Leaf edges are still cut-outs up close (oldtown-w13-24). No cross-fade between levels.
- 42 big park trees stay within 1.5 m of a path edge: no free spot within 4 m.
