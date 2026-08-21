import * as THREE from 'three';

/**
 * Human Anatomical Coordinate Standardization & Scale Normalization
 * Role: Biomechanical Standards Engineer
 */

// 1. Standard Anatomical Coordinate System Definitions
export const ANATOMICAL_AXES = {
  SUPERIOR: new THREE.Vector3(0, 1, 0),   // +Y: Superior / Cranial (Up towards head)
  INFERIOR: new THREE.Vector3(0, -1, 0),  // -Y: Inferior / Caudal (Down towards feet)
  RIGHT: new THREE.Vector3(1, 0, 0),      // +X: Lateral Right
  LEFT: new THREE.Vector3(-1, 0, 0),      // -X: Lateral Left
  ANTERIOR: new THREE.Vector3(0, 0, 1),   // +Z: Anterior / Ventral (Front towards chest/face)
  POSTERIOR: new THREE.Vector3(0, 0, -1)  // -Z: Posterior / Dorsal (Back towards spine)
};

// 2. Standardized Virtual Height Target
export const STANDARD_HUMAN_HEIGHT = 1.8; // 1.8m (1.8 viewport units)

/**
 * Normalizes any loaded anatomical mesh hierarchy into a standardized 1.8m virtual height,
 * anchoring the root pivot point precisely at the pelvic floor / anatomical center of mass [0, 0, 0].
 * 
 * @param {THREE.Object3D} rootObject - The root group or mesh hierarchy to normalize.
 * @param {number} targetHeight - Desired height in viewport units (default: 1.8).
 * @returns {Object} Normalization details (scaleFactor, originalBox, normalizedBox, centerOfMass).
 */
export function normalizeAnatomicalHierarchy(rootObject, targetHeight = STANDARD_HUMAN_HEIGHT) {
  if (!rootObject) return null;

  // Compute unscaled bounding box of the mesh hierarchy
  const box = new THREE.Box3().setFromObject(rootObject);
  const size = new THREE.Vector3();
  box.getSize(size);

  const rawHeight = size.y > 0.0001 ? size.y : 1.0;

  // Calculate uniform scale factor to fit target height (1.8m)
  const scaleFactor = targetHeight / rawHeight;

  // Compute anatomical center of mass (center of bounding volume, pelvic floor anchor)
  const center = new THREE.Vector3();
  box.getCenter(center);

  // Apply uniform scaling
  rootObject.scale.set(scaleFactor, scaleFactor, scaleFactor);

  // Re-calculate box after scaling
  rootObject.updateMatrixWorld(true);
  const normalizedBox = new THREE.Box3().setFromObject(rootObject);
  const normalizedSize = new THREE.Vector3();
  normalizedBox.getSize(normalizedSize);

  const normalizedCenter = new THREE.Vector3();
  normalizedBox.getCenter(normalizedCenter);

  // Offset root position so pelvic center of mass anchors at [0, 0, 0]
  rootObject.position.set(
    -normalizedCenter.x,
    -normalizedCenter.y,
    -normalizedCenter.z
  );

  rootObject.updateMatrixWorld(true);

  console.log(`[BiomechanicalStandards] Normalization complete. Raw Height: ${rawHeight.toFixed(3)}u -> Standardized Height: ${normalizedSize.y.toFixed(3)}u. Pivot anchored at pelvic center of mass [0.000, 0.000, 0.000].`);

  return {
    scaleFactor,
    originalSize: size,
    normalizedSize,
    centerOfMass: normalizedCenter
  };
}

/**
 * Automated Unit-Test Suite: Verifies mesh scale invariants on runtime load.
 * 
 * @param {THREE.Object3D} rootObject - Normalized root mesh hierarchy.
 * @param {number} expectedHeight - Expected height invariant (1.8).
 * @param {number} tolerance - Allowable numerical tolerance (default: 0.05).
 * @returns {Object} Test results with pass status and details.
 */
export function verifyMeshScaleInvariants(rootObject, expectedHeight = STANDARD_HUMAN_HEIGHT, tolerance = 0.05) {
  if (!rootObject) {
    return { success: false, reason: 'Null root object' };
  }

  rootObject.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(rootObject);
  const size = new THREE.Vector3();
  box.getSize(size);

  const center = new THREE.Vector3();
  box.getCenter(center);

  const heightDiff = Math.abs(size.y - expectedHeight);
  const isHeightValid = heightDiff <= tolerance;

  // Center of mass near pelvic floor should be within pelvic threshold of [0, 0, 0]
  const distFromOrigin = center.distanceTo(new THREE.Vector3(0, 0, 0));
  const isCenterValid = distFromOrigin <= (tolerance * 2.0);

  const results = {
    success: isHeightValid && isCenterValid,
    height: size.y,
    expectedHeight,
    heightDiff,
    centerOfMass: center,
    distFromOrigin,
    isHeightValid,
    isCenterValid
  };

  if (results.success) {
    console.log(`[BiomechanicalStandards] ✅ INVARIANT TEST PASSED: Height = ${size.y.toFixed(3)}m (Target: ${expectedHeight}m), Pelvic Pivot Offset = ${distFromOrigin.toFixed(3)}m.`);
  } else {
    console.warn(`[BiomechanicalStandards] ⚠️ INVARIANT TEST WARNING: Height = ${size.y.toFixed(3)}m, Pivot Offset = ${distFromOrigin.toFixed(3)}m.`);
  }

  return results;
}
