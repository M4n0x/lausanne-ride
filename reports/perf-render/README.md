# Render cost (perf member 3)

Bench: `node tools/bench-render.mjs --base <url> --out <dir>` (1920×1080, GPU, dynres off, max over 90 frames incl.
shadow-pass frames; flyover sweep = every 2 s of the path). A/B on the same base: HEAD snapshot (`before/`) vs
HEAD + my render files (`after/`); `live/` = whole working tree at the end. Pixel diffs in `diff/`.

| view | calls before → after (shadow) | tris M before → after (shadow) |
|---|---|---|
| flyover sweep worst | 302 → 175 | 2.31 → 1.82 |
| flyover t=0 / 10 / 20 / 30 | 288 / 210 / 252 / 116 → 156 / 144 / 171 / 102 | 1.79 / 1.83 / 2.13 / 0.98 → 1.52 / 1.71 / 1.85 / 0.84 |
| lake | 379 (103) → 163 (30) | 2.16 (0.56) → 1.52 (0.15) |
| cathedral | 144 (29) → 116 (27) | 1.70 → 1.38 |
| Ouchy / Flon / Gare | 72 / 220 / 133 → 71 / 138 / 105 | 0.78 / 1.92 / 1.34 → 0.79 / 1.96 / 1.32 |
| robot ride (worst) | 256 → 147 | 2.00 → 2.06 |

Shadow-map refreshes with the aerial box: 3–4 of 90 frames while the camera holds (every 3rd frame when moving).
Pixel diff vs before: ≤ 0.8 % of pixels differ by > 24/255 (shadow-edge texels, AA), street views ≈ 0 %.

What uses the remaining triangles in the worst aerial frames: roads ≈ 470 k (42 draws, no LOD — roads agent),
horizon 299 k (ring 94 k + blocks 101 k + far 104 k, always drawn whole), buildings near/full ≈ 360 k + shadow
casters ≈ 280 k (low flyover, box < 700 m), terrain ≈ 330 k.
