import test from 'node:test';
import assert from 'node:assert/strict';
import { isHeartMeshName, HEART_MESH_KEYWORDS } from '../src/lib/anatomyRegions.js';
import { meshNamesMatch, regionNamesMatch } from '../src/lib/meshName.js';

test('isHeartMeshName matches heart structures and ignores unrelated regions', () => {
  for (const name of [
    'Heart',
    'Heart.Mitral valve.r',
    'Left atrium',
    'Right.ventricle',
    'Coronary artery',
    'Cardiac septum',
    'Tricuspid valve leaflet',
    'Chordae tendineae',
    'Trabeculae carneae',
    'Marginal artery',
  ]) {
    assert.equal(isHeartMeshName(name), true, name);
  }

  for (const name of ['Femur.l', 'Skeleton.Skull', 'Lung', 'Liver', 'Aorta', 'Nervous.Brain', '']) {
    assert.equal(isHeartMeshName(name), false, name);
  }

  assert.equal(isHeartMeshName(null), false);
  assert.equal(isHeartMeshName(undefined), false);
  assert.ok(HEART_MESH_KEYWORDS.includes('ventricle'));
});

test('meshNamesMatch matches the old Model.jsx shareParentRegion behaviour', () => {
  assert.equal(meshNamesMatch('Heart.Mitral valve.r.001', 'mitral valve r'), true);
  // Quirk preserved from normalizeMeshName: suffix markers are stripped before comparing.
  assert.equal(meshNamesMatch('Femur.l', 'Femur.r'), true);
  // ...but spelled-out side words are not part of the shared normalized key.
  assert.equal(meshNamesMatch('Left femur', 'Right femur'), false);
  assert.equal(meshNamesMatch('Femur.l', 'Tibia.l'), false);
  assert.equal(meshNamesMatch('', 'Femur.l'), false);
  assert.equal(meshNamesMatch('Femur.l', null), false);
});

test('regionNamesMatch compares side-insensitive region names', () => {
  assert.equal(regionNamesMatch('Left atrium', 'Right atrium'), true);
  assert.equal(regionNamesMatch('Head.Frontal region.l', 'Frontal region'), true);
  assert.equal(regionNamesMatch('Femur.l', 'Tibia.l'), false);
  assert.equal(regionNamesMatch('', 'Femur.l'), false);
  assert.equal(regionNamesMatch('Femur.l', null), false);
});
