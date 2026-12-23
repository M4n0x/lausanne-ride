| Round 3 finding | Verdict | Round 4 evidence |
|---|---|---|
| 1. Dotted grid on shaded hands | **Fixed** | [Braking in tree shade](shots/36-brake-first.png) and [turning](shots/14-turn-first.png) keep soft shade across the wrists without the screen-aligned dots. [Native crops](cockpit.png) show shade, sun and turn. The [fixed PCF rotation](../../src/player/bike-model.js#L1425) is confined to skin. |
| 2. Mitts on tapered forearms | **Improved** | [Road](shots/08-road-first.png) has a better wrist taper. [Top](shots/15-turn-top.png) and [front](shots/09-road-front.png) still show a ledge, triangular tabs between fingers and an abrupt change of surface at the knuckles. |
| 3. Hollow shoulders and blurred waist | **Fixed** | No holes in [rear view](shots/51-back.png) or [on the stairs](shots/24-push-shoulders.png). The [shirt hem](shots/12-road-back.png) breaks cleanly above the belt. The raised sleeve silhouette remains visible. |
| 4. Wrist kink at lock and while walking | **Improved** | [Right lock](shots/40-lock-right.png) falls from 46.2° to 30.9°, left rises from 24° to 28.4°. [Turn](shots/14-turn-first.png) is 9°/6.4°. [Bar](shots/49-push-bar.png) and [saddle](shots/21-push-saddle-top.png) still reach 32°/34.1° when pushing. [Axis measurements](angles.txt) |
| 5. Blade crosses fingers | **Fixed** | [Frame 2](shots/43-reach.png), [pull](shots/44-pull.png), [full brake](shots/45-braked.png), [release](shots/56-release.png) and [lock](shots/41-lock-blade.png). Zero crossings in the [451-frame right-hand sweep](sweep.txt) and [six poses on both hands](contact.txt). The fingers now cover the blade even at rest. |
| 6. Floating bell and display | **Fixed** | Both stems meet the bar in [front](shots/57-bell.png) and [side view](shots/58-elbows.png). [From the saddle](shots/33-spawn-first.png) the screen still looks like a flat coloured tile. |
| 7. Gaps around face and glasses | **Improved** | The temples reach the frames in [profile](shots/50-profile.png). A blue opening remains under the nose bridge and the lips still project as separate strips [from below](shots/38-brake-below.png). |

**4 fixed · 3 improved · 0 not fixed.** [Unapplied patch](proposed.patch) · [Production shots](shots/) · [Candidate replay](study/)

## Photo test

- **Chase** — [Moving at the lake](shots/34-lake-chase.png) could pass at a glance. In a still at [default 4.4 m, 60°](shots/32-spawn-chase.png), the shoulders, uniformly rounded backpack and smooth trousers give the rider away. Individual fingers are too small to judge here.
- **First person** — [At speed](shots/35-lake-first.png) the rider looks in control. Both hands make the same straight two-finger gesture, with little shadow or skin variation to explain the grip. I would recognize a render at normal size.
- **Close-up** — [Side](shots/09-road-side.png), [knuckles](shots/22-push-bar-top.png) and [face](shots/06-stop-face.png) clearly show separate modeled pieces. This would not pass as a photograph.

## Remaining findings by impact during play

### 1. Lever fingers look fused and grow out of a shelf

[Sunlit cockpit](shots/08-road-first.png) · [Left hand](shots/04-stop-left.png) · [Right hand](shots/03-stop-top.png) · [Saddle](shots/21-push-saddle-side.png)

The raised knuckles help, but the index and middle fingers still form one long, parallel shape. The [palm closes across all four roots](../../src/player/bike-model.js#L1085), the [starter rings are buried](../../src/player/bike-model.js#L1247) and [three separate webs](../../src/player/bike-model.js#L1332) poke out between them. The [5% inward drift per joint](../../src/player/bike-model.js#L1319) also crowds adjacent pads. The [right-hand triangle check](digits.txt) finds 94 intersecting index–middle triangle pairs at rest and 62 at full pull. These counts measure intersections, not penetration depth. They are separate from blade clearance.

**Patch.** Leave the palm open, stitch its perimeter to four finger loops, share the web vertices and recalculate the join normals for rest, braking and the saddle. Reduce convergence and compress the facing sides of adjacent pads. Compare [candidate top](study/03-stop-top.png), [front](study/09-road-front.png) and [saddle](study/53-saddle.png). The [same check](study-digits.txt) finds no right-hand digit-pair crossings at those three morph endpoints. The two fingers still point forward together in [first person](study/08-road-first.png). Next vary their resting flexion around the blade and test intermediate poses.

### 2. The thumb and forearm look unloaded

[Boost](shots/35-lake-first.png) · [Brake](shots/36-brake-first.png) · [Under the grip](shots/42-grip.png) · [End view](shots/46-braked-end.png)

The thumb hangs below the leather and the back of each hand blends into a uniformly coloured arm. The [fixed thumb path](../../src/player/bike-model.js#L1369) leaves distal thumb vertices at least [4.38 mm](grip.txt) from the nominal 16.5 mm grip cylinder. [Forearm colours](../../src/player/bike-model.js#L1146) vary in broad sectors and the [skin normal map](../../src/player/bike-model.js#L1437) adds fine pores, leaving little structure at cockpit scale.

**Patch.** Bring the distal thumb around the grip, deepen the tendon valleys and shade the finger creases. [Candidate grip](study/42-grip.png) brings the nearest distal vertex to [1.01 mm](study-grip.txt). That is still a clearance. Flatten the loaded thumb and curled finger pads against the actual sleeve, add a narrow contact shadow and carry two faint tendon ridges back through the wrist. Preserve the current shadow filter.

### 3. The shoulders and backpack look rigid in chase

[Spawn](shots/32-spawn-chase.png) · [Rear](shots/51-back.png) · [Walking](shots/24-push-shoulders.png)

The sleeves rise like shoulder pads on either side of a regular, pill-shaped bag. [Sleeve crowns](../../src/player/bike-model.js#L1162) close on the upper-arm axis. [The pack and pocket](../../src/player/bike-model.js#L900) are two rounded solids with almost identical symmetry.

**Fix.** Shape the upper seam from the shirt yoke into the outer deltoid and trim the hidden skin underneath it. Moving the sleeve alone exposed the shoulder in a trial, so I left that change out. Pinch the pack at its lower strap anchors and let the pocket sag just below its zip, moving the zip with the cloth.

### 4. The right arm disappears into the shirt during dismount

[Start](shots/29-dismount-2.png) · [Elbow enters strap](shots/29-dismount-3.png) · [Upper arm buried](shots/29-dismount-4.png) · [Recovery](shots/29-dismount-6.png)

The shirt covers the middle of the right arm while the pack strap appears across it. This lasts only a few frames. [The hand path](../../src/player/bike-model.js#L309) lifts and interpolates directly toward the saddle while the [elbow hint](../../src/player/bike-model.js#L314) turns rearward. The [rotation cap](../../src/player/bike-model.js#L345) limits speed, with no torso clearance constraint.

**Fix.** Route the right elbow outside the moving rib cage and strap before rotating back toward the saddle. Use the torso's local elliptical section as an exclusion zone and choose the nearest clear point on the elbow circle. Recheck the [36 transfers](transfer.txt), including remount and the existing 8.02° per-frame limit at 60 Hz.

### 5. Walking and full-lock wrists still bend abruptly

[Live stairs](shots/20-push-first.png) · [Right saddle](shots/21-push-saddle-top.png) · [Lock](shots/40-lock-right.png)

The [hand frame](../../src/player/bike-model.js#L316) fixes the wrist to the bar or saddle. [Elbow rotation](../../src/player/bike-model.js#L330) is already close to its best possible alignment in the walking pose. The estimated minimum bend at the current shoulder and wrist positions is [31° left and 34.1° right](angles.txt). These are geometric axes, not clinical joint limits.

**Fix.** Keep the fingers planted and adjust the palm heel and shoulder reach together. Allow the right palm to roll on the saddle nose and the upper body to follow it. Recheck both steering directions and the release path before changing elbow gain again.

### 6. Daylight through the nose is still visible in profile

[Profile](shots/50-profile.png) · [Front](shots/06-stop-face.png) · [Below](shots/38-brake-below.png)

The [nose loft](../../src/player/bike-model.js#L984) curves away from the cheek and reconnects under the tip. The [lips](../../src/player/bike-model.js#L998) are narrow tubes separated by a box. Both are most obvious in inspection views.

**Patch.** Sculpt the bridge, wings and tip into the head surface. Compare [candidate profile](study/50-profile.png) and [front](study/06-stop-face.png). Continue the same surface into the lips and taper the corners into the cheeks. The patch leaves the mouth unchanged.

## Checks and limits

I inspected all 75 production views at 1600 × 900 on port 4195, using overview sheets and native-size cockpit crops. The [play](play-run.json), [road and stairs](views-run.json), [detail](detail-run.json), [extra](extra-run.json) and [release](release-run.json) runs reported zero game errors or failed loads. Views 47–48 clip the inspection camera through the rider and are excluded. View 30 catches a transfer. Views 21–22 show the settled live stair pose.

The [patch](proposed.patch) only targets [bike-model.js](../../src/player/bike-model.js). The [replay](replay.mjs) substituted a [local copy](bike-model.js) in one browser page. Moving shots vary in timing and lighting. Candidate view 49 follows a brake pose, and 53 uses a simulated pitch for hand inspection only. The [digit check](check.mjs) samples right-hand endpoints and excludes triangles sharing an index. The [candidate contact check](study-contact.mjs) accounts for the removed web vertices. Neither check guarantees continuous contact throughout the transfer.

The proposal passes `git apply --check`. I inspected [17 replay frames](replay.jpg). The [candidate sweep](study-sweep.txt) retained zero blade crossings in 451 frames, and [both hands](study-contact.txt) cleared the six sampled poses. The model goes from 52,700 to 56,920 triangles with six draw calls and 24 bones unchanged. I left game files untouched and did not run the test suite or commit.

## What now looks right

The [rider leans with the bike](shots/13-turn-chase.png), the shirt hem reads clearly and the pack sits against the back. The wrists stay connected at speed. Shade moves across the arms without the old dotted grid, the brake blades clear the fingers and the [walking grip](shots/21-push-saddle-quarter.png) visibly cups the saddle.
