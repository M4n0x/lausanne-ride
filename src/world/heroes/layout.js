// Shared dimensions of the hero models (Node-safe constants; render + colliders + tests agree).
export const STAIR_W = 2.4;        // tread width (m)
export const POST_OFFSET = 1.5;    // roof posts: lateral offset from the stair centreline (m)
export const POST_SPACING = 2.6;   // along the stairs (m)
export const ROOF_CLEAR = 2.45;    // min eave-beam underside above the walking line (m); straight sections sit higher
export const FOUNTAIN = { basinR: 2.65, rimH: 0.82, pedestal: 0.78, columnTop: 5.4 };
export const CULL_DIST = 600;      // escaliers + fountain: drawn within this distance of the camera (m)
