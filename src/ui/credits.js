// Credits: the fixed attribution (ARCHITECTURE §10) + whatever data sources the layers declare in
// public/data/<layer>/{meta,manifest,credits}.json ("source" / "sources" / "attribution" / "license")
// or README.md (lines containing ©, "source", "licen"). Collected lazily when the panel opens. Owner: hud agent.
import { dataUrl } from '../core/assets.js';

export const ATTRIBUTION = [
  { who: '© swisstopo', what: 'swissALTI3D terrain, swissBUILDINGS3D 3.0, SWISSIMAGE aerial imagery', url: 'https://www.swisstopo.admin.ch' },
  { who: '© OpenStreetMap contributors', what: 'Streets, paths, trees, places — Open Database License (ODbL)', url: 'https://www.openstreetmap.org/copyright' },
  { who: 'Overture Maps Foundation', what: 'Buildings, places, segments — CDLA-Permissive-2.0 / ODbL where derived from OSM', url: 'https://overturemaps.org' },
  // distant terrain + imagery beyond the swisstopo ring (horizon layer; public/data/horizon/horizon.json "sources")
  { who: 'Terrain Tiles on AWS', what: 'Distant terrain — EU-DEM produced using Copernicus data and information funded by the European Union; SRTM and GMTED2010 courtesy of the U.S. Geological Survey; ETOPO1 by NOAA', url: 'https://registry.opendata.aws/terrain-tiles/' },
  { who: 'Sentinel-2 cloudless 2016 by EOX IT Services GmbH', what: 'Distant imagery, CC BY 4.0 — contains modified Copernicus Sentinel data 2016', url: 'https://s2maps.eu' },
];

const LAYERS = ['terrain', 'imagery', 'buildings', 'roads', 'trees', 'water', 'docks', 'landmarks', 'props', 'sky', 'horizon', 'audio', 'bike', 'flyover'];
const FILES = ['credits.json', 'meta.json', 'manifest.json', 'README.md'];

let cache = null;

async function fetchText(url) {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const type = res.headers.get('content-type') || '';
    if (type.includes('text/html')) return null; // dev-server SPA fallback for missing files
    return await res.text();
  } catch { return null; }
}

function fromJson(obj) {
  const out = [];
  const push = (v) => {
    if (!v) return;
    if (Array.isArray(v)) v.forEach(push);
    else if (typeof v === 'string') out.push(v);
    else if (typeof v === 'object') out.push([v.name || v.title || v.source, v.license, v.attribution].filter(Boolean).join(' — '));
  };
  for (const k of ['attribution', 'source', 'sources', 'credits', 'license']) push(obj?.[k]);
  return out;
}

function fromReadme(text) {
  const out = [];
  for (const raw of text.split('\n')) {
    const line = raw.replace(/^[#>*\-\s|]+/, '').replace(/[*_`]/g, '').trim();
    if (!line || line.length > 220) continue;
    if (/©|\(c\)|copyright|licen[cs]e|attribution|^sources?:|^data:/i.test(line)) out.push(line);
  }
  return out.slice(0, 6);
}

/** → Promise<[{ layer, lines: [string] }]> (deduplicated, never throws). */
export function collectSources(ctx) {
  if (cache) return cache;
  cache = (async () => {
    const seen = new Set();
    const result = [];
    const jobs = [];
    for (const layer of LAYERS) for (const f of FILES) jobs.push([layer, f]);
    const found = new Map();
    let i = 0;
    const worker = async () => {
      while (i < jobs.length) {
        const [layer, f] = jobs[i++];
        const text = await fetchText(dataUrl(`${layer}/${f}`));
        if (!text) continue;
        let lines = [];
        if (f.endsWith('.json')) { try { lines = fromJson(JSON.parse(text)); } catch { /* not JSON */ } } else lines = fromReadme(text);
        if (lines.length) found.set(layer, [...(found.get(layer) || []), ...lines]);
      }
    };
    await Promise.all(Array.from({ length: 6 }, worker));
    if (ctx?.roads?.source) found.set('roads', [...(found.get('roads') || []), String(ctx.roads.source)]);
    for (const layer of LAYERS) {
      const lines = (found.get(layer) || []).map((s) => s.replace(/\(c\)/gi, '©').trim()).filter((s) => {
        const k = s.toLowerCase();
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });
      if (lines.length) result.push({ layer, lines: lines.slice(0, 4) });
    }
    return result;
  })();
  return cache;
}
