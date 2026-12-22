// Registry of world layers (rendering) and their colliders (physics). Owner: orchestrator.
// Every layer lives in its own folder src/world/<name>/ and is owned by ONE agent:
//   index.js      default export { name, async load(ctx) -> instance }   (rendering, may import three)
//   colliders.js  export async function registerColliders(world, env)     (Node-safe, NO three/DOM)
// Dynamic imports: a broken layer only breaks itself (main.js catches and keeps going).
// Order matters for update(): sky first (sun/shadows follow ctx.focus), then the rest.

export const LAYERS = [
  { name: 'sky', load: () => import('./sky/index.js') },
  { name: 'horizon', load: () => import('./horizon/index.js') },
  { name: 'terrain', load: () => import('./terrain/index.js') },
  { name: 'water', load: () => import('./water/index.js') },
  { name: 'buildings', load: () => import('./buildings/index.js') },
  { name: 'roads', load: () => import('./roads/index.js') },
  { name: 'trees', load: () => import('./trees/index.js') },
  { name: 'docks', load: () => import('./docks/index.js') },
  { name: 'props', load: () => import('./props/index.js') },
  { name: 'landmarks', load: () => import('./landmarks/index.js') },
  { name: 'audio', load: () => import('./audio/index.js') },
];

export const COLLIDERS = [
  { name: 'buildings', load: () => import('./buildings/colliders.js') },
  { name: 'roads', load: () => import('./roads/colliders.js') },
  { name: 'trees', load: () => import('./trees/colliders.js') },
  { name: 'docks', load: () => import('./docks/colliders.js') },
  { name: 'props', load: () => import('./props/colliders.js') },
];
