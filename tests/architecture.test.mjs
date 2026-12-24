import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  normalizeMeshName,
  normalizeRegionName,
  canonicalMeshKey,
  canonicalMeshId,
  parseMeshIdentifier,
  displayMeshName,
  meshNamesMatch,
  systemPrefixOf,
} from '../src/lib/meshName.js';
import {
  migrateLockedState,
  createLockedStateSnapshot,
  LOCKED_STATE_VERSION,
  DEFAULT_LAYER_OPACITIES,
} from '../src/lib/lockedState.js';
import { normalizeScript, scriptFromText, LAYER_KEYS } from '../src/director/script.js';
import { createMeshIndex } from '../src/director/meshIndex.js';
import { simulatorCases } from '../src/clinicalCases.js';
import { findOrganEntry, findOrganRecord, organDisplayName } from '../src/lib/anatomyLookup.js';
import { useAtlasDataStore, ATLAS_LAYERS } from '../src/store/atlasDataStore.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const manifest = JSON.parse(fs.readFileSync(path.join(here, '..', 'public', 'mesh_manifest.json'), 'utf8'));

// Populate the lazily-loaded atlas registry from the compiled layer files so
// lookup tests exercise the same records the browser fetches.
const atlasDir = path.join(here, '..', 'public', 'atlas');
for (const layer of ATLAS_LAYERS) {
  const payload = JSON.parse(fs.readFileSync(path.join(atlasDir, layer + '.json'), 'utf8'));
  useAtlasDataStore.getState().installLayer(layer, payload.records);
}

// Minimal index: script.js only calls resolve() and findMentions().
const stubIndex = {
  resolve: () => ({ ids: [], how: 'none' }),
  findMentions: () => [],
  candidates: () => [],
  noteFor: () => null,
  outline: () => '',
  layersOf: () => [],
};

// ---------------------------------------------------------------- mesh names

test('normalizeMeshName strips system prefixes, sides, helper + duplicate suffixes', () => {
  assert.equal(normalizeMeshName('Heart.Mitral valve.r.001'), 'mitral valve');
  assert.equal(normalizeMeshName('Skeleton.Jaw bone_l'), 'jaw bone');
  assert.equal(normalizeMeshName('Left ventricle.001'), 'left ventricle');
  assert.equal(normalizeMeshName(''), '');
  assert.equal(normalizeMeshName(null), '');
});

test('meshNamesMatch is separator and duplicate-insensitive', () => {
  assert.equal(meshNamesMatch('Left ventricle.001', 'Left Ventricle'), true);
  assert.equal(meshNamesMatch('Heart.Aorta', 'aorta'), true);
  assert.equal(meshNamesMatch('', ''), false);
  assert.equal(meshNamesMatch('Femur', 'Tibia'), false);
});

test('canonicalMeshKey and displayMeshName behave for UI/3D comparison', () => {
  assert.equal(canonicalMeshKey('Left ventricle.001'), 'leftventricle001');
  assert.equal(canonicalMeshKey('Deltoid (acromial part)'), 'deltoidacromialpart');
  assert.equal(displayMeshName('Heart.Aorta'), 'Aorta');
  assert.equal(systemPrefixOf('Cardio.Aorta'), 'cardio');
  assert.equal(systemPrefixOf('Aorta'), '');
});

test('normalizeRegionName is side-insensitive (camera), normalizeMeshName is not (selection)', () => {
  assert.equal(normalizeRegionName('Left femur.l.001'), 'femur');
  assert.equal(normalizeRegionName('right femur'), 'femur');
  // Highlighting must keep the side, or clicking the left femur lights up both.
  assert.equal(normalizeMeshName('Left femur.l.001'), 'left femur');
});

test('parseMeshIdentifier decodes Blender artifacts into side, part and canonical key', () => {
  const frontal = parseMeshIdentifier('Head.Frontal region.l.001', 'body');
  assert.equal(frontal.label, 'Head.Frontal region');
  assert.equal(frontal.side, 'left');
  assert.equal(frontal.duplicate, '001');
  assert.equal(frontal.canonical, 'body:frontal-region:left');

  const insert = parseMeshIdentifier('Rectus abdominis muscle.er', 'muscularInsertions');
  assert.equal(insert.side, 'right');
  assert.equal(insert.part, 'insertion');
  assert.equal(insert.canonical, 'muscularInsertions:rectus-abdominis-muscle:right:insertion');

  const origin = parseMeshIdentifier('Sternocostal head of pectoralis major muscle.e1r', 'muscularInsertions');
  assert.equal(origin.part, 'insertion');
  assert.equal(origin.partIndex, '1');
  assert.equal(origin.side, 'right');

  const labelled = parseMeshIdentifier('Left atrium', 'heart');
  assert.equal(labelled.label, 'Left atrium');
  assert.equal(labelled.side, 'left');
  assert.equal(labelled.canonical, 'heart:atrium:left');

  const messy = parseMeshIdentifier(' Posterior transverse collateral sulcus.l', 'nervous');
  assert.equal(messy.label, 'Posterior transverse collateral sulcus');
  assert.equal(messy.canonical, 'nervous:posterior-transverse-collateral-sulcus:left');
});

test('canonicalMeshId is unique across the manifest and uses build-compiled keys', () => {
  const canonical = manifest.meshes.map((m) => m.canonical);
  assert.ok(canonical.every(Boolean), 'every manifest mesh has a canonical key');
  assert.equal(new Set(canonical).size, manifest.total);
  for (const m of manifest.meshes) {
    if (m.layer === 'muscularInsertions') {
      assert.equal(m.part === 'origin' || m.part === 'insertion', true, m.id);
      assert.notEqual(m.side, 'midline', `${m.id} side decoded from .or/.er/.ol/.el`);
    }
    const base = canonicalMeshId(m.id, m.layer);
    assert.ok(
      m.canonical === base || m.canonical === `${base}-2`,
      `${m.id}: ${m.canonical} vs ${base}`,
    );
  }
  assert.equal(manifest.meshes.filter((m) => m.mirrorX).length, 263);
});

// ---------------------------------------------------------------- atlas contract

test('every clinical simulator target is a real mesh', () => {
  const ids = new Set(manifest.meshes.map((m) => m.id));
  const lower = new Set(manifest.meshes.map((m) => m.id.toLowerCase()));
  for (const c of simulatorCases) {
    assert.ok(c.targetLabel, `${c.id} has a human-readable target label`);
    assert.ok(
      ids.has(c.targetNode) || lower.has(c.targetNode.toLowerCase()),
      `${c.id} targetNode "${c.targetNode}" is not in mesh_manifest.json (re-run npm run manifest after a GLB re-export)`,
    );
  }
});

test('anatomy lookup covers all layers and resolves canonical keys', () => {
  assert.equal(findOrganRecord('Kidney.r')?.name, 'Right Kidney');
  assert.equal(findOrganRecord('Kidney.r.001')?.name, 'Right Kidney');
  assert.ok(findOrganRecord('Long head of biceps femoris.r'), 'muscular record');
  assert.ok(findOrganRecord('Head.Frontal region.l.001'), 'body record');
  assert.equal(
    findOrganRecord('Head.Frontal region.l.001')?.name,
    findOrganRecord('Head.Frontal region.l')?.name,
    'canonical identity ignores the Blender duplicate suffix',
  );
  assert.equal(findOrganRecord('definitely not a structure'), null);
  assert.equal(organDisplayName('Unmapped structure.001'), 'Unmapped structure');
});

test('every compiled atlas record is a real mesh (non-mesh records dropped at build)', () => {
  const manifestIds = new Set(manifest.meshes.map((m) => m.id));
  const datasets = ATLAS_LAYERS.map((layer) => [
    layer,
    useAtlasDataStore.getState().layers[layer],
  ]);

  const index = createMeshIndex(manifest);
  const misses = [];
  for (const [layer, data] of datasets) {
    assert.ok(data && Object.keys(data).length > 0, `${layer} is populated`);
    for (const key of Object.keys(data)) {
      assert.ok(manifestIds.has(key), `${layer}: ${key} is not a mesh in the manifest`);
      assert.ok(data[key].canonical, `${layer}: ${key} has a canonical key`);
      if (!index.resolve(data[key].canonical).ids.includes(key)) misses.push(`${layer}: ${key}`);
    }
  }
  assert.deepEqual(misses, [], `records with no matching mesh:\n${misses.slice(0, 20).join('\n')}`);
});

test('mesh index exposes build-flagged X-mirror meshes instead of runtime name regexes', () => {
  const index = createMeshIndex(manifest);
  assert.equal(index.mirrorXIds.size, 263);
  assert.equal(index.mirrorXIds.has('Procerus muscle.ol'), true);
  assert.equal(index.mirrorXIds.has('Rectus abdominis muscle.or'), false);
  assert.equal(index.mirrorXIds.has('Rectus abdominis muscle.l'), false);
});

// ---------------------------------------------------------------- Director layers

test('normalizeScript keeps EVERY atlas layer, including muscular + insertions', () => {
  for (const layer of LAYER_KEYS) {
    const { script, warnings } = normalizeScript(
      { beats: [{ say: 'Show the structure.', isolate: layer, layers: { [layer]: 1 } }] },
      stubIndex,
    );
    assert.equal(script.beats.length, 1, `beat for ${layer}`);
    assert.equal(script.beats[0].isolate, layer, `isolate ${layer}`);
    assert.equal(script.beats[0].layers?.[layer], 1, `layers.${layer}`);
    assert.deepEqual(warnings, [], `no warnings for ${layer}`);
  }
});

test('normalizeScript accepts everyday layer synonyms', () => {
  const synonyms = {
    skin: 'body',
    muscles: 'muscular',
    muscle: 'muscular',
    'muscular insertions': 'muscularInsertions',
    vessels: 'cardio',
    bones: 'skeleton',
    organs: 'visceral',
    nerves: 'nervous',
    cardiac: 'heart',
  };
  for (const [spoken, canonical] of Object.entries(synonyms)) {
    const { script } = normalizeScript(
      { beats: [{ say: 'Show it.', isolate: spoken, layers: { [spoken]: 1 } }] },
      stubIndex,
    );
    assert.equal(script.beats[0].isolate, canonical, `isolate "${spoken}"`);
    assert.equal(script.beats[0].layers?.[canonical], 1, `layers "${spoken}"`);
  }
});

test('normalizeScript drops unknown layers without throwing', () => {
  const { script } = normalizeScript(
    { beats: [{ say: 'Show it.', isolate: 'bogus', layers: { bogus: 1 } }] },
    stubIndex,
  );
  assert.equal(script.beats[0].isolate, null);
  assert.deepEqual(script.beats[0].layers, {});
});

test('scriptFromText works before the mesh manifest has loaded', () => {
  const script = scriptFromText('The heart pumps blood through the body.', null);
  assert.equal(script.beats.length, 1);
  assert.deepEqual(script.beats[0].focusIds, []);
  assert.equal(script.source, 'auto');
});

// ---------------------------------------------------------------- persistence

test('migrateLockedState upgrades a legacy v1 payload and fills defaults', () => {
  const old = {
    isLocked: true,
    layers: { showHeart: true, selectedSystem: 'Heart' },
    organ: { activeOrgan: 'Left ventricle', highlightedOrgans: ['Aorta'] },
    materials: { layerOpacities: { body: 0.3 } },
    clipping: { clipY: 0.4, clipEnabledY: true },
    heart: { heartbeatActive: true, heartbeatBpm: 96, bloodFlowEnabled: true },
    nervousSubsystems: { brain: false },
    visceralSubsystems: { digestive: false },
    showLayerExplosion: true,
    camera: { position: [1, 2, 3], target: [0, 0, 0], zoom: 1.5 },
  };

  const next = migrateLockedState(old);
  assert.equal(next.schemaVersion, LOCKED_STATE_VERSION);
  assert.equal(next.isLocked, true);

  // Preserved values
  assert.equal(next.layers.showHeart, true);
  assert.equal(next.layers.selectedSystem, 'Heart');
  assert.equal(next.organ.activeOrgan, 'Left ventricle');
  assert.deepEqual(next.organ.highlightedOrgans, ['Aorta']);
  assert.equal(next.materials.layerOpacities.body, 0.3);
  assert.equal(next.clipping.clipY, 0.4);
  assert.equal(next.clipping.clipEnabledY, true);
  assert.equal(next.heart.heartbeatBpm, 96);
  assert.equal(next.heart.bloodFlowEnabled, true);
  assert.equal(next.nervousSubsystems.brain, false);
  assert.equal(next.visceralSubsystems.digestive, false);
  assert.equal(next.showLayerExplosion, true);
  assert.deepEqual(next.camera.position, [1, 2, 3]);
  assert.equal(next.camera.zoom, 1.5);

  // Filled defaults
  assert.equal(next.layers.showSkeleton, true);
  assert.equal(next.materials.layerOpacities.skeleton, DEFAULT_LAYER_OPACITIES.skeleton);
  assert.equal(next.clipping.clipX, 0);
  assert.equal(next.heart.enableArrhythmia, 'none');
  assert.equal(next.heart.bloodFlowEnabled, true);
});

test('migrateLockedState rejects garbage and future schemas', () => {
  assert.equal(migrateLockedState(null), null);
  assert.equal(migrateLockedState('nope'), null);
  assert.equal(migrateLockedState([]), null);
  assert.equal(migrateLockedState({ schemaVersion: LOCKED_STATE_VERSION + 1 }), null);
});

test('createLockedStateSnapshot stamps the current schema version', () => {
  const snapshot = createLockedStateSnapshot({ layers: { showBody: true } });
  assert.equal(snapshot.schemaVersion, LOCKED_STATE_VERSION);
  assert.equal(snapshot.isLocked, true);
  assert.equal(typeof snapshot.timestamp, 'number');
  assert.equal(snapshot.layers.showBody, true);
});

test('migrated state is safe to read like App.jsx reads it', () => {
  const next = migrateLockedState({ schemaVersion: 2 });
  // These are the exact access paths App.jsx uses on boot.
  assert.equal(next?.organ?.activeOrgan, null);
  assert.deepEqual(next?.organ?.highlightedOrgans, []);
  assert.equal(next?.layers?.showSkeleton, true);
  assert.equal(next?.materials?.layerOpacities?.body, DEFAULT_LAYER_OPACITIES.body);
  assert.equal(next?.clipping?.clipX, 0);
  assert.equal(next?.heart?.enableArrhythmia, 'none');
  assert.equal(next?.heart?.bloodFlowEnabled, false);
  assert.equal(next?.camera, null);
});

test('atlas store resolves findOrganEntry across all 8 lazily-loaded layers', () => {
  const expectedLayers = ['body', 'skeleton', 'cardio', 'heart', 'nervous', 'visceral', 'muscular', 'muscularInsertions'];
  assert.deepEqual(ATLAS_LAYERS, expectedLayers);
  for (const layer of expectedLayers) {
    const keys = Object.keys(useAtlasDataStore.getState().layers[layer]);
    assert.ok(keys.length > 0, `${layer} dataset is non-empty`);
    const entry = findOrganEntry(keys[0]);
    assert.ok(entry?.record, `findOrganEntry resolves ${layer}:${keys[0]}`);
  }
});

test('atlas store dedupes loadLayer fetches per layer', async () => {
  const { useAtlasDataStore: store, resetAtlasDataForTests, setAtlasBaseUrl } = await import('../src/store/atlasDataStore.js');
  resetAtlasDataForTests();
  let fetches = 0;
  const originalFetch = globalThis.fetch;
  setAtlasBaseUrl('/');
  globalThis.fetch = async (url) => {
    fetches++;
    const payload = { layer: 'heart', version: 1, records: { 'Left atrium': { id: 'Left atrium', name: 'Left atrium' } } };
    return { ok: true, status: 200, json: async () => payload, url };
  };
  try {
    const [a, b] = await Promise.all([store.getState().loadLayer('heart'), store.getState().loadLayer('heart')]);
    assert.equal(fetches, 1);
    assert.equal(a?.['Left atrium']?.name, 'Left atrium');
    assert.equal(b?.['Left atrium']?.name, 'Left atrium');
    assert.equal(findOrganRecord('Left atrium')?.name, 'Left atrium');
  } finally {
    globalThis.fetch = originalFetch;
    resetAtlasDataForTests();
    for (const layer of ATLAS_LAYERS) {
      const payload = JSON.parse(fs.readFileSync(path.join(atlasDir, layer + '.json'), 'utf8'));
      useAtlasDataStore.getState().installLayer(layer, payload.records);
    }
  }
});

test('atlas store dedupes hover updates so pointer moves do not spam subscribers', async () => {
  const { useAtlasStore } = await import('../src/store/atlasStore.js');
  const seen = [];
  const unsubscribe = useAtlasStore.subscribe((state) => seen.push(state.hoveredOrgan));
  useAtlasStore.getState().setHoveredOrgan('Heart');
  useAtlasStore.getState().setHoveredOrgan('Heart');
  useAtlasStore.getState().clearHoveredOrgan();
  useAtlasStore.getState().clearHoveredOrgan();
  unsubscribe();
  assert.deepEqual(seen, ['Heart', null]);
});
