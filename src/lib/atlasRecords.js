/**
 * atlasRecords.js — shared helpers for the atlas record payload shape.
 *
 * Raw and compiled atlas JSON never store the same prose string twice in one
 * layer. The first record keeps `description` / `function` / `clinical`; later
 * records with the same text point at it via `descriptionRef` / `functionRef` /
 * `clinicalRef`. The store hydrates refs on load so UI and Director code keep
 * reading plain record fields.
 */
export const TEXT_FIELDS = ['description', 'function', 'clinical'];

/** Return a copy of `records` with `*Ref` fields resolved to literal prose. */
export function hydrateAtlasRecords(records) {
  if (!records || typeof records !== 'object') return records;
  const out = {};
  for (const [id, record] of Object.entries(records)) {
    if (!record || typeof record !== 'object') {
      out[id] = record;
      continue;
    }
    let hydrated = record;
    for (const field of TEXT_FIELDS) {
      const refKey = field + 'Ref';
      if (typeof record[refKey] !== 'string') continue;
      if (hydrated === record) hydrated = { ...record };
      const source = records[record[refKey]];
      const value = source && typeof source[field] === 'string' ? source[field] : undefined;
      delete hydrated[refKey];
      if (typeof value === 'string') hydrated[field] = value;
      else delete hydrated[field];
    }
    out[id] = hydrated;
  }
  return out;
}

/** Replace repeated prose in a layer with refs to the first record that has it. */
export function dedupeAtlasTextFields(records) {
  const out = {};
  const firstByValue = new Map();
  for (const [id, record] of Object.entries(records)) {
    if (!record || typeof record !== 'object') {
      out[id] = record;
      continue;
    }
    const copy = { ...record };
    for (const field of TEXT_FIELDS) {
      const value = copy[field];
      if (typeof value !== 'string' || !value.trim()) {
        delete copy[field];
        continue;
      }
      const key = field + '\u0000' + value;
      const first = firstByValue.get(key);
      if (first && first !== id) {
        delete copy[field];
        copy[field + 'Ref'] = first;
      } else {
        firstByValue.set(key, id);
      }
    }
    out[id] = copy;
  }
  return out;
}
