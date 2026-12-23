# The rider is a real person

`before-after.jpg`: 23 views, each before (left) and after (right). `close-ups.jpg`: six of them larger. "Before" is the frozen
build, so light, trees and walls differ too; those changes are not from this work.

**Done**
- Body, face, clothes and hands of a Rocketbox avatar who is not in the crowd (red track jacket, dark trousers, trainers),
  with a new helmet with vents and chin straps, and a backpack with both straps lying on the jacket.
- Hands: every finger lies on the leather, the thumb goes under the bar, and the forearm ends at the wrist, also at both steering
  locks. To brake, index and middle finger go to the right lever, the index finger to the left one.
- Pedalling with ankle movement, climbing, one foot down, getting off, pushing and first person use the new body.
- Bike: the saddle is 4.5 cm lower, to fit the length of the legs. Nothing else on it moved.
- The old body is shown until the file is there (0.7 s after `ready` on a local server) and stays if the file fails (checked by blocking it).

**Cost**

| | |
|---|---|
| Download, after `ready` | 0.91 MB (limit 1.5) |
| Draw calls | 7, was 6 |
| Triangles, bike and rider | 74.8 k, was 55.7 k |
| GPU per frame, 1600 × 900 | 13.29 ms, was 13.27 (medians of 110 frames each, alternating) |
| CPU per frame, pose | 0.010 ms, was 0.004 |
| Swap | uploads of 0.4, 0.4 and 0.8 ms on separate frames; no frame over 40 ms |
| Rider and bike shader programs created after `ready` | 0, also with `?q=low` |

**Still not right**
- The rear edge of the saddle shows behind the hips; from behind, the rider sits a little too far forward.
- The arms are nearly straight when riding on the flat.
- The ends of the helmet's vents are slightly jagged in a close-up.
- The white stripe on the left sleeve ends higher than on the right: it had a kink in the original, so it stops before it.
- The face does not move (no blinking), and the clothes do not flutter.
- The first-person eye height is still that of the old body, about 10 cm below the new eyes.
