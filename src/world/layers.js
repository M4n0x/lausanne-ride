// Registry of world layers (rendering) and their colliders (physics). Owner: orchestrator.
// Every layer lives in its own folder src/world/<name>/ and is owned by ONE agent:
//   index.js      default export { name, async load(ctx) -> instance }   (rendering, may import three)
//   colliders.js  export async function registerColliders(world, env)     (Node-safe, NO three/DOM)
// Dynamic imports: a broken layer only breaks itself (main.js catches and keeps going).
// Order matters for update(): sky first (sun/shadows follow ctx.focus), then the rest.

export const LAYERS = [
  { name: 'sky', load: () => import('./sky/index.js') },
  { name: 'horizon', load: () => import('./horizon/index.js') },
  { name: 'clouds', load: () => import('./clouds/index.js') },
  { name: 'terrain', load: () => import('./terrain/index.js') },
  { name: 'water', load: () => import('./water/index.js') },
  { name: 'boats', load: () => import('./boats/index.js') },
  { name: 'buildings', load: () => import('./buildings/index.js') },
  { name: 'roads', load: () => import('./roads/index.js') },
  { name: 'rail', load: () => import('./rail/index.js') },
  { name: 'metro', load: () => import('./metro/index.js') },
  { name: 'traffic', load: () => import('./traffic/index.js') },
  { name: 'people', load: () => import('./people/index.js') },
  { name: 'trees', load: () => import('./trees/index.js') },
  { name: 'grass', load: () => import('./grass/index.js') },
  { name: 'docks', load: () => import('./docks/index.js') },
  { name: 'props', load: () => import('./props/index.js') },
  { name: 'walls', load: () => import('./walls/index.js') },
  { name: 'signs', load: () => import('./signs/index.js') },
  { name: 'landmarks', load: () => import('./landmarks/index.js') },
  { name: 'heroes', load: () => import('./heroes/index.js') },
  { name: 'hero-ouchy', load: () => import('./hero-ouchy/index.js') },
  { name: 'hero-gare', load: () => import('./hero-gare/index.js') },
  { name: 'hero-stfrancois', load: () => import('./hero-stfrancois/index.js') },
  { name: 'hero-palud', load: () => import('./hero-palud/index.js') },
  { name: 'hero-flon', load: () => import('./hero-flon/index.js') },
  { name: 'hero-lakeside', load: () => import('./hero-lakeside/index.js') },
  { name: 'audio', load: () => import('./audio/index.js') },
];

export const COLLIDERS = [
  { name: 'buildings', load: () => import('./buildings/colliders.js') },
  { name: 'roads', load: () => import('./roads/colliders.js') },
  { name: 'water', load: () => import('./water/colliders.js') },
  { name: 'trees', load: () => import('./trees/colliders.js') },
  { name: 'docks', load: () => import('./docks/colliders.js') },
  { name: 'props', load: () => import('./props/colliders.js') },
  { name: 'walls', load: () => import('./walls/colliders.js') },
  { name: 'heroes', load: () => import('./heroes/colliders.js') },
  { name: 'traffic', load: () => import('./traffic/colliders.js') },
  { name: 'rail', load: () => import('./rail/colliders.js') },
  { name: 'metro', load: () => import('./metro/colliders.js') },
  { name: 'hero-ouchy', load: () => import('./hero-ouchy/colliders.js') },
  { name: 'hero-gare', load: () => import('./hero-gare/colliders.js') },
  { name: 'hero-stfrancois', load: () => import('./hero-stfrancois/colliders.js') },
  { name: 'hero-palud', load: () => import('./hero-palud/colliders.js') },
  { name: 'hero-flon', load: () => import('./hero-flon/colliders.js') },
  { name: 'hero-lakeside', load: () => import('./hero-lakeside/colliders.js') },
];
