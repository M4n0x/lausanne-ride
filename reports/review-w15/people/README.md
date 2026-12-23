# People: Rocketbox avatars instead of the parametric bodies

![before and after](before-after.jpg)

19 people (8 women, 9 men, 1 girl, 1 boy) from the Microsoft Rocketbox library, 18 motion-captured clips: three walks per
sex, stand, phone, talk, listen, sit, sit at a table. Clothes are recoloured per garment, heights and speeds vary, walking
pace follows the stride of the clip. Backpacks are fitted to each body; shopping bags and phones stay; **hats are left out**.

| | |
|---|---|
| Download | 2.34 MB (`avatars.bin.gz`), after `ready`; people appear about 1.7 s after it |
| Triangles per person | 5200 / 2400 / 900 / about 320 (up to 770 for two hairstyles), switching at 8, 22 and 60 m |
| GPU memory | 31.5 MB (atlas 26.6 MB BC3; without S3TC 512 px RGBA8, also about 27 MB) |
| Draw calls | one per pass (main, each near shadow cascade) |
| Programs after `ready` | none of ours, checked in high, in `q=low` and without multi-draw / S3TC |

Cost of the people, before -> now, 1920x1080. Same code around them, only this folder at HEAD for "before".
GPU: shown minus hidden, medians of the undisturbed runs (noise about 0.2 ms). CPU: `update()`, average of a run.

| | GPU ms | CPU ms | triangles |
|---|---|---|---|
| Riponne | 0.32 -> 0.0-0.2 | 0.26-0.41 -> 0.28-0.29 | 1.4 M -> 0.2-0.3 M |
| Palud | 0.30-0.48 -> 0.10-0.31 | 0.46-0.49 -> 0.37-0.52 | 1.0 M -> 0.1 M |
| Quai de Belgique | 0.43-0.48 -> 0.12-0.37 | 0.30-0.37 -> 0.30-0.39 | 1.4 M -> 0.2 M |

Two of the 16 GPU samples were thrown out because the whole frame was 3x slower (old Riponne 2.0 ms, new Belgique 8.3 ms); repeats
were normal. Measured before the last change (6700 more vertices for the farthest level, same triangles).
Browsers without `WEBGL_multi_draw` get one small call per avatar and level in view, at most 88 per pass, so more than
the 8 allowed; it looks the same, its cost was not measured.

Tests: 380 of 380 pass (`node --test test/*.test.js`). `test/people.test.js` is rewritten for the new files.

## Licence

MIT, © Microsoft Corporation, text in `public/data/people/LICENSE-rocketbox.txt`. Line for the credits panel (`src/ui/credits.js`, not my file):
**People: Microsoft Rocketbox avatars, © Microsoft Corporation, MIT License**

## Found on the way

The current `props.json` moved about 160 benches, but the seats in `people.bin.gz` were cut from the old one, so people sat in
mid-air. Sitters now look for the real benches at load time. Re-running `pipeline/people/build.py` would still be right:
walkers do not know the new bench places either.

## What still looks wrong

- 19 faces for up to 600 people: in a dense group the same face shows up twice, in other clothes.
- Faces are neutral and do not move; eyes do not blink. Hair is a 2010s game style from very near.
- Children walk with the adults' motion. Prints on two shirts and the boy's jumper are always the same.
- Nobody wears a hat, a dress or a summer skirt any more; the library has few that fit.

## Could the rider use them?

Yes. `src/player/bike-model.js` already solves hips, knees, shoulders, elbows and wrists every frame, and the avatars have the
same joints. Needed:

1. One avatar exported alone at full detail (about 10k triangles, 2048 px, with normal map): roughly 1-1.5 MB more.
2. The pose mapped onto its bones: limb lengths taken from the avatar (or bike contact points moved a little), shoulder,
   spine and neck shared over 5 bones instead of 1 torso, forearm twist.
3. Fingers: the crowd version has none. Keep the library's finger bones and bake one grip and one braking pose.
4. A helmet over the hair (remove the hair cards), the existing backpack, first-person view hiding head and torso as today.
5. Checks of dismounting, pushing and full lock, where the present body has special rules against elbows in the chest.

The body, hands and face are the easy part; 2 and 5 are most of the work.
