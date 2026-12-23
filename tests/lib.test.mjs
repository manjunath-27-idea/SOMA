import test from 'node:test';
import assert from 'node:assert/strict';
import { isHeartMeshName, HEART_MESH_KEYWORDS } from '../src/lib/anatomyRegions.js';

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
