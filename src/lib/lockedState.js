/**
 * lockedState.js — versioned persistence for "Lock 3D state".
 *
 * `soma_locked_state` is the only user state that outlives a reload. Without a
 * version it is impossible to change the shape safely: an old payload silently
 * feeds `undefined` into the app, and a payload from a newer build can poison
 * an older one. This module owns the schema and its migrations.
 *
 * Pure JavaScript (no React / localStorage) so it can be unit-tested in Node.
 */

export const LOCKED_STATE_KEY = 'soma_locked_state';
export const LOCKED_STATE_VERSION = 2;

export const DEFAULT_LAYER_OPACITIES = Object.freeze({
  body: 0.15,
  skeleton: 1.0,
  cardio: 1.0,
  heart: 1.0,
  nervous: 1.0,
  visceral: 1.0,
  muscular: 1.0,
  muscularInsertions: 1.0,
});

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

const vec3OrNull = (v) =>
  Array.isArray(v) && v.length === 3 && v.every((n) => Number.isFinite(Number(n)))
    ? v.map(Number)
    : null;

/**
 * Normalise any stored payload (version 1 or 2) into the current shape.
 * Returns null when the payload is unusable, so callers can fall back to
 * defaults instead of booting into a half-broken scene.
 *
 * @param {unknown} raw  parsed JSON from localStorage
 * @returns {object|null}
 */
export function migrateLockedState(raw) {
  if (!isPlainObject(raw)) return null;

  const fromVersion = Number(raw.schemaVersion);
  const version = Number.isFinite(fromVersion) ? fromVersion : 1;
  // A payload written by a newer build may contain shapes this build cannot
  // understand. Refuse it rather than guessing.
  if (version > LOCKED_STATE_VERSION) return null;

  const state = { ...raw };

  state.schemaVersion = LOCKED_STATE_VERSION;
  state.isLocked = raw.isLocked !== false;

  state.layers = {
    selectedSystem: 'Head',
    showBody: false,
    showSkeleton: true,
    showCardio: false,
    showHeart: false,
    showNervous: false,
    showVisceral: false,
    showMuscular: false,
    showMuscularInsertions: false,
    ...(isPlainObject(raw.layers) ? raw.layers : {}),
  };

  state.organ = {
    activeOrgan: null,
    highlightedOrgans: [],
    ...(isPlainObject(raw.organ) ? raw.organ : {}),
  };
  if (!Array.isArray(state.organ.highlightedOrgans)) state.organ.highlightedOrgans = [];

  state.materials = {
    layerOpacities: {
      ...DEFAULT_LAYER_OPACITIES,
      ...(isPlainObject(raw.materials?.layerOpacities) ? raw.materials.layerOpacities : {}),
    },
  };

  state.clipping = {
    clipX: 0,
    clipY: 0,
    clipZ: 0,
    clipEnabledX: false,
    clipEnabledY: false,
    clipEnabledZ: false,
    ...(isPlainObject(raw.clipping) ? raw.clipping : {}),
  };

  state.heart = {
    heartbeatActive: false,
    heartbeatBpm: 72,
    enableArrhythmia: 'none',
    bloodFlowEnabled: false,
    ...(isPlainObject(raw.heart) ? raw.heart : {}),
  };

  if (isPlainObject(raw.camera)) {
    state.camera = {
      position: vec3OrNull(raw.camera.position),
      target: vec3OrNull(raw.camera.target),
      zoom: Number.isFinite(Number(raw.camera.zoom)) && Number(raw.camera.zoom) > 0
        ? Number(raw.camera.zoom)
        : 1,
    };
  } else {
    state.camera = null;
  }

  return state;
}

/** Build the object written back to localStorage. */
export function createLockedStateSnapshot(fields) {
  return {
    ...fields,
    schemaVersion: LOCKED_STATE_VERSION,
    isLocked: true,
    timestamp: Date.now(),
  };
}
