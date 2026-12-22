// STUB flyover — owned by the "flyover" agent (wave 2).
// Contract: createFlyover(ctx, { landing: {x, z, heading} }) ->
//   { update(dt) -> true when finished (camera handed to the player), skip(), dispose(), focus: THREE.Vector3 }
export function createFlyover(ctx) {
  return { focus: ctx.focus.clone(), update() { return true; }, skip() {}, dispose() {} };
}
