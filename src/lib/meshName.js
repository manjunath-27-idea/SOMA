/**
 * meshName.js — the single implementation of mesh-name normalisation.
 *
 * Historically the same idea lived in four places:
 *   - App.jsx / AnatomicalOntology.js   (key lookup)
 *   - Model.jsx        `normalizeMeshName`   (selection / hover comparison)
 *   - modelUtils.js    `canonicalMeshKey`    (muscular layer comparison)
 *   - director/meshIndex.js `resolve()`      (AI phrase resolution)
 *
 * They all stripped different things, which is how "selection matches on one
 * layer but not another" bugs happen. This module is now the shared vocabulary.
 * `director/meshIndex.js` keeps its own phrase index (it resolves free text to
 * many ids), but the *canonical key* used for equality is the one below.
 *
 * Pure JavaScript: no React, no three.js, no browser APIs, so it is testable
 * in Node and safe to import anywhere.
 */

/**
 * Side-insensitive normalisation. Camera framing should find the femur whether
 * the user says "left femur" or the mesh is called "Femur.l", so side words are
 * removed here. Do NOT use this for hover/selection highlighting: it would make
 * the left and right sides match each other. Model.jsx uses `normalizeMeshName`
 * for that reason.
 */
export function normalizeRegionName(name) {
  if (!name) return '';
  const raw = String(name).toLowerCase().trim();
  let clean = raw;

  // Strip trailing .g, .j, .t helper suffixes
  clean = clean.replace(/[._][gjt](?=\b|[._]|$)/i, '');

  // 1. Strip system prefix at the start IF it has more words after it
  clean = clean.replace(
    /^(head|arm|leg|neck|back|chest|abdomen|pelvis|cardio|nervous|visceral|skeleton|heart)[._\s]+(.+)$/i,
    '$2',
  );

  // 2. Strip side suffixes like l/r separated by dot, space, underscore, or attached directly
  clean = clean.replace(/[._\s][lr](?=\b|[._\s]|$)/i, '');
  clean = clean.replace(
    /\b(bone|region|muscle|joint|ligament|vessel|artery|vein|nerve|cartilage|disc|atrium|ventricle|arch|sinus|tract|lobe|organ|tissue|tendon|canine|incisor|molar|premolar|tooth|teeth|concha|process)[lr]\b/i,
    '$1',
  );

  // Strip left/right whole words
  clean = clean.replace(/\b(left|right|l|r)\b/gi, '');

  // 3. Strip trailing numerical suffixes like .001, _2
  clean = clean.replace(/[._\s]?\d+[._\s\d]*$/, '');
  clean = clean.replace(/(\D)\d+$/, '$1');

  // Replace underscores and dots with spaces, replace multiple spaces, and trim
  clean = clean.replace(/[._]/g, ' ').replace(/\s+/g, ' ').trim();
  return clean || raw.replace(/[._]/g, ' ').trim();
}

/** System prefixes that the atlas puts in front of a mesh name ("Cardio.Aorta"). */
const SYSTEM_PREFIX_RE =
  /^(head|arm|leg|neck|back|chest|abdomen|pelvis|cardio|cardiovascular|nervous|visceral|skeleton|heart|muscular)[._\s]+(.+)$/i;

/** Blender / Z-Anatomy helper suffixes: ".g", ".j", ".t" variants. */
const HELPER_SUFFIX_RE = /[._][gjt](\b|[._]|$)/i;

/** Left/right markers that are not part of the anatomical name. */
const SIDE_MARKER_RE = /[._\s][lr](\b|[._\s]|$)/i;

/** Trailing numeric Blender duplicates: ".001", " 002", "_003". */
const TRAILING_NUMBER_RE = /[._\s]?\d+[._\s\d]*$/;

/**
 * Aggressive, human-readable normalisation used by Model.jsx to decide whether
 * two names refer to the same mesh.
 *
 * Examples:
 *   "Heart.Mitral valve.r.001" -> "mitral valve"
 *   "Skeleton.Jaw bone_l"      -> "jaw bone"
 */
export function normalizeMeshName(name) {
  if (!name) return '';
  const raw = String(name).toLowerCase().trim();
  let clean = raw;
  clean = clean.replace(HELPER_SUFFIX_RE, '');
  clean = clean.replace(SYSTEM_PREFIX_RE, '$2');
  clean = clean.replace(SIDE_MARKER_RE, '');
  clean = clean.replace(
    /\b(bone|region|muscle|joint|ligament|vessel|artery|vein|nerve|cartilage|disc|atrium|ventricle|arch|sinus|tract|lobe|organ|tissue|tendon)[lr]$/i,
    '$1',
  );
  clean = clean.replace(TRAILING_NUMBER_RE, '');
  clean = clean.replace(/(\D)\d+$/, '$1');
  clean = clean.replace(/[._]/g, ' ').trim();
  return clean || raw.replace(/[._]/g, ' ').trim();
}

/**
 * Compact, separator-free key used when exact string equality is wanted after
 * stripping punctuation, spaces and brackets.
 *
 * Examples:
 *   "Left ventricle.001" -> "leftventricle"
 *   "Deltoid (acromial part)" -> "deltoidacromialpart"
 */
export function canonicalMeshKey(name = '') {
  return String(name || '')
    .toLowerCase()
    .replace(/[()._\s]+/g, '');
}

/** Stable name for UI grouping: system prefix removed, punctuation normalised. */
export function displayMeshName(name = '') {
  return String(name || '')
    .replace(SYSTEM_PREFIX_RE, '$2')
    .replace(HELPER_SUFFIX_RE, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** True when two atlas names refer to the same anatomical structure. */
export function meshNamesMatch(a, b) {
  const na = normalizeMeshName(a);
  if (!na) return false;
  return na === normalizeMeshName(b);
}

/** Lower-cased system prefix of a mesh name, or '' when there is none. */
export function systemPrefixOf(name = '') {
  const m = String(name).match(SYSTEM_PREFIX_RE);
  return m ? m[1].toLowerCase() : '';
}
