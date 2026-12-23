import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ATLAS_LAYERS,
  KNOWN_TEMPLATE_PATTERNS,
  cleanDisplayName,
  templateKey,
} from '../tools/build-atlas-content.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const atlasIndex = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/atlas/index.json'), 'utf8'));

function loadLayer(layer) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, 'public/atlas', layer + '.json'), 'utf8'));
}

test('atlas content covers every layer and reports honest coverage', () => {
  assert.deepEqual(Object.keys(atlasIndex.layers), ATLAS_LAYERS);
  let total = 0;
  for (const layer of ATLAS_LAYERS) {
    const data = loadLayer(layer);
    assert.equal(data.layer, layer);
    assert.equal(Object.keys(data.records).length, atlasIndex.layers[layer].count);
    total += atlasIndex.layers[layer].count;
  }
  assert.equal(total, atlasIndex.total);
  assert.equal(atlasIndex.total, 3740);
  // Records without a mesh are dropped by the build, and every surviving
  // record carries the canonical key compiled for it.
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/mesh_manifest.json'), 'utf8'));
  const canonicalById = new Map(manifest.meshes.map((m) => [m.id, m.canonical]));
  for (const layer of ATLAS_LAYERS) {
    for (const [id, record] of Object.entries(loadLayer(layer).records)) {
      assert.equal(canonicalById.has(id), true, `${layer}:${id} has no mesh`);
      assert.equal(record.canonical, canonicalById.get(id), `${layer}:${id} canonical key`);
    }
  }
  // Coverage must be reported explicitly rather than implied by filler text.
  for (const record of Object.values(loadLayer('skeleton').records)) {
    assert.ok(['curated', 'partial', 'pending'].includes(record.contentStatus));
  }
});

test('curated content exists for heart and viscera and is flagged as editorial draft', () => {
  const heart = loadLayer('heart');
  assert.equal(Object.keys(heart.records).length, 30);
  for (const record of Object.values(heart.records)) {
    assert.equal(record.contentStatus, 'curated', record.id);
    assert.equal(record.review, 'editorial-draft', record.id);
    for (const field of ['description', 'function', 'clinical']) {
      assert.ok(record[field] && record[field].length > 40, `${record.id}.${field}`);
    }
  }
  const visceral = loadLayer('visceral');
  for (const id of ['Kidney.l', 'Kidney.r', 'Liver', 'Stomach', 'Trachea', 'Urinary bladder']) {
    assert.equal(visceral.records[id].contentStatus, 'curated', id);
  }
});

test('no template-written boilerplate survives the content build', () => {
  const banned = [
    /contracts to generate mechanical tension/i,
    /is a key component of the visceral system/i,
    /performs specific physiological functions within/i,
    /subject to clinical conditions affecting/i,
    /transmits electrical signals and coordinates bodily actions/i,
    /skeletal muscle structure of the muscular system/i,
    /anatomical bony attachment landmark/i,
    /evaluated for sensory perception, motor control/i,
  ];
  for (const layer of ATLAS_LAYERS) {
    for (const record of Object.values(loadLayer(layer).records)) {
      for (const field of ['description', 'function', 'clinical']) {
        const text = record[field] || '';
        for (const re of banned) {
          assert.ok(!re.test(text), `${layer}:${record.id}.${field} still matches ${re}`);
        }
        for (const re of KNOWN_TEMPLATE_PATTERNS) {
          assert.ok(!re.test(text), `${layer}:${record.id}.${field} template`);
        }
      }
    }
  }
});

test('boilerplate filter is data-driven: side/suffix variants share a template key', () => {
  const a = templateKey(
    'Skeletal muscle structure of the muscular system: Lateral rectus muscle.',
    'Left Lateral rectus muscle'
  );
  const b = templateKey(
    'Skeletal muscle structure of the muscular system: Lateral rectus muscle.r.',
    'Right Lateral rectus muscle.r'
  );
  assert.equal(a, b);
});

test('display names are cleaned of Blender suffixes at build time', () => {
  assert.equal(cleanDisplayName('Right Rectus abdominis muscle.er'), 'Right Rectus abdominis muscle');
  assert.equal(cleanDisplayName('Diaphragm.o5r'), 'Diaphragm');
  assert.equal(cleanDisplayName('Sternocostal head of pectoralis major muscle.e1r'), 'Sternocostal head of pectoralis major muscle');
  assert.equal(cleanDisplayName('Left Tendon sheath - abd. pollicis longus - ext. pollicis brevis.r'), 'Left Tendon sheath - abd. pollicis longus - ext. pollicis brevis');
  assert.equal(cleanDisplayName('Right Accessory Parotid Gland (Insertion)'), 'Right Accessory Parotid Gland');
});
