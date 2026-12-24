import { useEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  BLOOD_FLOW_CELL_RADIUS,
  BLOOD_FLOW_COLORS,
  BLOOD_FLOW_KINDS,
  prepareBloodFlowLayer,
  sampleBloodFlowActor,
} from '../lib/bloodFlow';
import { getEffectiveHeartBpm } from '../lib/heartbeat';

const RBC_RADIAL_SEGMENTS = 8;

// Biconcave disc profile in unit-radius space: thick rounded rim, thinner
// dimpled centre. Lathe rotates the half-profile around Y.
const RBC_PROFILE = [
  [0.0001, 0.105],
  [0.28, 0.135],
  [0.52, 0.215],
  [0.74, 0.31],
  [0.92, 0.30],
  [0.995, 0.16],
  [1.0, 0.0],
  [0.995, -0.16],
  [0.92, -0.30],
  [0.74, -0.31],
  [0.52, -0.215],
  [0.28, -0.135],
  [0.0001, -0.105],
];

function createRbcGeometry() {
  const points = RBC_PROFILE.map(([x, y]) => new THREE.Vector2(x, y));
  const geometry = new THREE.LatheGeometry(points, RBC_RADIAL_SEGMENTS);
  geometry.computeVertexNormals();
  return geometry;
}

function createRbcMaterial(kind) {
  const palette = BLOOD_FLOW_COLORS[kind] || BLOOD_FLOW_COLORS.oxygenated;
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(palette.color),
    emissive: new THREE.Color(palette.emissive),
    emissiveIntensity: palette.emissiveIntensity,
    roughness: palette.roughness,
    metalness: 0.08,
    side: THREE.DoubleSide,
    transparent: false,
    depthWrite: true,
    toneMapped: false,
  });
}

function createScratch() {
  return {
    out: {},
    pos: new THREE.Vector3(),
    scale: new THREE.Vector3(),
    xAxis: new THREE.Vector3(),
    yAxis: new THREE.Vector3(),
    zAxis: new THREE.Vector3(),
    basis: new THREE.Matrix4(),
    quat: new THREE.Quaternion(),
    matrix: new THREE.Matrix4(),
  };
}

function setEntryVisibility(entries, heartOn, cardioOn) {
  for (const entry of entries) {
    entry.mesh.visible = entry.layer === 'heart' ? heartOn : cardioOn;
  }
}

function writeInstances(mesh, actors, lanes, flowTime, scratch) {
  const { out, pos, scale, xAxis, yAxis, zAxis, basis, quat, matrix } = scratch;
  for (let i = 0; i < actors.length; i++) {
    sampleBloodFlowActor(actors[i], lanes, flowTime, out);
    const cosTilt = Math.cos(out.tilt);
    const sinTilt = Math.sin(out.tilt);
    // Disc axis: rotate the lane's perpendicular frame around the flow tangent.
    yAxis.set(
      out.nx * cosTilt + out.bx * sinTilt,
      out.ny * cosTilt + out.by * sinTilt,
      out.nz * cosTilt + out.bz * sinTilt,
    );
    xAxis.set(out.tx, out.ty, out.tz);
    zAxis.crossVectors(xAxis, yAxis);
    if (zAxis.lengthSq() < 1e-10) zAxis.set(0, 0, 1);
    basis.makeBasis(xAxis, yAxis, zAxis);
    quat.setFromRotationMatrix(basis);
    pos.set(out.x, out.y, out.z);
    const s = out.scale;
    scale.set(s, s, s);
    matrix.compose(pos, quat, scale);
    mesh.setMatrixAt(i, matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
}

let preparedFlowPromise = null;

function loadPreparedFlow() {
  if (!preparedFlowPromise) {
    const base = import.meta.env.BASE_URL || '/';
    const cleanBase = base.endsWith('/') ? base : `${base}/`;
    preparedFlowPromise = fetch(`${cleanBase}blood_flow.json`)
      .then((res) => {
        if (!res.ok) throw new Error(`blood_flow.json returned ${res.status}`);
        return res.json();
      })
      .then((doc) => prepareBloodFlowLayer(doc, doc.cellRadius || BLOOD_FLOW_CELL_RADIUS))
      .catch((err) => {
        preparedFlowPromise = null;
        throw err;
      });
  }
  return preparedFlowPromise;
}

/**
 * Instanced biconcave red blood cells that travel along the precomputed lanes
 * inside the heart and blood-vessel meshes. Mounted only while blood flow is
 * enabled; motion advances with the heartbeat and freezes when it pauses.
 */
export function BloodFlowCells({
  showHeart = false,
  showCardio = false,
  layerOpacities = {},
  heartbeatActive = false,
  heartbeatBpm = 72,
  enableArrhythmia = 'none',
}) {
  const [flow, setFlow] = useState(null);
  const groupRef = useRef(null);
  const resourcesRef = useRef(null);
  const flowClockRef = useRef(0);
  const forceUpdateRef = useRef(true);
  const scratchRef = useRef(null);
  if (scratchRef.current == null) scratchRef.current = createScratch();

  useEffect(() => {
    let alive = true;
    loadPreparedFlow()
      .then((prepared) => {
        if (alive) setFlow(prepared);
      })
      .catch((err) => {
        console.warn('[BloodFlow] unable to load blood-flow lanes:', err.message);
      });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    const group = groupRef.current;
    if (!flow || !group || !flow.lanes.length) return undefined;

    const geometry = createRbcGeometry();
    const materials = {
      [BLOOD_FLOW_KINDS.OXYGENATED]: createRbcMaterial(BLOOD_FLOW_KINDS.OXYGENATED),
      [BLOOD_FLOW_KINDS.DEOXYGENATED]: createRbcMaterial(BLOOD_FLOW_KINDS.DEOXYGENATED),
    };

    const buckets = {};
    const ensure = (layer) => {
      if (!buckets[layer]) buckets[layer] = { oxygenated: [], deoxygenated: [] };
      return buckets[layer];
    };
    for (const actor of flow.oxygenated) ensure(actor.layer).oxygenated.push(actor);
    for (const actor of flow.deoxygenated) ensure(actor.layer).deoxygenated.push(actor);

    const scratch = createScratch();
    const entries = [];
    for (const layer of ['heart', 'cardio']) {
      const bucket = buckets[layer];
      if (!bucket) continue;
      for (const kind of [BLOOD_FLOW_KINDS.OXYGENATED, BLOOD_FLOW_KINDS.DEOXYGENATED]) {
        const actors = bucket[kind];
        if (!actors.length) continue;
        const mesh = new THREE.InstancedMesh(geometry, materials[kind], actors.length);
        mesh.name = `blood-flow-${layer}-${kind}`;
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.frustumCulled = false;
        mesh.matrixAutoUpdate = false;
        mesh.castShadow = false;
        mesh.receiveShadow = false;
        writeInstances(mesh, actors, flow.lanes, 0, scratch);
        group.add(mesh);
        entries.push({ layer, kind, mesh, actors });
      }
    }

    resourcesRef.current = { flow, geometry, materials, entries };
    forceUpdateRef.current = true;

    return () => {
      for (const entry of entries) {
        group.remove(entry.mesh);
        entry.mesh.dispose();
      }
      geometry.dispose();
      for (const material of Object.values(materials)) material.dispose();
      if (resourcesRef.current?.flow === flow) resourcesRef.current = null;
    };
  }, [flow]);

  useEffect(() => {
    const resources = resourcesRef.current;
    if (resources) {
      const heartOn = showHeart && (layerOpacities.heart ?? 1) > 0.05;
      const cardioOn = showCardio && (layerOpacities.cardio ?? 1) > 0.05;
      setEntryVisibility(resources.entries, heartOn, cardioOn);
    }
    forceUpdateRef.current = true;
  }, [
    flow,
    showHeart,
    showCardio,
    layerOpacities.heart,
    layerOpacities.cardio,
    heartbeatActive,
    heartbeatBpm,
    enableArrhythmia,
  ]);

  useFrame((_, delta) => {
    const resources = resourcesRef.current;
    if (!resources) return;
    const heartOn = showHeart && (layerOpacities.heart ?? 1) > 0.05;
    const cardioOn = showCardio && (layerOpacities.cardio ?? 1) > 0.05;
    if (heartbeatActive) {
      const bpm = getEffectiveHeartBpm(heartbeatBpm, enableArrhythmia);
      flowClockRef.current += delta * (bpm / 60);
    } else if (!forceUpdateRef.current) {
      return;
    }
    forceUpdateRef.current = false;

    const flowTime = flowClockRef.current;
    const scratch = scratchRef.current;
    for (const entry of resources.entries) {
      const layerOn = entry.layer === 'heart' ? heartOn : cardioOn;
      if (!layerOn) continue;
      writeInstances(entry.mesh, entry.actors, resources.flow.lanes, flowTime, scratch);
    }
  });

  return <group name="blood-flow-cells" ref={groupRef} />;
}
