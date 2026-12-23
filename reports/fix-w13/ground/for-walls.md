# Ground → walls (round 6)

1. **Through-portal `y0` drifts with each bake.**
   - **Loop:**
     - the terrain at a mouth sets the walls portal `y0`;
     - the roads tunnel `ys` are set from that `y0`;
     - the corridor pins come from `ys`, and splat runs on those pins.
   - **Effect:** the Fraisse east mouth (24976122) lost about 0.02 m per round: 442.49 → 442.43. That fails `roads.test.js` "through-tunnels run on the grade", which allows ±0.05.
   - **Fix:** freeze `y0` for `thru` portals, either through `SPOT_PORTALS`-style constants or by rounding to the surveyed road level (24976122: 436.20 / 442.49). Then the loop has a fixed point.
2. **Stage 12 no longer trenches ways beside retaining walls.**
   - **Old behaviour:** riding cells on a wall's low side were dropped to the wall foot.
   - **New behaviour:** only a riding cell that stands more than 0.5 m above its riding neighbours' median drops, and only to that median.
   - **Effect:** where a wall's `y0` was taken from the old trenched ground, its foot may now sit up to about 1 m under the way surface on the low side. That is harmless visually: the foot is buried and the face still shows.
   - Where a wall was placed **on** a way and the trench used to hide it, it can now show as wall-on-way. In robot-5, wall-on-way dropped from 25 to 18 overall. The new ones are at the Bessières ends (walls 916821925, 1086374543), probably from the bridge axis extension (README, test 1), not from stage 12.
3. **Re-bake order.** After any `walls.json.gz` change, run corridors → `build_quays.py` → `landmarks/build.py`. If deck ends changed, also run `build_roads.py --bridges-only`. My final bake used `walls.json.gz` with 1326 walls.
