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

// One GPU point per blood cell. The previous implementation instanced a
// ~170-triangle lathed disc per cell (~6 million triangles for 36k cells),
// which made the whole page stutter whenever all GLBs were visible. A point
// cloud is a single draw call per layer, a few hundred KB of buffers, and the
// biconcave RBC / lobed WBC shapes are drawn procedurally in the fragment
// shader.

const VERTEX_SHADER = `
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aType;
  attribute float aFade;
  uniform float uPixelScale;
  varying vec3 vColor;
  varying float vType;
  varying float vFade;

  void main() {
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    if (aFade <= 0.001) {
      // Park fully faded cells outside the clip volume.
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      gl_PointSize = 1.0;
      vFade = 0.0;
    } else {
      float worldSize = aSize * length(modelMatrix[0].xyz);
      float px = (2.0 * worldSize * uPixelScale) / max(0.0001, -mvPosition.z);
      gl_PointSize = clamp(px, 1.25, 56.0);
      vFade = aFade;
    }
    vColor = aColor;
    vType = aType;
  }
`;

const FRAGMENT_SHADER = `
  precision highp float;
  varying vec3 vColor;
  varying float vType;
  varying float vFade;

  void main() {
    if (vFade <= 0.001) discard;
    vec2 p = gl_PointCoord * 2.0 - 1.0;
    float r2 = dot(p, p);
    if (r2 > 1.0) discard;
    float r = sqrt(r2);
    float edge = 1.0 - smoothstep(0.82, 1.0, r);
    vec3 color;

    if (vType < 0.5) {
      // Biconcave red blood cell: brighter rounded rim, dimpled centre.
      float dimple = exp(-r2 * 5.0);
      vec3 n = normalize(vec3(p.x * 0.85, -p.y * 0.85, sqrt(max(0.0, 1.0 - r2)) + 0.45));
      float diff = max(dot(n, normalize(vec3(-0.35, 0.5, 0.8))), 0.0);
      float shade = 0.58 + 0.42 * diff;
      color = vColor * (shade - 0.20 * dimple + 0.10);
      color += vColor * smoothstep(0.55, 0.95, r) * 0.22;
    } else {
      // White blood cell: pale sphere with a soft multi-lobed nucleus.
      vec3 n = vec3(p.x, -p.y, sqrt(max(0.0, 1.0 - r2)));
      float diff = max(dot(n, normalize(vec3(-0.35, 0.5, 0.8))), 0.0);
      float lobes = 0.0;
      lobes += 1.0 - smoothstep(0.16, 0.42, length(p - vec2(-0.18, 0.14)));
      lobes += 1.0 - smoothstep(0.15, 0.40, length(p - vec2(0.18, -0.12)));
      lobes += 1.0 - smoothstep(0.13, 0.36, length(p - vec2(0.02, 0.26)));
      lobes = clamp(lobes, 0.0, 1.0);
      color = mix(vColor, vec3(0.72, 0.72, 0.95), lobes * 0.42);
      color *= 0.62 + 0.48 * diff;
      color += vec3(0.16) * pow(diff, 4.0);
    }

    float alpha = edge * vFade;
    if (alpha < 0.02) discard;
    gl_FragColor = vec4(color, alpha);
    #include <colorspace_fragment>
  }
`;

function createCellMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uPixelScale: { value: 500 },
    },
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.NormalBlending,
    toneMapped: false,
  });
}

function createScratch() {
  return { out: {} };
}

const DEOXY_RGB = new THREE.Color(BLOOD_FLOW_COLORS.deoxygenated.color);
const OXY_RGB = new THREE.Color(BLOOD_FLOW_COLORS.oxygenated.color);

function setEntryVisibility(entries, heartOn, cardioOn) {
  for (const entry of entries) {
    entry.points.visible = entry.layer === 'heart' ? heartOn : cardioOn;
  }
}

function writeCells(entry, lanes, flowTime, scratch) {
  const { out } = scratch;
  const { actors, positions, sizes, fades, colors, geometry } = entry;
  let o = 0;
  let colorsChanged = false;
  for (let i = 0; i < actors.length; i++, o += 3) {
    const actor = actors[i];
    sampleBloodFlowActor(actor, lanes, flowTime, out);
    positions[o] = out.x;
    positions[o + 1] = out.y;
    positions[o + 2] = out.z;
    sizes[i] = out.scale;
    fades[i] = out.fade;
    if (actor.convert) {
      const t = out.oxygenation;
      colors[o] = DEOXY_RGB.r + (OXY_RGB.r - DEOXY_RGB.r) * t;
      colors[o + 1] = DEOXY_RGB.g + (OXY_RGB.g - DEOXY_RGB.g) * t;
      colors[o + 2] = DEOXY_RGB.b + (OXY_RGB.b - DEOXY_RGB.b) * t;
      colorsChanged = true;
    }
  }
  geometry.attributes.position.needsUpdate = true;
  geometry.attributes.aSize.needsUpdate = true;
  geometry.attributes.aFade.needsUpdate = true;
  if (colorsChanged) geometry.attributes.aColor.needsUpdate = true;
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

function buildLayerEntry(layer, flow, material) {
  const actors = [];
  const colors = [];
  const types = [];
  const pushActor = (actor, colorKey, type) => {
    actors.push(actor);
    const color = new THREE.Color(BLOOD_FLOW_COLORS[colorKey].color);
    colors.push(color.r, color.g, color.b);
    types.push(type);
  };
  for (const actor of flow.oxygenated) {
    if (actor.layer === layer) pushActor(actor, BLOOD_FLOW_KINDS.OXYGENATED, 0);
  }
  for (const actor of flow.deoxygenated) {
    if (actor.layer === layer) pushActor(actor, BLOOD_FLOW_KINDS.DEOXYGENATED, 0);
  }
  for (const actor of flow.white || []) {
    if (actor.layer === layer) pushActor(actor, BLOOD_FLOW_KINDS.WHITE, 1);
  }
  if (!actors.length) return null;

  const n = actors.length;
  const positions = new Float32Array(n * 3);
  const sizes = new Float32Array(n);
  const fades = new Float32Array(n).fill(1);
  const colorArray = new Float32Array(colors);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(colorArray, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('aType', new THREE.BufferAttribute(new Float32Array(types), 1));
  geometry.setAttribute('aFade', new THREE.BufferAttribute(fades, 1).setUsage(THREE.DynamicDrawUsage));

  const points = new THREE.Points(geometry, material);
  points.name = `blood-flow-${layer}`;
  points.frustumCulled = false;
  points.matrixAutoUpdate = false;
  points.renderOrder = 2;
  return { layer, actors, positions, sizes, fades, colors: colorArray, geometry, points };
}

/**
 * GPU point-cloud blood cells (red biconcave cells + sparse white blood cells)
 * travelling along the precomputed lanes inside the heart and vessels. Mounted
 * only while blood flow is enabled; motion advances with the heartbeat and
 * freezes when it pauses.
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
  const lastRenderRef = useRef(-Infinity);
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

    const material = createCellMaterial();
    const scratch = createScratch();
    const entries = [];
    for (const layer of ['heart', 'cardio']) {
      const entry = buildLayerEntry(layer, flow, material);
      if (!entry) continue;
      writeCells(entry, flow.lanes, 0, scratch);
      group.add(entry.points);
      entries.push(entry);
    }

    resourcesRef.current = { flow, material, entries };
    forceUpdateRef.current = true;

    return () => {
      for (const entry of entries) {
        group.remove(entry.points);
        entry.geometry.dispose();
      }
      material.dispose();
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

  useFrame((state, delta) => {
    const resources = resourcesRef.current;
    if (!resources) return;

    // Keep point sprites the correct physical size under camera zoom/resize.
    const camera = state.camera;
    const bufferHeight = state.gl.domElement.height || 800;
    const projY = camera?.projectionMatrix?.elements?.[5] ?? 1.7;
    resources.material.uniforms.uPixelScale.value = projY * bufferHeight * 0.5;

    const heartOn = showHeart && (layerOpacities.heart ?? 1) > 0.05;
    const cardioOn = showCardio && (layerOpacities.cardio ?? 1) > 0.05;
    if (!heartOn && !cardioOn) return;

    if (heartbeatActive) {
      const bpm = getEffectiveHeartBpm(heartbeatBpm, enableArrhythmia);
      flowClockRef.current += delta * (bpm / 60);
    } else if (!forceUpdateRef.current) {
      return;
    }

    // Positions are sampled on the CPU up to 30 Hz; point-cloud draws are a
    // single call per layer, so this is cheap even with ~36k cells.
    const force = forceUpdateRef.current;
    const now = state.clock.elapsedTime;
    if (!force && heartbeatActive && now - lastRenderRef.current < 1 / 30) return;
    forceUpdateRef.current = false;
    lastRenderRef.current = now;

    const flowTime = flowClockRef.current;
    const scratch = scratchRef.current;
    for (const entry of resources.entries) {
      const layerOn = entry.layer === 'heart' ? heartOn : cardioOn;
      if (!layerOn) continue;
      writeCells(entry, resources.flow.lanes, flowTime, scratch);
    }
  });

  return <group name="blood-flow-cells" ref={groupRef} />;
}
