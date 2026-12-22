// Decoder for public/data/props/props.json (pipeline/props/build.py). Node-safe.
export const PROPS_FILE = 'props/props.json';
const D2R = Math.PI / 180;

function rows(a, n, fn) {
  const out = [];
  for (let i = 0; i + n <= a.length; i += n) out.push(fn(a, i));
  return out;
}

export function parseProps(data) {
  const u = data.unit;
  const oriented = (a, i) => ({ x: a[i] * u, z: a[i + 1] * u, heading: a[i + 2] * D2R });
  const strip = (s) => ({ height: s[0] * u, pts: rows(s.slice(1), 2, (a, i) => [a[i] * u, a[i + 1] * u]) });
  return {
    lamps: rows(data.lamps, 3, oriented),
    benches: rows(data.benches, 3, oriented),
    shelters: rows(data.shelters, 3, oriented),
    fountains: rows(data.fountains, 4, (a, i) => ({ x: a[i] * u, z: a[i + 1] * u, r: a[i + 2] * u, style: a[i + 3] })),
    walls: data.walls.map(strip),
    fences: data.fences.map(strip),
    stats: data.stats,
  };
}

// Shelter footprint (metres): width along the back panel, depth front to back.
export const SHELTER = { width: 3.4, depth: 1.4 };
