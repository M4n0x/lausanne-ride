| Round 2 finding | Verdict | Current evidence |
|---|---|---|
| 1. Arms detach at speed | **Fixed** | [5.01 m/s](shots/08-road-first.png), [9.09 m/s](shots/35-lake-first.png) and [braking](shots/36-brake-first.png) show uninterrupted arms. [Relative eye smoothing](../../src/player/camera-rig.js#L349) removes horizontal travel lag. |
| 2. Helmet trim floats overhead | **Fixed** | [Road](shots/07-road-chase.png), [spawn](shots/32-spawn-chase.png) and [rear](shots/51-back.png). Highest painted vertex is 0.283 m above the head bone. |
| 3. Wrist triangles twist into a peg | **Fixed** | [Side](shots/09-road-side.png), [top](shots/09-road-top.png) and [turn](shots/15-turn-top.png). [Probe](probe.txt) gives +0.992 mean radial agreement and 12.56 mm connecting edges. |
| 4. White outlines and flat skin | **Improved** | Glare has gone in [sun](shots/08-road-first.png). [Current diffuse wrap](lighting-base.png) and [standard diffuse](lighting-standard.png) look similar. Skin is still uniform, with stipple [in shade](shots/33-spawn-first.png). |
| 5. Ball grip and cut thumb base | **Fixed** | [Plug and collar](shots/09-road-quarter.png) and [thumb root](shots/27-brake-wrist.png) both read correctly. The knuckle join is still visible. |
| 6. Pack floats off shirt | **Fixed** | No daylight across the central back panel in [profile](shots/28-dismount-start.png) or [while riding](shots/58-elbows.png). |
| 7. Blade crosses fingers | **Improved** | [Straight full pull](shots/45-braked.png) clears both digits. [Initial reach](shots/43-reach.png), [release](shots/56-release.png) and [right lock](shots/41-lock-blade.png) still intersect. |
| 8. Joint limits | **Not fixed** | [Right at lock](shots/40-lock-right.png) reaches 46.2°. Walking reaches [44.4° left](shots/49-push-bar.png) and [39.1° right](shots/21-push-saddle-top.png). [Sample](pose.txt) |
| 9. Assembled face and glasses | **Improved** | [Front](shots/06-stop-face.png) shows distinct lenses and cleaner hair. [Profile](shots/50-profile.png) shows sky through the nose and missing connections at the temples. [Below](shots/38-brake-below.png) shows the lip pieces. |

**5 fixed · 3 improved · 1 not fixed.** [Unapplied patch](proposed.patch) · [Current shots](shots/) · [Proposal replay](study/)

## Remaining findings by impact during play

**Photo test.** In [moving chase](shots/34-lake-chase.png) the silhouette is convincing at a glance. At [default chase distance](shots/32-spawn-chase.png) I would still recognize CG in a still. The hands are too small there to judge fingers. In [first person](shots/08-road-first.png) the pose is plausible but the surfaces look molded. In [close-up](shots/09-road-front.png) the separate pieces are obvious. None is consistently photographic yet.

### 1. A grid appears on the hands in tree shade

[Spawn](shots/33-spawn-first.png) · [Boost](shots/35-lake-first.png) · [Fixed frame](shade-base.png) · [Stable sampling](shade-stable.png) · [Proposed ride](study/35-lake-first.png)

Look at the left knuckles and right wrist at native resolution. [bike-model.js:1499–1504](../../src/player/bike-model.js#L1499) receives [PCF sun shadows](../../src/world/sky/shadows.js#L47). [Three's shadow filter at line 177](../../node_modules/three/src/renderers/shaders/ShaderChunk/shadowmap_pars_fragment.glsl.js#L177) rotates five samples by screen-pixel noise. [Holding that rotation constant](shade.mjs) removes the dots. [Disabling shadows](shade-none.png) also loses the shade.

**Patch.** Use a fixed rotation for skin only, keeping the five lookups. Check for banding in moving foliage.

### 2. Broad mitts on tapered forearms

[Sunlit cockpit](shots/08-road-first.png) · [Knuckles](shots/15-turn-front.png) · [Thumb](shots/42-grip.png) · [Proposed cockpit](study/08-road-first.png)

Four fingers emerge beneath one straight ledge. [bike-model.js:1135–1140](../../src/player/bike-model.js#L1135) uses four concentric, single-colour sections after one elbow ring. [1083–1126](../../src/player/bike-model.js#L1083) samples very narrow tendons on a 26-sided perimeter and caps the palm across all four fingers. The [webs at 1326–1360](../../src/player/bike-model.js#L1326) overlap the roots. The [thumb path at 1363](../../src/player/bike-model.js#L1363) leaves distal thumb vertices at least [4.38 mm outside the nominal cylinder](grip.txt).

**Patch.** Give the thumb side of the forearm more volume, vary the inner-arm colour, broaden the tendon relief and taper the palm sooner. The [proposed close-up](study/09-road-front.png) still has a seam. For close work, connect each finger to a shaped palm opening with shared normals, press the thumb pad against the sleeve and add contact shading in every pose.

### 3. Hollow shoulders and a blurred waist in chase

[Default](shots/32-spawn-chase.png) · [Rear](shots/51-back.png) · [Walking](shots/24-push-shoulders.png) · [Proposed rear](study/51-back.png) · [Proposed road](study/12-road-back.png)

[bike-model.js:1143–1154](../../src/player/bike-model.js#L1143) starts each sleeve with an open 34 mm radius ring. [867–893](../../src/player/bike-model.js#L867) blends trousers into shirt over 60 mm with no ring in the belt colour interval. The [pack at 898–918](../../src/player/bike-model.js#L898) is two regular rounded solids.

**Patch.** Close the sleeve crowns and add a turned shirt hem with a belt row. Next, blend the high caps inward toward the straps and add compression at the pocket zip and anchors.

### 4. The wrist kinks under steering and walking loads

[Turn](shots/14-turn-first.png) · [Right lock](shots/40-lock-right.png) · [Walking](shots/20-push-first.png) · [Proposed lock](study/40-lock-right.png)

[bike-model.js:118–130](../../src/player/bike-model.js#L118) projects the hand perpendicular to the grip. [327–342](../../src/player/bike-model.js#L327) then aims the elbow with a fixed preference and moves the shoulder if reach runs out. These are axis measurements. The [old lock angle](shots/26-brake-lock.png) shows only the less bent left wrist.

**Patch.** Rotate the elbow around the shoulder-to-wrist line toward the palm axis while preserving arm lengths. With the lever change below, [measured](study-pose.txt) right turn drops from 33.6° to 19.8° and walking from 44.4°/39.1° to 32.0°/34.1°. Lock still needs work. Right drops to 41.9°, left rises from 24° to 28.4°. Allow the wrist to shift laterally relative to fixed knuckles and share reach with the torso. The [36-case transfer sweep](study-transfer.txt) retains the 8.02° frame cap at 60 Hz, though peak left shoulder correction rises from [17.9](transfer.txt) to 22.7 mm.

### 5. Fingers cross the brake blade during reach and release

[Rest](shots/42-grip.png) · [Frame 2](shots/43-reach.png) · [Frame 4](shots/44-pull.png) · [Full](shots/45-braked.png) · [Release](shots/56-release.png) · [Proposed pull](study/45-braked.png)

The old [contact2.mjs:9–19](../rider-fix/contact2.mjs#L9) reuses the digit vertex count variable `n` for the frame count, indexing different parts of the skin in each pose. [Correcting that](contact.mjs) confirms zero crossings at straight full pull but [10 index triangles crossing at right lock](contact.txt). An independent [bidirectional edge/triangle sweep](sweep.mjs) finds [24 index and 19 middle triangles crossing at frame 2 and further intersections on release at frames 66–78](sweep.txt). These are triangle counts, not depths. The error is largely hidden from the saddle.

[bike-model.js:358–373](../../src/player/bike-model.js#L358) blends the wrapped fingers through the stationary blade before it turns. [1163–1173](../../src/player/bike-model.js#L1163) and [1288–1324](../../src/player/bike-model.js#L1288) fit both poses to one straight braking orientation even as the hand rolls.

**Patch and tradeoff.** Tilt the levers closer to horizontal, [cover them at rest](study/33-spawn-first.png) with index and middle fingers, and fit the poses in bar space. This changes the relaxed four-finger grip. [Zero crossings in 451 right-hand samples](study-sweep.txt) and [both hands clear the six sampled states](study-contact.txt). Nearest sampled vertices remain 1.45/1.62 mm from the blade at full pull. The middle finger curls more than the index. For exact contact solve the pads against the blade surface at intermediate pull fractions and retest transfers.

### 6. The bell and display float above the bar

[First person](shots/33-spawn-first.png) · [Front](shots/57-bell.png) · [Side](shots/58-elbows.png) · [Proposed side](study/09-road-side.png)

The silver dome beside the left hand and the dark display lack supports. [bike-model.js:795–797](../../src/player/bike-model.js#L795) places both directly in space. **Patch.** Add short dark supports following the steering bone. A later pass could flatten the display housing and rim the screen.

### 7. The face still has gaps in profile

[Face](shots/06-stop-face.png) · [Profile](shots/50-profile.png) · [Proposed profile](study/50-profile.png)

The nose loops away from the cheek, lips project as strips and the sunglass arms end behind the lenses. [bike-model.js:982–1004](../../src/player/bike-model.js#L982) puts a narrow nose loft and mouth pieces onto a coarse head. [1050–1068](../../src/player/bike-model.js#L1050) starts the temples behind the frames.

**Patch.** Extend the temples to the rims, deepen the nose bridge and recess the mouth line. A small daylight gap remains. Sculpt the nose wings and lip corners into the face surface and soften the hairline at the nape for cinematic views.

## What now looks right

The helmet trim tracks the shell, the pack sits against the rider and the [lean in chase](shots/13-turn-chase.png) reads well. Both forearms stay in frame during boost. The leather grip, plug and opposing thumb are recognizable. The [walking hand](shots/21-push-saddle-front.png) cups the saddle above visible spring seats and a cross-bar. The [road profile](shots/10-road-body.png) shows no conspicuous tyre burial in this sample.

## Scope and checks

I inspected 75 production shots on port 4194 including all 58 earlier views, plus five lighting controls and 35 [isolated replay](replay.mjs) images. The [play](play-run.json), [original](views-run.json), [detail](detail-run.json), [extra](extra-run.json) and [release](release-run.json) runs logged no game errors or failed loads. Default spawn measured 4.4 m and 60° vertical FOV. First person measured 90°. Views 47–48 clip the debug camera into the body and are excluded from judgments. View 30 is mid-transfer. Use the live stairs for saddle contact. Proposal views 03 and 06 follow braking, and proposal 49 keeps the preceding brake pose. They are not matched comparisons. The pitched study on flat ground in 52–54 is for upper-body inspection only.

[proposed.patch](proposed.patch) passes `git apply --check`. Only the replay page substituted [the candidate module](bike-model.js). It uses 52,700 triangles versus 52,052 with six draw calls and 24 bones unchanged. No game source or data was edited, no commit was made and the test suite was not run.

