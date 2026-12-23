/**
 * atlasDataStore.js — per-layer anatomy content, fetched on demand.
 *
 * The app used to statically import ~3.4 MB of anatomy JS, which Vite
 * modulepreloaded on first paint. Records now live in public/atlas/<layer>.json
 * (compiled by tools/build-atlas-content.mjs) and are fetched only when a
 * layer is shown, a system is opened, or search/AI needs the full atlas.
 *
 * Plain lookups live here (not only in a hook) so non-React code such as the
 * Director adapter and offline search can read the same registry.
 */
import { create } from 'zustand';
import { canonicalMeshKey, canonicalMeshId } from '../lib/meshName.js';
import { hydrateAtlasRecords } from '../lib/atlasRecords.js';

export const ATLAS_LAYERS = [
  'body',
  'skeleton',
  'cardio',
  'heart',
  'nervous',
  'visceral',
  'muscular',
  'muscularInsertions',
];

export const SYSTEM_TO_LAYER = {
  Cardiovascular: 'cardio',
  Heart: 'heart',
  Nervous: 'nervous',
  Visceral: 'visceral',
  Skeleton: 'skeleton',
  Muscular: 'muscular',
  'Muscular Insertions': 'muscularInsertions',
};

const DEFAULT_BASE = (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.BASE_URL) || '/';

function normalizeBase(base) {
  if (!base) return '/';
  return base.endsWith('/') ? base : base + '/';
}

function buildIndexes(layers) {
  const byKey = new Map();
  const byLower = new Map();
  const byCanonical = new Map();
  const byCanonicalId = new Map();
  const datasets = [];
  for (const layer of ATLAS_LAYERS) {
    const data = layers[layer];
    if (!data) continue;
    datasets.push([layer, data]);
    for (const [id, record] of Object.entries(data)) {
      if (!record) continue;
      const entry = { record, layer };
      if (!byKey.has(id)) byKey.set(id, entry);
      if (!byLower.has(id.toLowerCase())) byLower.set(id.toLowerCase(), entry);
      const canonical = canonicalMeshKey(id);
      if (canonical && !byCanonical.has(canonical)) byCanonical.set(canonical, entry);
      // Build-compiled canonical key (layer-scoped, side/part aware), plus the
      // layerless variant so a raw GLB name can be canonicalised without
      // knowing which layer it came from.
      const compiled = record.canonical || canonicalMeshId(id, layer);
      if (!byCanonicalId.has(compiled)) byCanonicalId.set(compiled, entry);
      const layerless = canonicalMeshId(id);
      if (!byCanonicalId.has(layerless)) byCanonicalId.set(layerless, entry);
    }
  }
  return { byKey, byLower, byCanonical, byCanonicalId, datasets };
}

const EMPTY_INDEXES = buildIndexes({});
const inFlight = new Map();

export const useAtlasDataStore = create((set, get) => ({
  layers: {},
  loading: {},
  errors: {},
  indexes: EMPTY_INDEXES,
  revision: 0,

  installLayer: (layer, records) => {
    if (!ATLAS_LAYERS.includes(layer) || !records) return;
    const hydrated = hydrateAtlasRecords(records);
    const layers = { ...get().layers, [layer]: hydrated };
    set((state) => ({
      layers,
      indexes: buildIndexes(layers),
      revision: state.revision + 1,
      loading: { ...state.loading, [layer]: false },
      errors: { ...state.errors, [layer]: null },
    }));
  },

  loadLayer: async (layer) => {
    if (!ATLAS_LAYERS.includes(layer)) return null;
    const state = get();
    if (state.layers[layer]) return state.layers[layer];
    if (inFlight.has(layer)) return inFlight.get(layer);

    set((s) => ({ loading: { ...s.loading, [layer]: true }, errors: { ...s.errors, [layer]: null } }));
    const base = normalizeBase(get().baseUrl || DEFAULT_BASE);
    const promise = (async () => {
      try {
        const res = await fetch(`${base}atlas/${layer}.json`);
        if (!res.ok) throw new Error(`atlas/${layer}.json: HTTP ${res.status}`);
        const json = await res.json();
        if (!json || typeof json.records !== 'object') throw new Error(`atlas/${layer}.json: malformed payload`);
        get().installLayer(layer, json.records);
        return get().layers[layer];
      } catch (error) {
        set((s) => ({
          loading: { ...s.loading, [layer]: false },
          errors: { ...s.errors, [layer]: String(error?.message || error) },
        }));
        return null;
      } finally {
        inFlight.delete(layer);
      }
    })();
    inFlight.set(layer, promise);
    return promise;
  },

  ensureLayers: (layers) => Promise.all(layers.map((layer) => get().loadLayer(layer))),
  ensureAll: () => Promise.all(ATLAS_LAYERS.map((layer) => get().loadLayer(layer))),
}));

/** Fetch one or more layers; safe to call repeatedly (deduped/cached). */
export function loadAtlasLayers(layers) {
  return useAtlasDataStore.getState().ensureLayers(layers);
}

export function loadAllAtlasLayers() {
  return useAtlasDataStore.getState().ensureAll();
}

export function getAtlasState() {
  return useAtlasDataStore.getState();
}

/** Test/maintenance helper: clear the registry and cached promises. */
export function resetAtlasDataForTests() {
  inFlight.clear();
  useAtlasDataStore.setState({ layers: {}, loading: {}, errors: {}, indexes: EMPTY_INDEXES, revision: 0 });
}

/** Node tests can point the store at a local HTTP server (rare) or install directly. */
export function setAtlasBaseUrl(baseUrl) {
  useAtlasDataStore.setState({ baseUrl });
}
