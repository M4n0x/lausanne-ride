// What stands on sports grounds (w19): kinds, sizes and colliders, as in parks.js; places: pipeline/props/sport.json; models: sport-models.js. Node-safe.
// A hoop stands at the foot of its post and looks to -z; its s[2] is the whole length from the post to the front of the ring. A goal stands on its line, the net behind it.
const goal = (w, d) => [[-w / 2 - 0.05, -0.05, w / 2 + 0.05, d, 2]], hoop = (r) => [[0, 0, r, 3]];
export const SPORT = {
  tennisNet: { s: [12.9, 1.12, 0.12], far: 200, c: [[-6.45, -0.06, 6.45, 0.06, 1.05]] },
  goalWide: { s: [5.1, 2.1, 1.5], far: 260, c: goal(5, 1.5) },
  goalSmall: { s: [3.1, 2.08, 1], far: 220, c: goal(3, 1) },
  goalRed: { s: [3.1, 2.08, 1], far: 220, c: goal(3, 1) },          // red and white, as for handball
  goalHoop: { s: [3.1, 3.05, 1], far: 220, c: goal(3, 1) },         // a small board and a ring on the bar
  hoopWall: { s: [1.8, 3.95, 1.6], far: 240, c: hoop(0.09) },       // the board 1 m before its post
  hoopPost: { s: [1.8, 3.95, 2.7], far: 240, c: hoop(0.1) },        // 2.1 m
  hoopCrane: { s: [1.8, 3.95, 5.1], far: 260, c: [[-0.35, -0.25, 0.35, 0.35, 3]] },   // 4.5 m, on a frame of two posts
  hoopStreet: { s: [0.9, 3.4, 2.5], far: 200, c: hoop(0.09) },      // a small steel board
  hoopCart: { s: [1.8, 3.95, 3.3], far: 240, c: [[-0.7, -1.3, 0.7, 0.3, 2]] },        // on a weighted base with wheels
  miniRamp: { s: [10.8, 3.25, 4.7], far: 320, big: true, c: [[-5.4, -2.35, -3.4, 2.35, 3.2], [-3.4, -2.35, 3.4, 2.35, 0.9], [3.4, -2.35, 5.4, 2.35, 3.2]] },
};
