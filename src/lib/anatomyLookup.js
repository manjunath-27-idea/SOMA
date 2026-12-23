/**
 * anatomyLookup.js — one lookup for "what record belongs to this mesh id?".
 *
 * App.jsx used to repeat the same eight-way `anatomyData[id] || ...` chain in
 * four places. Each copy could drift, and the chain only ever did an exact-key
 * lookup, so a mesh whose Blender duplicate suffix differed from its metadata
 * key rendered as a raw id. This module builds the index once and adds a
 * canonical fallback.
 *
 * Pure JavaScript so Node tests can import it.
 */
import { anatomyData } from '../AnatomyData.js';
import { skeletonAnatomyData } from '../SkeletonAnatomyData.js';
import { cardioAnatomyData } from '../CardioAnatomyData.js';
import { heartAnatomyData } from '../HeartAnatomyData.js';
import { nervousAnatomyData } from '../NervousAnatomyData.js';
import { visceralAnatomyData } from '../VisceralAnatomyData.js';
import { muscularAnatomyData } from '../MuscularAnatomyData.js';
import { muscularInsertionsData } from '../MuscularInsertionsData.js';
import { canonicalMeshKey } from './meshName.js';

const DATASETS = [
  ['body', anatomyData],
  ['skeleton', skeletonAnatomyData],
  ['cardio', cardioAnatomyData],
  ['heart', heartAnatomyData],
  ['nervous', nervousAnatomyData],
  ['visceral', visceralAnatomyData],
  ['muscular', muscularAnatomyData],
  ['muscularInsertions', muscularInsertionsData],
];

export const ANATOMY_DATASETS = DATASETS;
export const ANATOMY_BY_LAYER = Object.fromEntries(DATASETS);

/** id -> { record, layer } */
const byKey = new Map();
/** canonicalMeshKey(id) -> { record, layer } */
const byCanonical = new Map();
/** lowercased id -> { record, layer } (last-wins is fine; ids are unique) */
const byLower = new Map();

for (const [layer, data] of DATASETS) {
  for (const [id, record] of Object.entries(data)) {
    if (!record) continue;
    const entry = { record, layer };
    if (!byKey.has(id)) byKey.set(id, entry);
    if (!byLower.has(id.toLowerCase())) byLower.set(id.toLowerCase(), entry);
    const canonical = canonicalMeshKey(id);
    if (canonical && !byCanonical.has(canonical)) byCanonical.set(canonical, entry);
  }
}

/**
 * @param {string|null|undefined} id
 * @returns {{ record: object, layer: string }|null}
 */
export function findOrganEntry(id) {
  if (!id) return null;
  const key = String(id);
  const exact = byKey.get(key) || byLower.get(key.toLowerCase());
  if (exact) return exact;

  const canonical = byCanonical.get(canonicalMeshKey(key));
  if (canonical) return canonical;

  // A Blender duplicate suffix on the mesh but not on the metadata key (or
  // vice versa) should not turn a known structure into a raw id in the UI.
  const withoutDuplicate = key.replace(/\.\d+$/, '');
  if (withoutDuplicate !== key) {
    return byKey.get(withoutDuplicate)
      || byLower.get(withoutDuplicate.toLowerCase())
      || byCanonical.get(canonicalMeshKey(withoutDuplicate))
      || null;
  }
  return null;
}

/** @returns {object|null} the anatomy metadata record for a mesh id. */
export function findOrganRecord(id) {
  return findOrganEntry(id)?.record || null;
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
