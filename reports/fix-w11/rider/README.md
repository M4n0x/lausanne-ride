# Rider: w11 fixes (round 4)

Full details are in [reports/rider-fix/README.md](../../rider-fix/README.md#round-4-third-codex-review-reportsrider-review-3-and-gemini-w11).

| id | status | before | after | note |
|---|---|---|---|---|
| gare-w11-19 | not reproduced | [before](../../rider-fix/r4/w11-before/gare-w11-19.png) | [after](../../rider-fix/r4/w11-after/gare-w11-19.png) | The tyres are within 3 mm of the drawn road. The per-wheel lift now also fixes a 3.9 cm rear float on coarse road ramps (Palud). |
| oldtown-w11-28 | not changed | [before](../../rider-fix/r4/w11-before/oldtown-w11-28.png) | [after](../../rider-fix/r4/w11-after/oldtown-w11-28.png) | The left hand is on the grip while pushing, and the right hand on the saddle is intended. |
| flon-w11-30 | improved | [before](../../rider-fix/r4/w11-before/flon-w11-30.png) | [after](../../rider-fix/r4/w11-after/flon-w11-30.png) | The elbow is smoother and the sleeve crowns are closed. The stem join is unchanged. |

**Tests:** the bike model and camera rig tests pass 9/9. `npm test` passes 320/325; the 5 failures are in the buildings, trees and traffic layers.

**Budget:** 52,700 triangles (+648), 6 draw calls, 24 bones. Nothing is allocated per frame.

**For roads:** road ribbons and areas still bridge concave or ramped ground with large triangles, up to 4 cm off the heightfield. The rider now follows the drawn surface, but traffic and pedestrians use `hf`.
