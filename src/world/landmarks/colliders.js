// The story posts are solid. Node-safe: no three.js, no DOM (the headless robot and the unit tests load this).
export async function registerColliders(world, { assets }) {
  let list;
  try { ({ landmarks: list } = await assets.loadJSON('landmarks/landmarks.json')); } catch { return { circles: 0 }; }
  for (const { id, post: [x, y, z] } of list) world.addCircle(x, z, 0.2, { yMin: y - 0.3, yMax: y + 1.45, kind: 'prop', id: `story:${id}` });
  return { circles: list.length };
}
