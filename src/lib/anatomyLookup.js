/**
 * anatomyLookup.js — "what record belongs to this mesh id?".
 *
 * Backed by the lazily-loaded atlas registry (src/store/atlasDataStore.js).
 * Callers that render names outside the store subscription (e.g. RegionReadout)
 * should subscribe to `revision` so labels resolve once a layer arrives.
 */
import { getAtlasState, SYSTEM_TO_LAYER, ATLAS_LAYERS } from '../store/atlasDataStore.js';
import { canonicalMeshKey, canonicalMeshId } from './meshName.js';

export { SYSTEM_TO_LAYER, ATLAS_LAYERS };

/**
 * @param {string|null|undefined} id
 * @returns {{ record: object, layer: string }|null}
 */
export function findOrganEntry(id) {
  if (!id) return null;
  const { indexes } = getAtlasState();
  const key = String(id);
  const exact = indexes.byKey.get(key) || indexes.byLower.get(key.toLowerCase());
  if (exact) return exact;

  // Canonical identity compiled at build time; legacy separator key kept as a
  // safety net for names that never went through the pipeline.
  const canonical = indexes.byCanonicalId?.get(canonicalMeshId(key))
    || indexes.byCanonical.get(canonicalMeshKey(key));
  if (canonical) return canonical;

  // A Blender duplicate suffix on the mesh but not on the metadata key (or
  // vice versa) should not turn a known structure into a raw id in the UI.
  const withoutDuplicate = key.replace(/\.\d+$/, '');
  if (withoutDuplicate !== key) {
    return indexes.byKey.get(withoutDuplicate)
      || indexes.byLower.get(withoutDuplicate.toLowerCase())
      || indexes.byCanonical.get(canonicalMeshKey(withoutDuplicate))
      || null;
  }
  return null;
}

/** @returns {object|null} the anatomy metadata record for a mesh id. */
export function findOrganRecord(id) {
  return findOrganEntry(id)?.record || null;
}

/** Records for a loaded layer, or an empty object while loading/absent. */
export function getLayerRecords(layer) {
  return getAtlasState().layers[layer] || {};
}

/** [[layer, records], ...] for every layer loaded so far (search/AI use this). */
export function getAtlasDatasets() {
  return getAtlasState().indexes.datasets;
}

/**
 * Human-readable label for a mesh id when no metadata record exists.
 * Kept here (not in App.jsx) so hover banners and the info panel agree.
 */
export function cleanDisplayName(name) {
  if (!name) return '';
  let clean = String(name);
  // Strip trailing .g, .j, .t helper suffixes
  clean = clean.replace(/[._][gjt](?=\b|[._]|$)/i, '');
  // 1. Strip l/r sides separated by dot or underscore
  clean = clean.replace(/[._][lr](?=\b|[._]|$)/i, '');
  // 2. Strip trailing numerical suffixes like .001, _2, 001_2, .001_2
  clean = clean.replace(/[._\s]?\d+[._\s\d]*$/, '');
  // 3. Strip digits attached directly to word ends, e.g. region001 -> region
  clean = clean.replace(/(\D)\d+$/, '$1');

  const parts = clean.split('.');
  if (parts.length >= 2) {
    let regionName = parts[1];
    regionName = regionName.replace(/_/g, ' ').trim();
    if (regionName) regionName = regionName.charAt(0).toUpperCase() + regionName.slice(1);
    return regionName;
  }

  clean = clean.replace(/_/g, ' ').trim();
  if (clean) clean = clean.charAt(0).toUpperCase() + clean.slice(1);
  return clean;
}

/** Display label for a mesh id: metadata name, otherwise a cleaned id. */
export function organDisplayName(id) {
  return findOrganRecord(id)?.name || cleanDisplayName(id);
}
