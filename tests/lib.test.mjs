import test from 'node:test';
import assert from 'node:assert/strict';
import { isHeartMeshName, HEART_MESH_KEYWORDS } from '../src/lib/anatomyRegions.js';
import { meshNamesMatch, regionNamesMatch } from '../src/lib/meshName.js';
import {
  BLOOD_FLOW_KINDS,
  BLOOD_FLOW_CELL_RADIUS,
  BLOOD_FLOW_END_FADE,
  BLOOD_FLOW_MAX_LATERAL_CHAMBER,
  BLOOD_FLOW_WBC_SIZE_FACTOR,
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
  // All intrapulmonary arteries are deoxygenated and all lung veins oxygenated,
  // even though their GLB material is "Vein_Color" for both trees.
  assert.equal(classifyBloodFlow('cardio', 'Superior lobar artery of right lung', 'Vein_Color')?.kind, BLOOD_FLOW_KINDS.DEOXYGENATED);
  assert.equal(classifyBloodFlow('cardio', 'Apical segmental artery of left lung', 'Vein_Color')?.kind, BLOOD_FLOW_KINDS.DEOXYGENATED);
  assert.equal(classifyBloodFlow('cardio', 'Medial vein of right lung', 'Vein_Color')?.kind, BLOOD_FLOW_KINDS.OXYGENATED);
  assert.equal(classifyBloodFlow('cardio', 'Lingular vein of left lung', 'Vein_Color')?.kind, BLOOD_FLOW_KINDS.OXYGENATED);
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

test('blood flow fades open-lane ends and prepares sparse larger white blood cells', () => {
  const prepared = prepareBloodFlowLayer({
    layers: {
      cardio: {
        lanes: [{
          kind: BLOOD_FLOW_KINDS.OXYGENATED,
          closed: false,
          points: [0, 0, 0, 0.02, 0, 0],
          radii: [0.004, 0.004],
          cells: 64,
        }],
      },
    },
  });
  assert.ok(prepared.white.length >= 1, 'a 64-cell lane emits at least one WBC');
  for (const actor of prepared.white) {
    assert.equal(actor.layer, 'cardio');
    assert.ok(actor.size >= BLOOD_FLOW_CELL_RADIUS * BLOOD_FLOW_WBC_SIZE_FACTOR * 0.9 - 1e-9);
  }

  const out = {};
  const lane = prepared.lanes[0];
  const actor = prepared.oxygenated[0];
  sampleBloodFlowActor({ ...actor, start: 0, speed: 0 }, [lane], 0, out);
  assert.equal(out.fade, 0, 'cell is invisible exactly at the open inlet');
  sampleBloodFlowActor({ ...actor, start: BLOOD_FLOW_END_FADE * 0.5, speed: 0 }, [lane], 0, out);
  assert.ok(out.fade > 0 && out.fade < 1, 'cell ramps in over the end fade zone');
  sampleBloodFlowActor({ ...actor, start: 0.5, speed: 0 }, [lane], 0, out);
  assert.equal(out.fade, 1, 'cell is fully visible in the lane interior');
  sampleBloodFlowActor({ ...actor, start: 1 - BLOOD_FLOW_END_FADE * 0.5, speed: 0 }, [lane], 0, out);
  assert.ok(out.fade > 0 && out.fade < 1, 'cell ramps out over the outlet fade zone');
  sampleBloodFlowActor({ ...actor, start: 1, speed: 0 }, [lane], 0, out);
  assert.equal(out.fade, 0, 'cell is invisible at the open outlet (wraps to inlet)');
});

test('pulmonary loop lanes oxygenate cells along the lung capillary segment', () => {
  const prepared = prepareBloodFlowLayer({
    layers: {
      cardio: {
        lanes: [
          {
            kind: BLOOD_FLOW_KINDS.DEOXYGENATED,
            closed: false,
            points: [0, 0, 0, 0.05, 0, 0, 0.1, 0, 0],
            radii: [0.002, 0.001, 0.002],
            cells: 8,
            convertStart: 0.4,
            convertEnd: 0.6,
          },
          {
            kind: BLOOD_FLOW_KINDS.DEOXYGENATED,
            closed: false,
            points: [0, 0, 0, 0.05, 0, 0],
            radii: [0.002, 0.002],
            cells: 4,
          },
        ],
      },
    },
  });
  const loop = prepared.lanes[0];
  assert.ok(loop.convertEnd > loop.convertStart);
  const actor = prepared.deoxygenated.find((a) => a.lane === 0);
  assert.equal(actor.convert, true);
  const sampled = { ...actor, speed: 0 };
  const out = {};
  sampleBloodFlowActor({ ...sampled, start: 0.2 }, prepared.lanes, 0, out);
  assert.equal(out.oxygenation, 0, 'still deoxygenated in the pulmonary artery');
  sampleBloodFlowActor({ ...sampled, start: 0.5 }, prepared.lanes, 0, out);
  assert.ok(out.oxygenation > 0 && out.oxygenation < 1, 'converting inside the lung capillary');
  sampleBloodFlowActor({ ...sampled, start: 0.8 }, prepared.lanes, 0, out);
  assert.equal(out.oxygenation, 1, 'oxygenated on the venous return');

  const plain = prepared.deoxygenated.find((a) => a.lane === 1);
  assert.equal(plain.convert, false);
  sampleBloodFlowActor({ ...plain, start: 0.5, speed: 0 }, prepared.lanes, 0, out);
  assert.equal(out.oxygenation, 0);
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

  // Flow direction is oriented relative to the heart: cardiac and systemic
  // arteries run outward, veins run inward. Pulmonary vessels are the
  // physiological exception (pulmonary arteries carry deoxygenated blood out,
  // pulmonary veins carry oxygenated blood in).
  const chamberLanes = doc.layers.heart.lanes.filter((l) => l.chamber);
  const center = [0, 0, 0];
  let centerCount = 0;
  for (const lane of chamberLanes) {
    for (let i = 0; i < lane.points.length; i += 3) {
      center[0] += lane.points[i];
      center[1] += lane.points[i + 1];
      center[2] += lane.points[i + 2];
      centerCount++;
    }
  }
  for (let k = 0; k < 3; k++) center[k] /= centerCount;
  const isOutward = (lane) => {
    const p = lane.points;
    const end = p.length - 3;
    const d0 = Math.hypot(p[0] - center[0], p[1] - center[1], p[2] - center[2]);
    const d1 = Math.hypot(p[end] - center[0], p[end + 1] - center[1], p[end + 2] - center[2]);
    return d1 >= d0;
  };
  const heartVessels = doc.layers.heart.lanes.filter((l) => !l.chamber);
  const heartOxy = heartVessels.filter((l) => l.kind === BLOOD_FLOW_KINDS.OXYGENATED);
  const heartDeoxy = heartVessels.filter((l) => l.kind === BLOOD_FLOW_KINDS.DEOXYGENATED);
  assert.ok(heartOxy.length > 0 && heartOxy.every(isOutward), 'heart coronary arteries flow outward');
  assert.ok(
    heartDeoxy.filter((l) => !isOutward(l)).length >= heartDeoxy.length * 0.9,
    'heart cardiac veins return inward (pulmonary trunk is the only outward deoxygenated vessel)',
  );
  const cardioLanes = doc.layers.cardio.lanes;

  // Pulmonary arteries and veins are spliced into heart -> lung -> heart loops
  // that convert deoxygenated cells to oxygenated cells in the lung capillaries.
  const convertingLanes = cardioLanes.filter((l) => l.convertEnd !== undefined);
  assert.ok(convertingLanes.length >= 80, 'pulmonary conversion loops exist for both lungs');
  let lungSides = new Set();
  let loopActorCount = 0;
  for (const lane of convertingLanes) {
    assert.equal(lane.kind, BLOOD_FLOW_KINDS.DEOXYGENATED, 'pulmonary loops start deoxygenated');
    assert.ok(lane.convertStart >= 0 && lane.convertEnd <= 1 && lane.convertEnd > lane.convertStart);
    assert.ok(lane.points.length >= 9, 'loop includes artery + capillary + vein');
    let far = null;
    let farDist = -1;
    for (let i = 0; i < lane.points.length; i += 3) {
      const x = lane.points[i]; const y = lane.points[i + 1]; const z = lane.points[i + 2];
      const dist = Math.hypot(x - center[0], y - center[1], z - center[2]);
      if (dist > farDist) { farDist = dist; far = [x, y, z]; }
    }
    assert.ok(farDist > 0.065, 'loop reaches away from the heart');
    assert.ok(
      Math.abs(far[0]) >= 0.02 && far[1] >= 1.17 && far[1] <= 1.43 && far[2] >= -0.09 && far[2] <= 0.11,
      'farthest point of the loop lies in the lung parenchyma',
    );
    lungSides.add(far[0] >= 0 ? 'left' : 'right');
    const n = lane.points.length;
    const startDist = Math.hypot(lane.points[0] - center[0], lane.points[1] - center[1], lane.points[2] - center[2]);
    const endDist = Math.hypot(lane.points[n - 3] - center[0], lane.points[n - 2] - center[1], lane.points[n - 1] - center[2]);
    assert.ok(startDist < 0.18 && endDist < 0.18, 'both loop ends sit at the heart / great vessels');
    loopActorCount += lane.cells;
  }
  assert.deepEqual([...lungSides].sort(), ['left', 'right'], 'conversion loops cover both lungs');
  assert.ok(loopActorCount > 1500, 'lung loops carry a visible stream of cells');

  const simpleCardio = cardioLanes.filter((l) => l.convertEnd === undefined);
  const cardioOxy = simpleCardio.filter((l) => l.kind === BLOOD_FLOW_KINDS.OXYGENATED);
  const cardioDeoxy = simpleCardio.filter((l) => l.kind === BLOOD_FLOW_KINDS.DEOXYGENATED);
  assert.ok(
    cardioOxy.filter((l) => isOutward(l)).length >= cardioOxy.length * 0.97,
    'systemic arteries flow away from the heart (residual pulmonary veins are the inward exception)',
  );
  assert.ok(
    cardioDeoxy.filter((l) => !isOutward(l)).length >= cardioDeoxy.length * 0.97,
    'systemic veins return toward the heart (residual pulmonary arteries are the outward exception)',
  );

  const prepared = prepareBloodFlowLayer(doc);
  assert.ok(prepared.white.length > 0, 'generated lanes include white blood cells');
  const rbcCount = prepared.oxygenated.length + prepared.deoxygenated.length;
  assert.ok(prepared.white.length < rbcCount / 20, 'white blood cells stay sparse');
});
