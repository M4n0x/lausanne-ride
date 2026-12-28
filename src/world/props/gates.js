// Gates and fountains of parks, stones and rails at a kerb, each one as it really is (w20): kinds, sizes and colliders, as in parks.js; places: pipeline/props/gates.json; models:
// gate-models.js. Node-safe.
// Parc de Mon-Repos, the entrance at the corner of the Rue Belle-Fontaine (report 139). Origin: the middle of the opening, on the line of the fence, the street
// in front. Laser of 2025: where pillars, posts and open leaves stand and how high (± 5 cm); photographs of 2024 (Panoramax): their look.
export const MON_REPOS = { pillars: [-8.745, -4.155, 4.335, 8.745], posts: [-1.89, 1.89], wide: 1.1, deep: 0.95, high: 2.92, fence: 2.32, tip: 2.6, open: 80 };
const P = MON_REPOS, pillar = (x) => [x - P.wide / 2, -P.deep / 2, x + P.wide / 2, P.deep / 2, P.high], rail = (a, b) => [a, -0.05, b, 0.05, P.tip];
export const GATES = {
  gateMonRepos: { s: [18.7, 2.92, 2.8], far: 340, big: true, c: [...P.pillars.map(pillar), rail(P.pillars[0] + P.wide / 2, P.pillars[1] - P.wide / 2), rail(P.pillars[1] + P.wide / 2, P.posts[0] + 0.17),
    rail(P.posts[1] - 0.17, P.pillars[2] - P.wide / 2), rail(P.pillars[2] + P.wide / 2, P.pillars[3] - P.wide / 2), [-1.75, 0.1, -1.4, 1.85, P.tip], [1.4, 0.1, 1.75, 1.85, P.tip]] },
  // in the wall behind its court: a niche of stone over a basin; origin: the foot of the block's front
  nicheFountain: { s: [3.05, 1.45, 1.75], far: 240, big: true, c: [[-1.36, 0, 1.36, 0.85, 1.45], [-1.52, -0.9, 1.52, 0, 0.42]] },
  // Rue Caroline, on the tip of the pavement beside the mouth of the car park (report 142, street photo of 2024): a stone with a round head, the hydrant between the legs of a rail
  kerbStone: { s: [0.36, 0.98, 0.36], far: 130, big: true, c: [[0, 0, 0.17, 0.98]] },
  hydrantRail: { s: [1.05, 0.95, 0.32], far: 130, big: true, c: [[-0.52, -0.1, 0.52, 0.1, 0.86]] },
};
