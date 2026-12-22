// Visit detection and discovery persistence. Pure JS (no three / DOM) so it can be unit tested.
export const STORAGE_KEY = 'ca-monte:landmarks';
const EXIT_MARGIN = 15; // m beyond the radius before a visit counts as over
const COOLDOWN = 60; // s before the same landmark announces itself again

export function createTracker(landmarks, { storage = null, emit }) {
  const ids = new Set(landmarks.map((l) => l.id));
  const discovered = new Set();
  try {
    for (const id of JSON.parse(storage?.getItem(STORAGE_KEY) ?? '[]')) if (ids.has(id)) discovered.add(id);
  } catch { /* corrupt or blocked storage: start fresh */ }
  const inside = new Set();
  const last = new Map(); // id -> time of last announcement

  return {
    discovered,
    update(x, z, time) {
      for (const l of landmarks) {
        const dx = x - l.x, dz = z - l.z;
        const d2 = dx * dx + dz * dz;
        if (inside.has(l.id)) {
          if (d2 > (l.radius + EXIT_MARGIN) ** 2) inside.delete(l.id);
          continue;
        }
        if (d2 > l.radius * l.radius) continue;
        inside.add(l.id);
        if (time - (last.get(l.id) ?? -Infinity) < COOLDOWN) continue;
        last.set(l.id, time);
        if (!discovered.has(l.id)) {
          discovered.add(l.id);
          try { storage?.setItem(STORAGE_KEY, JSON.stringify([...discovered])); } catch { /* private mode */ }
        }
        emit('landmark:near', { landmark: l, discovered: discovered.size, total: landmarks.length });
      }
    },
  };
}
