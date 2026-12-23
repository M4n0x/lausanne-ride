# Rider: round 5 (fourth Codex review)

The full report is in [reports/rider-fix/README.md](../../rider-fix/README.md), under "Round 5". Shots are in `reports/rider-fix/r5/`, and the before | after sheet is `reports/rider-fix/r5/before-after.png`.

| Codex finding | status | note |
|---|---|---|
| 1. Fused lever fingers and palm shelf | improved | The patch's open palm stitched to finger loops; no digit-pair crossings at rest, pull or saddle. |
| 2. Unloaded thumb and forearm | improved | The thumb is now 1.01 mm from the grip. Contact shading and tendons are still open. |
| 3. Shoulders and backpack in chase | improved | The sleeve crown is flattened toward the torso's up axis. The pack sags, slumps and pinches at the strap anchors. |
| 4. Right arm through the shirt on dismount | fixed | The new rib-cage exclusion turns the elbow on the IK circle. The 8.02° per-frame transfer cap holds. |
| 5. Walking and lock wrists | not improved | 32/36° walking, 28.4/33° at lock; the arm clearance costs 2° on the right. |
| 6. Daylight through the nose | fixed | Fixed by the patch's face sculpt. |

**Tests:** the bike model and camera rig tests pass 9/9. `npm test` passes 328/330; the failures are in roads (render budget) and walls. The blade sweep finds 0 crossings in 451 frames, and contact finds 0 in all 12 states.

**Budget:** 53,768 triangles (round 4: 52,700; the patch alone: 56,920), 6 draw calls, 24 bones. No per-frame allocations.
