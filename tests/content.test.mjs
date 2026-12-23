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
import { hydrateAtlasRecords } from '../src/lib/atlasRecords.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const atlasIndex = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/atlas/index.json'), 'utf8'));

function loadLayer(layer) {
  const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/atlas', layer + '.json'), 'utf8'));
  return { ...data, records: hydrateAtlasRecords(data.records) };
}

test('atlas content covers every layer and reports honest coverage', () => {
  assert.deepEqual(Object.keys(atlasIndex.layers), ATLAS_LAYERS);
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/mesh_manifest.json'), 'utf8'));
  let total = 0;
  for (const layer of ATLAS_LAYERS) {
    const data = loadLayer(layer);
    assert.equal(data.layer, layer);
    assert.equal(Object.keys(data.records).length, manifest.layers[layer].meshes);
    assert.equal(Object.keys(data.records).length, atlasIndex.layers[layer].count);
    total += atlasIndex.layers[layer].count;
  }
  assert.equal(total, atlasIndex.total);
  assert.equal(atlasIndex.total, 3710);
  // Records without a mesh (or owned by another layer's GLB) are dropped by
  // the build, and every surviving record carries the canonical key compiled
  // for it.
  const layerById = new Map(manifest.meshes.map((m) => [m.id, m.layer]));
  const canonicalById = new Map(manifest.meshes.map((m) => [m.id, m.canonical]));
  for (const layer of ATLAS_LAYERS) {
    for (const [id, record] of Object.entries(loadLayer(layer).records)) {
      assert.equal(canonicalById.has(id), true, `${layer}:${id} has no mesh`);
      assert.equal(layerById.get(id), layer, `${layer}:${id} belongs to another layer`);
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
  const duplicateHeartMesh = "Inferior vein of left ventricle (//Posterior '')";
  let heartCurated = 0;
  for (const record of Object.values(heart.records)) {
    if (record.id === duplicateHeartMesh) {
      // Malformed duplicate mesh from Heart.glb: the duplicate overlay entry
      // was removed, so it must stay pending instead of repeating prose.
      assert.equal(record.contentStatus, 'pending', record.id);
      assert.equal(record.description, undefined);
      continue;
    }
    assert.equal(record.contentStatus, 'curated', record.id);
    assert.equal(record.review, 'editorial-draft', record.id);
    for (const field of ['description', 'function', 'clinical']) {
      assert.ok(record[field] && record[field].length > 40, `${record.id}.${field}`);
    }
    heartCurated++;
  }
  assert.equal(heartCurated, 29);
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

test('atlas JSON stores each prose value once and refs resolve', () => {
  const fields = ['description', 'function', 'clinical'];
  const compiledSeen = new Map();
  for (const layer of ATLAS_LAYERS) {
    const sources = [
      ['content/atlas', path.join(ROOT, 'content/atlas', layer + '.json'), false],
      ['public/atlas', path.join(ROOT, 'public/atlas', layer + '.json'), true],
    ];
    for (const [label, file, compiled] of sources) {
      const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
      const records = compiled ? raw.records : raw;
      for (const field of fields) {
        const seen = new Map();
        for (const [id, record] of Object.entries(records)) {
          const value = record[field];
          if (typeof value === 'string' && value.trim()) {
            assert.ok(!seen.has(value), `${label}/${layer}:${id}.${field} duplicates ${seen.get(value)}`);
            seen.set(value, id);
            if (compiled) {
              const key = field + '\u0000' + value;
              assert.ok(!compiledSeen.has(key), `${layer}:${id}.${field} duplicates ${compiledSeen.get(key)}`);
              compiledSeen.set(key, `${layer}:${id}`);
            }
          }
          const ref = record[field + 'Ref'];
          if (ref !== undefined) {
            assert.equal(typeof ref, 'string', `${label}/${layer}:${id}.${field}Ref`);
            assert.notEqual(ref, id, `${label}/${layer}:${id}.${field}Ref points to itself`);
            const target = records[ref];
            assert.ok(target && typeof target[field] === 'string', `${label}/${layer}:${id}.${field}Ref -> ${ref}`);
          }
        }
      }
    }
  }
  for (const layer of ['heart', 'visceral']) {
    const reviewed = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/reviewed', layer + '.json'), 'utf8'));
    for (const field of fields) {
      const seen = new Map();
      for (const [id, record] of Object.entries(reviewed)) {
        const value = record[field];
        if (typeof value !== 'string' || !value.trim()) continue;
        assert.ok(!seen.has(value), `content/reviewed/${layer}:${id}.${field} duplicates ${seen.get(value)}`);
        seen.set(value, id);
      }
    }
  }
});

test('display names are cleaned of Blender suffixes at build time', () => {
  assert.equal(cleanDisplayName('Right Rectus abdominis muscle.er'), 'Right Rectus abdominis muscle');
  assert.equal(cleanDisplayName('Diaphragm.o5r'), 'Diaphragm');
  assert.equal(cleanDisplayName('Sternocostal head of pectoralis major muscle.e1r'), 'Sternocostal head of pectoralis major muscle');
  assert.equal(cleanDisplayName('Left Tendon sheath - abd. pollicis longus - ext. pollicis brevis.r'), 'Left Tendon sheath - abd. pollicis longus - ext. pollicis brevis');
  assert.equal(cleanDisplayName('Right Accessory Parotid Gland (Insertion)'), 'Right Accessory Parotid Gland');
});
