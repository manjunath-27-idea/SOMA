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

/**
 * Side-insensitive variant of meshNamesMatch, used for camera framing where
 * left/right variants of the same region are interchangeable.
 */
export function regionNamesMatch(a, b) {
  if (!a || !b) return false;
  const na = normalizeRegionName(a);
  const nb = normalizeRegionName(b);
  if (!na || !nb) return false;
  return na === nb;
}

/** Lower-cased system prefix of a mesh name, or '' when there is none. */
export function systemPrefixOf(name = '') {
  const m = String(name).match(SYSTEM_PREFIX_RE);
  return m ? m[1].toLowerCase() : '';
}

// ---------------------------------------------------------------------------
// Build-time canonical identity
//
// Raw GLB node names are whatever Blender exported:
//   "Head.Frontal region.l.001"          duplicate suffix + side
//   "Rectus abdominis muscle.er"         muscle attachment marker (insertion, right)
//   "Posterior transverse collateral sulcus.l"   leading whitespace
//   "Central canal'"                     stray punctuation
//
// `parseMeshIdentifier` turns one of those into a structured identity, and
// `canonicalMeshId` renders a stable, human-readable key. The build pipeline
// writes these into mesh_manifest.json and public/atlas/*.json, so runtime code
// compares canonical keys instead of re-deriving regex heuristics.
// ---------------------------------------------------------------------------

/** Muscle origin/insertion attachments: .or .er .ol .el .o5r .e1r */
const ATTACHMENT_SUFFIX_RE = /[._]([oe])(\d*)([lr])$/i;

/** Blender numeric duplicates: .001 .002 */
const DUPLICATE_SUFFIX_RE = /^(.*?)\.(\d+)$/;

/** System prefixes dropped from the canonical slug (kept in label). */
const CANONICAL_PREFIX_RE =
  /^(head|arm|leg|neck|back|chest|abdomen|pelvis|cardio|cardiovascular|nervous|visceral|skeleton|heart|muscular)[._\s]+(.+)$/i;

function slugifyCanonical(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Small deterministic hash used only when a raw name has no usable characters. */
function stableSuffix(text) {
  let h = 0x811c9dc5;
  for (const ch of String(text)) {
    h ^= ch.codePointAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}

/**
 * Parse a raw GLB/dataset mesh id into its anatomical identity.
 *
 * @param {string} rawName
 * @param {string} [layer]
 * @returns {{
 *   raw: string,
 *   label: string,
 *   slug: string,
 *   side: 'left'|'right'|'midline',
 *   part: 'origin'|'insertion'|null,
 *   partIndex: string|null,
 *   duplicate: string|null,
 *   canonical: string,
 * }}
 */
export function parseMeshIdentifier(rawName, layer = '') {
  const raw = String(rawName ?? '').replace(/\s+/g, ' ').trim();
  let s = raw;
  let side = null;
  let part = null;
  let partIndex = null;
  let duplicate = null;

  const dup = s.match(DUPLICATE_SUFFIX_RE);
  if (dup) {
    duplicate = dup[2];
    s = dup[1];
  }
  s = s.replace(/[._][gjt]$/i, '');

  const att = s.match(ATTACHMENT_SUFFIX_RE);
  if (att) {
    part = att[1].toLowerCase() === 'o' ? 'origin' : 'insertion';
    partIndex = att[2] || null;
    side = att[3].toLowerCase() === 'l' ? 'left' : 'right';
    s = s.slice(0, att.index);
  } else {
    const sideMark = s.match(/[._\s]([lr])$/i);
    if (sideMark) {
      side = sideMark[1].toLowerCase() === 'l' ? 'left' : 'right';
      s = s.slice(0, sideMark.index);
    }
  }

  const label = s.trim();

  // Side words ("Left atrium", "Femur right") are kept in the label because
  // they are part of the anatomical name, but move into the side field in the
  // canonical slug so left/right pairs share a stem.
  let stem = label;
  if (!side) {
    const leading = stem.match(/^(left|right)\s+(.+)$/i);
    if (leading) {
      side = leading[1].toLowerCase();
      stem = leading[2];
    } else {
      const trailing = stem.match(/^(.+?)\s+(left|right)$/i);
      if (trailing) {
        side = trailing[2].toLowerCase();
        stem = trailing[1];
      }
    }
  }

  const withoutPrefix = stem.replace(CANONICAL_PREFIX_RE, '$2');
  let slug = slugifyCanonical(withoutPrefix);
  if (!slug) slug = `unnamed-${stableSuffix(raw)}`;

  let canonical = slug;
  if (layer) canonical = `${layer}:${canonical}`;
  canonical += `:${side || 'midline'}`;
  if (part) canonical += `:${part}${partIndex || ''}`;

  return {
    raw,
    label,
    slug,
    side: side || 'midline',
    part,
    partIndex,
    duplicate,
    canonical,
  };
}

/** Stable canonical key for a raw mesh name, optionally layer-scoped. */
export function canonicalMeshId(rawName, layer = '') {
  return parseMeshIdentifier(rawName, layer).canonical;
}
