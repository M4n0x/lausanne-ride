// Where a story is told: the post in its ring, and whether the rider sees what it is about. Pure (no three, no DOM).
//   landmark.post = [x, y, z] foot of the post, landmark.look = [x, y, z] what Noélie talks about there, landmark.open = m around it that are the thing itself
export const ZONE = 3.5;   // m: the ring on the ground, and the place where a story starts
export const LEVEL = 2.5;  // m: the rider is on the ground of the post, not on the bridge above or in the street below
/** The sign of a story, on her dialog and on the posts: an open book in a square of 40. */
export const BOOK = 'M18.8 11.5 L4 7.5 V29 L18.8 33 Z M21.2 11.5 L36 7.5 V29 L21.2 33 Z';
const EDGE = { x: 0.92, y: 0.88 }; // of half the picture: at the very edge nobody sees it

/** The place one rides to: the foot of its post. */
export const foot = (l) => (l?.post ? { x: l.post[0], y: l.post[1], z: l.post[2] } : l);
/** The way one looks from the post to the sight, as a heading (0 = north, clockwise). */
export const outlook = (l) => Math.atan2(l.look[0] - l.post[0], -(l.look[2] - l.post[2]));

export const inZone = (l, me, more = 0) => Math.hypot(me.x - l.post[0], me.z - l.post[2]) <= ZONE + more && Math.abs(me.y - l.post[1]) <= LEVEL;

/** Is the point [x, y, z] in the picture of this camera? */
export function inPicture({ projectionMatrix: { elements: P }, matrixWorldInverse: { elements: V } }, [x, y, z]) {
  const at = (M, i, a, b, c) => M[i] * a + M[i + 4] * b + M[i + 8] * c + M[i + 12];
  const a = at(V, 0, x, y, z), b = at(V, 1, x, y, z), c = at(V, 2, x, y, z), w = at(P, 3, a, b, c);
  return w > 0 && Math.abs(at(P, 0, a, b, c)) < EDGE.x * w && Math.abs(at(P, 1, a, b, c)) < EDGE.y * w;
}
