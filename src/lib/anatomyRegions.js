/**
 * anatomyRegions.js — shared anatomical region predicates.
 *
 * These used to be copy-pasted between App.jsx (`isHeartName`) and
 * CameraControls.jsx (`isHeartMesh`). They guide layer auto-selection and
 * camera framing; keep the keyword list in one place so both agree on what
 * counts as a heart structure.
 */

/** Substrings that mark a mesh/organ id as part of the heart region. */
export const HEART_MESH_KEYWORDS = Object.freeze([
  'heart',
  'atrium',
  'ventricle',
  'coronary',
  'valve',
  'leaflet',
  'cusp',
  'papillary',
  'septum',
  'circumflex',
  'interventricular',
  'myocardium',
  'cardiac',
  'auricle',
  'mitral',
  'tricuspid',
  'chordae',
  'atrioventricular',
  'trabeculae',
  'marginal',
]);

/** True when a mesh/organ name belongs to the heart region. */
export function isHeartMeshName(name) {
  if (!name) return false;
  const lower = String(name).toLowerCase();
  return HEART_MESH_KEYWORDS.some((keyword) => lower.includes(keyword));
}
