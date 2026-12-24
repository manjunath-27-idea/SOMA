import test from 'node:test';
import assert from 'node:assert/strict';
import { isHeartMeshName, HEART_MESH_KEYWORDS } from '../src/lib/anatomyRegions.js';
import { meshNamesMatch, regionNamesMatch } from '../src/lib/meshName.js';
import {
  BLOOD_FLOW_KINDS,
  BLOOD_FLOW_CELL_RADIUS,
  BLOOD_FLOW_MAX_LATERAL_CHAMBER,
  classifyBloodFlow,
  getHeartChamberKind,
  isBloodFlowHost,
  prepareBloodFlowLayer,
  sampleBloodFlowActor,
} from '../src/lib/bloodFlow.js';
import { getEffectiveHeartBpm } from '../src/lib/heartbeat.js';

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

test('blood flow classifies heart chambers and vessels strictly inside hosts', () => {
  assert.equal(getHeartChamberKind('Right atrium'), BLOOD_FLOW_KINDS.DEOXYGENATED);
  assert.equal(getHeartChamberKind('Left ventricle'), BLOOD_FLOW_KINDS.OXYGENATED);
  assert.deepEqual(classifyBloodFlow('heart', 'Right ventricle', 'Heart_Muscle'), {
    kind: BLOOD_FLOW_KINDS.DEOXYGENATED,
    chamber: true,
  });

  // Heart tubes: coronaries are oxygenated; pulmonary trunk and cardiac veins deoxygenated.
  assert.equal(classifyBloodFlow('heart', 'Right coronary artery', 'Heart_Artery')?.kind, BLOOD_FLOW_KINDS.OXYGENATED);
  assert.equal(classifyBloodFlow('heart', 'Coronary sinus', 'Heart_Vein')?.kind, BLOOD_FLOW_KINDS.DEOXYGENATED);
  assert.equal(classifyBloodFlow('heart', 'Pulmonary trunk', 'Heart_Pulmonary')?.kind, BLOOD_FLOW_KINDS.DEOXYGENATED);
  // Valves / leaflets / muscles never host blood flow.
  assert.equal(classifyBloodFlow('heart', 'Inferior leaflet of right atrioventricular valve', 'Heart_Muscle'), null);
  assert.equal(classifyBloodFlow('heart', 'Papillary muscle', 'Heart_Muscle'), null);

  // Systemic cardiovascular network.
  assert.equal(classifyBloodFlow('cardio', 'Ascending aorta', 'Artery_Color')?.kind, BLOOD_FLOW_KINDS.OXYGENATED);
  assert.equal(classifyBloodFlow('cardio', 'Superior vena cava', 'Vein_Color')?.kind, BLOOD_FLOW_KINDS.DEOXYGENATED);
  assert.equal(classifyBloodFlow('cardio', 'Pulmonary artery', 'Artery_Color')?.kind, BLOOD_FLOW_KINDS.DEOXYGENATED);
  assert.equal(classifyBloodFlow('cardio', 'Pulmonary vein', 'Vein_Color')?.kind, BLOOD_FLOW_KINDS.OXYGENATED);
  // Malformed names fall back to material classification.
  assert.equal(classifyBloodFlow('cardio', '????????', 'Vein_Color')?.kind, BLOOD_FLOW_KINDS.DEOXYGENATED);
  assert.equal(classifyBloodFlow('cardio', '?x.r', 'Artery_Color')?.kind, BLOOD_FLOW_KINDS.OXYGENATED);

  // Non-host layers never render cells, even when a mesh name mentions vessels.
  for (const layer of ['body', 'skeleton', 'nervous', 'visceral', 'muscular', 'unknown']) {
    assert.equal(isBloodFlowHost(layer, 'Coronary artery', 'Artery_Color'), false, layer);
  }
});

test('blood flow actor sampling stays on lane, inside radius and loops closed lanes', () => {
  const laneOpen = {
    kind: BLOOD_FLOW_KINDS.OXYGENATED,
    closed: false,
    points: [0, 0, 0, 0.02, 0, 0],
    radii: [0.001, 0.001],
    cells: 4,
  };
  const laneClosed = {
    kind: BLOOD_FLOW_KINDS.DEOXYGENATED,
    closed: true,
    chamber: true,
    points: [0, 0, 0, 0.01, 0, 0, 0.01, 0, 0.01, 0, 0, 0.01],
    radii: [0.004],
    cells: 6,
  };
  const prepared = prepareBloodFlowLayer({
    layers: {
      heart: { lanes: [laneClosed] },
      cardio: { lanes: [laneOpen] },
    },
  });
  assert.equal(prepared.lanes.length, 2);
  assert.equal(prepared.lanes[0].layer, 'heart');
  assert.equal(prepared.lanes[1].layer, 'cardio');
  assert.equal(prepared.oxygenated.length, 4);
  assert.equal(prepared.deoxygenated.length, 6);

  const out = {};
  for (const actor of prepared.oxygenated) {
    assert.equal(actor.layer, 'cardio');
    assert.ok(actor.speed * 0.02 >= 0.5 && actor.speed * 0.02 <= 0.9);
    assert.ok(actor.lateral >= 0.04 && actor.lateral <= 0.22);
    for (const t of [0, 0.37, 5.2]) {
      sampleBloodFlowActor(actor, prepared.lanes, t, out);
      const distFromAxis = Math.hypot(out.y, out.z);
      assert.ok(distFromAxis <= 0.001 * 0.22 + 1e-9);
      assert.ok(out.x >= -1e-6 && out.x <= 0.02 + 1e-6);
      assert.ok(out.scale <= 0.001 * 0.46 + 1e-9);
      assert.ok(out.scale <= BLOOD_FLOW_CELL_RADIUS * 1.16 + 1e-9);
      assert.ok(Math.abs(Math.hypot(out.tx, out.ty, out.tz) - 1) < 1e-6);
    }
  }

  for (const actor of prepared.deoxygenated) {
    assert.equal(actor.layer, 'heart');
    assert.ok(actor.speed >= 0.22 && actor.speed <= 0.40);
    assert.ok(actor.lateral >= 0.03 && actor.lateral <= BLOOD_FLOW_MAX_LATERAL_CHAMBER);
    sampleBloodFlowActor(actor, prepared.lanes, 0, out);
    const x0 = out.x; const y0 = out.y; const z0 = out.z;
    const period = 1 / actor.speed;
    sampleBloodFlowActor(actor, prepared.lanes, period, out);
    assert.ok(Math.abs(out.x - x0) < 1e-5);
    assert.ok(Math.abs(out.y - y0) < 1e-5);
    assert.ok(Math.abs(out.z - z0) < 1e-5);
  }
});

test('effective heart BPM applies arrhythmia overrides consistently', () => {
  assert.equal(getEffectiveHeartBpm(72, 'none'), 72);
  assert.equal(getEffectiveHeartBpm(72, 'tachycardia'), 130);
  assert.equal(getEffectiveHeartBpm(150, 'tachycardia'), 150);
  assert.equal(getEffectiveHeartBpm(72, 'bradycardia'), 45);
  assert.equal(getEffectiveHeartBpm(38, 'bradycardia'), 38);
  assert.equal(getEffectiveHeartBpm(72, 'v-fib'), 72);
  assert.equal(getEffectiveHeartBpm('bad', 'none'), 72);
});

test('generated blood_flow.json lanes are compact, valid and layer-scoped', async () => {
  const fs = await import('node:fs');
  const doc = JSON.parse(fs.readFileSync(new URL('../public/blood_flow.json', import.meta.url), 'utf8'));
  assert.equal(doc.version, 1);
  assert.ok(doc.cellRadius > 0);
  assert.deepEqual(Object.keys(doc.layers).sort(), ['cardio', 'heart']);
  let chambers = 0;
  for (const [layer, data] of Object.entries(doc.layers)) {
    assert.ok(data.lanes.length > 0, layer);
    for (const lane of data.lanes) {
      assert.ok(lane.kind === BLOOD_FLOW_KINDS.OXYGENATED || lane.kind === BLOOD_FLOW_KINDS.DEOXYGENATED);
      assert.ok(lane.points.length >= 6 && lane.points.length % 3 === 0);
      assert.equal(lane.radii.length, lane.points.length / 3);
      assert.ok(lane.points.every(Number.isFinite));
      assert.ok(lane.radii.every((r) => Number.isFinite(r) && r > 0));
      assert.ok(Number.isInteger(lane.cells) && lane.cells >= 2 && lane.cells <= 64);
      assert.equal(lane.closed, false, 'generated lanes are open streams');
      if (layer === 'cardio') assert.ok(!lane.chamber);
      if (lane.chamber) chambers++;
    }
  }
  assert.ok(chambers >= 4, 'heart chambers have flow lanes');
  assert.equal(doc.layers.cardio.lanes.every((l) => !l.closed && !l.chamber), true);
});
