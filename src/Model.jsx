import { useRef, useEffect, useState, useMemo, useCallback, Suspense } from 'react';
import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import {
  canonicalMeshKey,
  PHONICS_A_TO_Z,
  getNervousMeshSubsystem,
  getVisceralMeshSubsystem,
  getLayerExplosionOffset
} from './modelUtils';
import { normalizeMeshName, meshNamesMatch } from './lib/meshName';
import { BLOOD_FLOW_GHOST_OPACITY } from './lib/bloodFlow';
import { getEffectiveHeartBpm } from './lib/heartbeat';
import { useAtlasStore } from './store/atlasStore';
import { BloodFlowCells } from './components/BloodFlowCells';

// Custom Fresnel / Rim-lit Glowing Silhouette Skin Shader
const FresnelShader = {
  vertexShader: `
    varying vec3 vNormal;
    varying vec3 vViewPosition;
    varying vec4 vWorldPosition;
    void main() {
      vec3 transformed = vec3(position);
      vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0);
      vNormal = normalize(normalMatrix * normal);
      vViewPosition = -mvPosition.xyz;
      vWorldPosition = modelMatrix * vec4(transformed, 1.0);
      gl_Position = projectionMatrix * mvPosition;
    }
  `,
  fragmentShader: `
    uniform vec3 uColor;
    uniform float uOpacity;
    uniform float uFresnelBias;
    uniform float uFresnelScale;
    uniform float uFresnelPower;
    varying vec3 vNormal;
    varying vec3 vViewPosition;
    varying vec4 vWorldPosition;
    
    uniform float uClipX;
    uniform float uClipY;
    uniform float uClipZ;
    uniform float uClipEnabledX;
    uniform float uClipEnabledY;
    uniform float uClipEnabledZ;
    uniform vec3 uClipGlowColor;

    void main() {
      vec3 normal = normalize(vNormal);
      vec3 viewDir = normalize(vViewPosition);
      
      // Fresnel outline calculation
      float intensity = uFresnelBias + uFresnelScale * pow(1.0 - max(0.0, dot(normal, viewDir)), uFresnelPower);
      intensity = clamp(intensity, 0.0, 1.0);
      
      gl_FragColor = vec4(uColor, intensity * uOpacity);
    }
  `
};

// Pristine Smooth Sclera Base Texture Generator (Blood Vessels Removed)
let cachedScleraTexture = null;
function getScleraTexture() {
  if (cachedScleraTexture) return cachedScleraTexture;

  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  // Smooth pristine ivory-white sclera base with subtle soft pinkish gradient towards posterior
  const bgGrad = ctx.createRadialGradient(512, 256, 120, 512, 256, 512);
  bgGrad.addColorStop(0.0, '#fdfcf7');
  bgGrad.addColorStop(0.7, '#f8f4ee');
  bgGrad.addColorStop(1.0, '#f2e8e3'); // Clean natural sclera tone
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, 1024, 512);

  cachedScleraTexture = new THREE.CanvasTexture(canvas);
  cachedScleraTexture.needsUpdate = true;
  return cachedScleraTexture;
}

// Procedural Skeletal Muscle Fascicle & Striation Textures ("strips on muscles" like Blender shader)
let cachedMuscleFiberMap = null;
let cachedMuscleFiberBump = null;
function getMuscleFiberTextures() {
  if (cachedMuscleFiberMap && cachedMuscleFiberBump) {
    return { map: cachedMuscleFiberMap, bumpMap: cachedMuscleFiberBump };
  }

  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  // Neutral-bright base so material.color preserves exact biological crimson/mahogany hue
  cCtx.fillStyle = '#ebebeb';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#909090';
  bCtx.fillRect(0, 0, size, size);

  // Deterministic pseudo-random helper for repeatable anatomical fascicle spacing
  let seed = 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  // Longitudinal muscle fascicle bundles (major striations)
  const numFascicles = 48;
  for (let i = 0; i < numFascicles; i++) {
    const x = (i / numFascicles) * size;
    const width = (size / numFascicles) * (0.75 + rand() * 0.45);
    const shade = Math.floor(210 + rand() * 40);
    const groove = Math.floor(135 + rand() * 35);

    const grad = cCtx.createLinearGradient(x, 0, x + width, 0);
    grad.addColorStop(0.0, `rgb(${groove},${groove},${groove})`);
    grad.addColorStop(0.18, `rgb(${shade},${shade},${shade})`);
    grad.addColorStop(0.5, '#ffffff');
    grad.addColorStop(0.82, `rgb(${shade},${shade},${shade})`);
    grad.addColorStop(1.0, `rgb(${groove},${groove},${groove})`);
    cCtx.fillStyle = grad;
    cCtx.fillRect(x, 0, width, size);

    // Matching bump profile for 3D ridge lighting
    const bGrad = bCtx.createLinearGradient(x, 0, x + width, 0);
    bGrad.addColorStop(0.0, '#383838');
    bGrad.addColorStop(0.22, '#c8c8c8');
    bGrad.addColorStop(0.5, '#ffffff');
    bGrad.addColorStop(0.78, '#c8c8c8');
    bGrad.addColorStop(1.0, '#383838');
    bCtx.fillStyle = bGrad;
    bCtx.fillRect(x, 0, width, size);
  }

  // Fine myofibril micro-striations along fiber axis
  for (let i = 0; i < 160; i++) {
    const x = rand() * size;
    const w = 0.8 + rand() * 1.4;
    cCtx.fillStyle = rand() > 0.5 ? 'rgba(110,110,110,0.22)' : 'rgba(255,255,255,0.20)';
    cCtx.fillRect(x, 0, w, size);
  }

  // Subtle perimysium / sarcomere cross-bands
  for (let y = 0; y < size; y += 8) {
    cCtx.fillStyle = (y % 16 === 0) ? 'rgba(120,120,120,0.08)' : 'rgba(255,255,255,0.05)';
    cCtx.fillRect(0, y, size, 3);
    bCtx.fillStyle = (y % 16 === 0) ? 'rgba(80,80,80,0.10)' : 'rgba(220,220,220,0.06)';
    bCtx.fillRect(0, y, size, 3);
  }

  cachedMuscleFiberMap = new THREE.CanvasTexture(colorCanvas);
  cachedMuscleFiberMap.wrapS = THREE.RepeatWrapping;
  cachedMuscleFiberMap.wrapT = THREE.RepeatWrapping;
  cachedMuscleFiberMap.repeat.set(5, 5);
  cachedMuscleFiberMap.needsUpdate = true;

  cachedMuscleFiberBump = new THREE.CanvasTexture(bumpCanvas);
  cachedMuscleFiberBump.wrapS = THREE.RepeatWrapping;
  cachedMuscleFiberBump.wrapT = THREE.RepeatWrapping;
  cachedMuscleFiberBump.repeat.set(5, 5);
  cachedMuscleFiberBump.needsUpdate = true;

  return { map: cachedMuscleFiberMap, bumpMap: cachedMuscleFiberBump };
}

// Procedural Pearlescent Tendon & Aponeurosis Collagen Fiber Texture
let cachedTendonBump = null;
function getTendonBumpTexture() {
  if (cachedTendonBump) return cachedTendonBump;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#a0a0a0';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 64; i++) {
    const x = (i / 64) * size;
    ctx.fillStyle = i % 2 === 0 ? '#d8d8d8' : '#787878';
    ctx.fillRect(x, 0, 2, size);
  }
  cachedTendonBump = new THREE.CanvasTexture(canvas);
  cachedTendonBump.wrapS = THREE.RepeatWrapping;
  cachedTendonBump.wrapT = THREE.RepeatWrapping;
  cachedTendonBump.repeat.set(4, 4);
  cachedTendonBump.needsUpdate = true;
  return cachedTendonBump;
}

const getGlbUrl = (path) => {
  const base = import.meta.env.BASE_URL || '/';
  const cleanBase = base.endsWith('/') ? base : `${base}/`;
  const cleanPath = (path || '').replace(/^\.?\//, '');
  return `${cleanBase}${cleanPath}`;
};

/**
 * Loads one atlas layer only when its layer is actually requested.
 *
 * `useGLTF` cannot be called conditionally, so each layer gets its own mounted
 * component instead. Until the user enables the layer (or a Director beat asks
 * for it), its GLB is never fetched — SOMA used to download all ~163 MB before
 * the first interaction.
 */
function GlbLayer({ layer, url, onLoad }) {
  const gltf = useGLTF(getGlbUrl(url));
  useEffect(() => {
    if (gltf?.scene) onLoad(layer, gltf.scene);
  }, [gltf, layer, onLoad]);
  return null;
}

const getAnatomicalName = (object) => {
  if (!object) return '';
  let name = object.name || '';
  let temp = object.parent;
  while (temp && temp.name && temp.name !== 'Scene') {
    const parentName = temp.name;
    if (parentName.startsWith('Arm.') || parentName.startsWith('Leg.') || parentName.startsWith('Head.') || parentName.includes('.')) {
      if (parentName.split('.').length > 1) {
        name = parentName;
        break;
      }
    }
    temp = temp.parent;
  }
  return name;
};

// normalizeMeshName / meshNamesMatch live in ./lib/meshName.js (single shared implementation).
const handleHeartPointerMove = (e, setHoveredMeshName, onHoverOrgan) => {
  e.stopPropagation();
  if (e.face && e.object && e.object.isMesh) {
    const mat = e.object.material;
    if (mat && mat.transparent && mat.opacity < 0.95) {
      setHoveredMeshName(null);
      if (onHoverOrgan) onHoverOrgan(null);
      return;
    }
    const meshName = getAnatomicalName(e.object);
    setHoveredMeshName(meshName);
    if (onHoverOrgan) onHoverOrgan(meshName);
  }
};

const handleHeartPointerOut = (e, setHoveredMeshName, onHoverOrgan) => {
  e.stopPropagation();
  setHoveredMeshName(null);
  if (onHoverOrgan) onHoverOrgan(null);
};

const handleHeartPointerClick = (e, onSelectOrgan) => {
  e.stopPropagation();
  if (e.object && e.object.isMesh) {
    const mat = e.object.material;
    if (mat && mat.transparent && mat.opacity < 0.95) {
      return;
    }
    const meshName = getAnatomicalName(e.object);
    if (onSelectOrgan) {
      onSelectOrgan(meshName);
    }
  }
};

function HeartColorMatcher({ heartScene, cardio, originalMaterialsRef }) {
  useEffect(() => {
    if (heartScene && cardio && cardio.scene) {
      heartScene.traverse((child) => {
        if (child.isMesh) {
          cardio.scene.traverse((cardioChild) => {
            if (cardioChild.isMesh && cardioChild.name === child.name && cardioChild.material && cardioChild.material.color) {
              child.material.color.copy(cardioChild.material.color);
              
              const cacheKey = `heart_${child.uuid}`;
              const orig = originalMaterialsRef.current.get(cacheKey);
              if (orig) {
                orig.color.copy(cardioChild.material.color);
              }
            }
          });
        }
      });
    }
  }, [heartScene, cardio, originalMaterialsRef]);
  return null;
}

const setupHeartMaterial = (child, heartScene, heartCenterRef, heartYMinRef, heartYMaxRef, originalMaterialsRef, localToHeart, heartToLocal, originalLocalVertices, originalVerticesHeartSpace, heartLocalPos) => {
  const originalMat = child.material;
  if (!originalMat) return;

  const cacheKey = `heart_${child.uuid}`;
  if (originalMaterialsRef.current.has(cacheKey)) return;

  const processSingleMaterial = (mat, suffix = '') => {
    const clonedMat = mat.clone();
    clonedMat.side = THREE.FrontSide;

    clonedMat.userData = clonedMat.userData || {};
    clonedMat.userData.uHeartCenter = { value: new THREE.Vector3().copy(heartCenterRef.current) };
    clonedMat.userData.uYMin = { value: heartYMinRef.current };
    clonedMat.userData.uYMax = { value: heartYMaxRef.current };
    clonedMat.userData.uVentricleScale = { value: 1.0 };
    clonedMat.userData.uAtriaScale = { value: 1.0 };
    clonedMat.userData.uJiggle = { value: 0.0 };
    clonedMat.userData.uLocalToHeartMatrix = { value: new THREE.Matrix4().copy(localToHeart) };
    clonedMat.userData.uHeartToLocalMatrix = { value: new THREE.Matrix4().copy(heartToLocal) };
    clonedMat.userData.uDeformEnabled = { value: 0.0 };

    clonedMat.customProgramCacheKey = () => `deform_${child.uuid}${suffix}`;
    clonedMat.onBeforeCompile = (shader) => {
      shader.uniforms.uHeartCenter = clonedMat.userData.uHeartCenter;
      shader.uniforms.uYMin = clonedMat.userData.uYMin;
      shader.uniforms.uYMax = clonedMat.userData.uYMax;
      shader.uniforms.uVentricleScale = clonedMat.userData.uVentricleScale;
      shader.uniforms.uAtriaScale = clonedMat.userData.uAtriaScale;
      shader.uniforms.uJiggle = clonedMat.userData.uJiggle;
      shader.uniforms.uLocalToHeartMatrix = clonedMat.userData.uLocalToHeartMatrix;
      shader.uniforms.uHeartToLocalMatrix = clonedMat.userData.uHeartToLocalMatrix;
      shader.uniforms.uDeformEnabled = clonedMat.userData.uDeformEnabled;

      shader.vertexShader = shader.vertexShader.replace(
        '#include <common>',
        `#include <common>
         uniform vec3 uHeartCenter;
         uniform float uYMin;
         uniform float uYMax;
         uniform float uVentricleScale;
         uniform float uAtriaScale;
         uniform float uJiggle;
         uniform mat4 uLocalToHeartMatrix;
         uniform mat4 uHeartToLocalMatrix;
         uniform float uDeformEnabled;
        `
      );
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         if (uDeformEnabled > 0.0) {
           vec4 posHeart = uLocalToHeartMatrix * vec4(position, 1.0);
           vec3 uVec = posHeart.xyz - uHeartCenter;
           float hRange = uYMax - uYMin;
           float h = hRange > 0.001 ? (posHeart.y - uHeartCenter.y - uYMin) / hRange : 0.5;
           float clampedH = clamp(h, 0.0, 1.0);
           
           float ventricleInfluence = (1.0 - clampedH) * (1.0 - clampedH);
           float atriaInfluence = clampedH * clampedH;
           
           float ventricleDev = uVentricleScale - 1.0;
           float atriaDev = uAtriaScale - 1.0;
           float baseScaleDev = ventricleDev * ventricleInfluence + atriaDev * atriaInfluence;
           
           float envelope = 1.0;
           if (clampedH > 0.4) {
             float t = (clampedH - 0.4) / 0.6;
             envelope = 1.0 - t * t * (3.0 - 2.0 * t);
           }
           
           float factor = 1.0 + (baseScaleDev + uJiggle) * envelope * uDeformEnabled;
           vec3 deformedPosHeart = uHeartCenter + uVec * factor;
           vec4 deformedLocal = uHeartToLocalMatrix * vec4(deformedPosHeart, 1.0);
           transformed = deformedLocal.xyz;
         }
        `
      );
    };

    return clonedMat;
  };

  const processSingleDepthMaterial = (clonedMat, suffix = '') => {
    const depthMat = new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking
    });
    depthMat.userData = depthMat.userData || {};
    depthMat.userData.uHeartCenter = clonedMat.userData.uHeartCenter;
    depthMat.userData.uYMin = clonedMat.userData.uYMin;
    depthMat.userData.uYMax = clonedMat.userData.uYMax;
    depthMat.userData.uVentricleScale = clonedMat.userData.uVentricleScale;
    depthMat.userData.uAtriaScale = clonedMat.userData.uAtriaScale;
    depthMat.userData.uJiggle = clonedMat.userData.uJiggle;
    depthMat.userData.uLocalToHeartMatrix = clonedMat.userData.uLocalToHeartMatrix;
    depthMat.userData.uHeartToLocalMatrix = clonedMat.userData.uHeartToLocalMatrix;
    depthMat.userData.uDeformEnabled = clonedMat.userData.uDeformEnabled;

    depthMat.customProgramCacheKey = () => `deform_depth_${child.uuid}${suffix}`;
    depthMat.onBeforeCompile = (shader) => {
      shader.uniforms.uHeartCenter = depthMat.userData.uHeartCenter;
      shader.uniforms.uYMin = depthMat.userData.uYMin;
      shader.uniforms.uYMax = depthMat.userData.uYMax;
      shader.uniforms.uVentricleScale = depthMat.userData.uVentricleScale;
      shader.uniforms.uAtriaScale = depthMat.userData.uAtriaScale;
      shader.uniforms.uJiggle = depthMat.userData.uJiggle;
      shader.uniforms.uLocalToHeartMatrix = depthMat.userData.uLocalToHeartMatrix;
      shader.uniforms.uHeartToLocalMatrix = depthMat.userData.uHeartToLocalMatrix;
      shader.uniforms.uDeformEnabled = depthMat.userData.uDeformEnabled;

      shader.vertexShader = shader.vertexShader.replace(
        '#include <common>',
        `#include <common>
         uniform vec3 uHeartCenter;
         uniform float uYMin;
         uniform float uYMax;
         uniform float uVentricleScale;
         uniform float uAtriaScale;
         uniform float uJiggle;
         uniform mat4 uLocalToHeartMatrix;
         uniform mat4 uHeartToLocalMatrix;
         uniform float uDeformEnabled;
        `
      );
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         if (uDeformEnabled > 0.0) {
           vec4 posHeart = uLocalToHeartMatrix * vec4(position, 1.0);
           vec3 uVec = posHeart.xyz - uHeartCenter;
           float hRange = uYMax - uYMin;
           float h = hRange > 0.001 ? (posHeart.y - uHeartCenter.y - uYMin) / hRange : 0.5;
           float clampedH = clamp(h, 0.0, 1.0);
           
           float ventricleInfluence = (1.0 - clampedH) * (1.0 - clampedH);
           float atriaInfluence = clampedH * clampedH;
           
           float ventricleDev = uVentricleScale - 1.0;
           float atriaDev = uAtriaScale - 1.0;
           float baseScaleDev = ventricleDev * ventricleInfluence + atriaDev * atriaInfluence;
           
           float envelope = 1.0;
           if (clampedH > 0.4) {
             float t = (clampedH - 0.4) / 0.6;
             envelope = 1.0 - t * t * (3.0 - 2.0 * t);
           }
           
           float factor = 1.0 + (baseScaleDev + uJiggle) * envelope * uDeformEnabled;
           vec3 deformedPosHeart = uHeartCenter + uVec * factor;
           vec4 deformedLocal = uHeartToLocalMatrix * vec4(deformedPosHeart, 1.0);
           transformed = deformedLocal.xyz;
         }
        `
      );
    };

    return depthMat;
  };

  let clonedMat;
  let depthMat;
  let cacheInfo;

  if (Array.isArray(originalMat)) {
    clonedMat = originalMat.map((m, idx) => processSingleMaterial(m, `_${idx}`));
    depthMat = clonedMat.map((cm, idx) => processSingleDepthMaterial(cm, `_${idx}`));
    cacheInfo = {
      isArray: true,
      materials: clonedMat.map((cm, idx) => ({
        color: cm.color ? cm.color.clone() : new THREE.Color('#ffffff'),
        map: originalMat[idx].map || null,
        normalMap: originalMat[idx].normalMap || null,
        bumpMap: originalMat[idx].bumpMap || null,
        roughnessMap: originalMat[idx].roughnessMap || null,
        metalnessMap: originalMat[idx].metalnessMap || null,
        roughness: cm.roughness ?? 0.7,
        metalness: cm.metalness ?? 0.1,
        opacity: originalMat[idx].opacity ?? 1.0,
        transparent: originalMat[idx].transparent ?? false,
        depthWrite: clonedMat[idx].depthWrite ?? true
      })),
      position: child.position.clone(),
      heartLocalPosition: heartLocalPos,
      localToHeart: localToHeart,
      heartToLocal: heartToLocal,
      originalLocalVertices: originalLocalVertices,
      originalVerticesHeartSpace: originalVerticesHeartSpace
    };
  } else {
    clonedMat = processSingleMaterial(originalMat);
    depthMat = processSingleDepthMaterial(clonedMat);
    cacheInfo = {
      isArray: false,
      color: clonedMat.color ? clonedMat.color.clone() : new THREE.Color('#ffffff'),
      position: child.position.clone(),
      heartLocalPosition: heartLocalPos,
      localToHeart: localToHeart,
      heartToLocal: heartToLocal,
      originalLocalVertices: originalLocalVertices,
      originalVerticesHeartSpace: originalVerticesHeartSpace,
      map: originalMat.map || null,
      normalMap: originalMat.normalMap || null,
      bumpMap: originalMat.bumpMap || null,
      roughnessMap: originalMat.roughnessMap || null,
      metalnessMap: originalMat.metalnessMap || null,
      roughness: clonedMat.roughness ?? 0.7,
      metalness: clonedMat.metalness ?? 0.1,
      opacity: originalMat.opacity ?? 1.0,
      transparent: originalMat.transparent ?? false,
      depthWrite: clonedMat.depthWrite ?? true
    };
  }

  child.customDepthMaterial = depthMat;
  originalMaterialsRef.current.set(cacheKey, cacheInfo);
  child.material = clonedMat;
};

function HeartPrimitive({
  showCardio,
  cardio,
  activeOrgan,
  hoveredOrgan,
  hoveredMeshName,
  setHoveredMeshName,
  onSelectOrgan,
  onHoverOrgan,
  highlightedOrgans,
  cursorOrgans = [],
  heartbeatActive,
  heartbeatBpm,
  enableArrhythmia = 'none',
  bloodFlowEnabled = false,
  layerOpacities,
  clipX,
  clipY,
  clipZ,
  clipEnabledX,
  clipEnabledY,
  clipEnabledZ
}) {
  const heart = useGLTF(getGlbUrl('./Heart.glb'));
  const originalMaterialsRef = useRef(new Map());
  const heartbeatPhaseRef = useRef(0);
  const heartCenterRef = useRef(new THREE.Vector3());
  const heartYMinRef = useRef(-0.1);
  const heartYMaxRef = useRef(0.1);
  const needsResetRef = useRef(false);

  const planeX = useRef(new THREE.Plane(new THREE.Vector3(1, 0, 0), 0));
  const planeY = useRef(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0));
  const planeZ = useRef(new THREE.Plane(new THREE.Vector3(0, 0, 1), 0));

  useFrame((state, delta) => {
    if (heartbeatActive) {
      const effectiveBpm = getEffectiveHeartBpm(heartbeatBpm, enableArrhythmia);
      const bps = effectiveBpm / 60;
      heartbeatPhaseRef.current += delta * bps;
      const p = heartbeatPhaseRef.current % 1.0;

      let atriaScale = 1.0;
      let ventricleScale = 1.0;
      let jiggle = 0;

      if (enableArrhythmia === 'v-fib') {
        const t = state.clock.elapsedTime;
        atriaScale = 1.0 + 0.025 * Math.sin(t * 28.0);
        ventricleScale = 1.0 + 0.02 * Math.sin(t * 37.0 + 1.3);
        jiggle = 0.02 * Math.sin(t * 55.0);
      } else {
        if (p < 0.15) {
          const pAtria = p / 0.15;
          atriaScale = 1.0 - 0.08 * Math.sin(pAtria * Math.PI);
          ventricleScale = 1.0 + 0.02 * Math.sin(pAtria * Math.PI);
        } else if (p >= 0.15 && p < 0.50) {
          const pVent = (p - 0.15) / 0.35;
          ventricleScale = 1.0 - 0.14 * Math.sin(pVent * Math.PI);
          atriaScale = 1.0 + 0.03 * Math.sin(pVent * Math.PI);
        }

        if (p >= 0.18 && p < 0.33) {
          const d = p - 0.18;
          jiggle += 0.015 * Math.exp(-25 * d) * Math.sin(60 * Math.PI * d);
        }
        if (p >= 0.50 && p < 0.70) {
          const d = p - 0.50;
          jiggle += 0.012 * Math.exp(-20 * d) * Math.sin(50 * Math.PI * d);
        }
      }

      needsResetRef.current = true;

      if (heart.scene) {
        heart.scene.updateWorldMatrix(true, true);
        const sceneWorldInverse = new THREE.Matrix4().copy(heart.scene.matrixWorld).invert();

        heart.scene.traverse((child) => {
          if (child.isMesh) {
            const cacheKey = `heart_${child.uuid}`;
            const orig = originalMaterialsRef.current.get(cacheKey);
            if (orig && orig.position) {
              child.position.copy(orig.position);
              child.scale.set(1, 1, 1);
            }

            const updateUniforms = (mat) => {
              if (mat && mat.userData && mat.userData.uDeformEnabled) {
                const ud = mat.userData;
                ud.uVentricleScale.value = ventricleScale;
                ud.uAtriaScale.value = atriaScale;
                ud.uJiggle.value = jiggle;

                const localToHeart = new THREE.Matrix4()
                  .copy(sceneWorldInverse)
                  .multiply(child.matrixWorld);
                ud.uLocalToHeartMatrix.value.copy(localToHeart);

                const heartToLocal = new THREE.Matrix4().copy(localToHeart).invert();
                ud.uHeartToLocalMatrix.value.copy(heartToLocal);

                ud.uHeartCenter.value.copy(heartCenterRef.current);
                ud.uYMin.value = heartYMinRef.current;
                ud.uYMax.value = heartYMaxRef.current;

                const nameLower = child.name.toLowerCase();
                const isRightAtrium = nameLower.includes('right atrium');
                const isTrunkOrSinus = 
                  nameLower.includes('pulmonary trunk') || 
                  nameLower.includes('bifurcation') || 
                  nameLower.includes('coronary sinus');

                ud.uDeformEnabled.value = isRightAtrium ? 0.05 : (isTrunkOrSinus ? 0.15 : 1.0);
              }
            };

            if (Array.isArray(child.material)) {
              child.material.forEach(updateUniforms);
            } else {
              updateUniforms(child.material);
            }
          }
        });
      }
    } else {
      if (needsResetRef.current && heart.scene) {
        heart.scene.traverse((child) => {
          if (child.isMesh && child.material) {
            const resetUniforms = (mat) => {
              if (mat && mat.userData && mat.userData.uDeformEnabled) {
                mat.userData.uDeformEnabled.value = 0.0;
              }
            };
            if (Array.isArray(child.material)) {
              child.material.forEach(resetUniforms);
            } else {
              resetUniforms(child.material);
            }
          }
        });
        needsResetRef.current = false;
      }
    }
  });

  useEffect(() => {
    if (heart && heart.scene) {
      heart.scene.traverse((c) => {
        c.updateMatrix();
      });

      const combinedBox = new THREE.Box3();
      heart.scene.traverse((child) => {
        if (child.isMesh) {
          const localToHeart = new THREE.Matrix4();
          let curr = child;
          while (curr && curr !== heart.scene) {
            localToHeart.premultiply(curr.matrix);
            curr = curr.parent;
          }
          
          const posAttr = child.geometry.attributes.position;
          const count = posAttr.count;
          const tempV = new THREE.Vector3();
          
          for (let i = 0; i < count; i++) {
            tempV.set(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i));
            tempV.applyMatrix4(localToHeart);
            combinedBox.expandByPoint(tempV);
          }
        }
      });

      combinedBox.getCenter(heartCenterRef.current);
      heartYMinRef.current = combinedBox.min.y - heartCenterRef.current.y;
      heartYMaxRef.current = combinedBox.max.y - heartCenterRef.current.y;

      heart.scene.traverse((child) => {
        if (child.isMesh) {
          const localToHeart = new THREE.Matrix4();
          let curr = child;
          while (curr && curr !== heart.scene) {
            localToHeart.premultiply(curr.matrix);
            curr = curr.parent;
          }

          const heartToLocal = new THREE.Matrix4().copy(localToHeart).invert();

          const posAttr = child.geometry.attributes.position;
          const count = posAttr.count;

          const originalLocalVertices = new Float32Array(posAttr.array);
          const originalVerticesHeartSpace = new Float32Array(count * 3);

          for (let i = 0; i < count; i++) {
            const x = posAttr.getX(i);
            const y = posAttr.getY(i);
            const z = posAttr.getZ(i);
            const v = new THREE.Vector3(x, y, z).applyMatrix4(localToHeart);
            originalVerticesHeartSpace[i * 3] = v.x;
            originalVerticesHeartSpace[i * 3 + 1] = v.y;
            originalVerticesHeartSpace[i * 3 + 2] = v.z;
          }

          const worldPos = new THREE.Vector3();
          child.getWorldPosition(worldPos);
          const heartLocalPos = new THREE.Vector3().copy(worldPos);
          heart.scene.worldToLocal(heartLocalPos);

          setupHeartMaterial(
            child,
            heart.scene,
            heartCenterRef,
            heartYMinRef,
            heartYMaxRef,
            originalMaterialsRef,
            localToHeart,
            heartToLocal,
            originalLocalVertices,
            originalVerticesHeartSpace,
            heartLocalPos
          );
        }
      });
    }
  }, [heart]);

  useEffect(() => {
    const originalMaterials = originalMaterialsRef.current;
    if (heart && heart.scene) {
      const heartVisible = (layerOpacities.heart ?? 1) > 0.05;
      const ghostWalls = bloodFlowEnabled && heartVisible;
      const planes = [];
      if (clipEnabledX) {
        planeX.current.constant = clipX;
        planes.push(planeX.current);
      }
      if (clipEnabledY) {
        planeY.current.constant = clipY;
        planes.push(planeY.current);
      }
      if (clipEnabledZ) {
        planeZ.current.constant = clipZ;
        planes.push(planeZ.current);
      }

      heart.scene.traverse((child) => {
        if (child.isMesh) {
          child.visible = heartVisible;
          const anatomicalName = getAnatomicalName(child);
          const cleanChild = normalizeMeshName(anatomicalName);
          const isHeartActive = activeOrgan && (activeOrgan.toLowerCase().trim() === 'heart' || activeOrgan.toLowerCase().trim() === 'heart.heart');
          const isSelected = (activeOrgan && (isHeartActive || cleanChild === normalizeMeshName(activeOrgan) || meshNamesMatch(anatomicalName, activeOrgan))) || highlightedOrgans.some(org => normalizeMeshName(org) === cleanChild);
          const isHovered = cursorOrgans.some((o) => normalizeMeshName(o) === cleanChild) || cleanChild === normalizeMeshName(hoveredOrgan) || cleanChild === normalizeMeshName(hoveredMeshName) || meshNamesMatch(anatomicalName, hoveredOrgan) || meshNamesMatch(anatomicalName, hoveredMeshName);
          const orig = originalMaterials.get(`heart_${child.uuid}`);

          const applyPlanes = planes.length > 0 && (!activeOrgan || isSelected);
          const childPlanes = applyPlanes ? planes : null;
          child.material.clippingPlanes = childPlanes;
          if (child.customDepthMaterial) {
            if (Array.isArray(child.customDepthMaterial)) {
              child.customDepthMaterial.forEach(dm => { dm.clippingPlanes = childPlanes; });
            } else {
              child.customDepthMaterial.clippingPlanes = childPlanes;
            }
          }

          const applyStyle = (mat, origMatInfo) => {
            if (isSelected) {
              const isTrans = layerOpacities.heart < 0.99;
              if (isTrans && origMatInfo) {
                mat.color.copy(origMatInfo.color);
              } else {
                mat.color.set('#3b82f6');
              }
              mat.map = null;
              mat.normalMap = null;
              mat.bumpMap = null;
              mat.roughnessMap = null;
              mat.metalnessMap = null;
              mat.opacity = 1.0;
              mat.transparent = false;
              if ('roughness' in mat) mat.roughness = 0.4;
              if ('metalness' in mat) mat.metalness = 0.2;
              mat.needsUpdate = true;
            } else if (isHovered) {
              mat.color.set('#0ea5e9');
              mat.map = null;
              mat.normalMap = null;
              mat.bumpMap = null;
              mat.roughnessMap = null;
              mat.metalnessMap = null;
              mat.opacity = 0.95;
              mat.transparent = true;
              if ('roughness' in mat) mat.roughness = 0.3;
              if ('metalness' in mat) mat.metalness = 0.1;
              mat.needsUpdate = true;
            } else {
              if (origMatInfo) {
                mat.color.copy(origMatInfo.color);
                mat.map = origMatInfo.map;
                mat.normalMap = origMatInfo.normalMap;
                mat.bumpMap = origMatInfo.bumpMap;
                mat.roughnessMap = origMatInfo.roughnessMap;
                mat.metalnessMap = origMatInfo.metalnessMap;
                mat.opacity = origMatInfo.opacity;
                mat.transparent = origMatInfo.transparent;
                if ('roughness' in mat) mat.roughness = origMatInfo.roughness;
                if ('metalness' in mat) mat.metalness = origMatInfo.metalness;
                mat.needsUpdate = true;
              }
            }
          };
          const applyGhost = (mat) => {
            mat.depthWrite = !ghostWalls;
            if (ghostWalls) {
              mat.opacity = Math.min(mat.opacity, BLOOD_FLOW_GHOST_OPACITY);
              mat.transparent = true;
            }
            mat.needsUpdate = true;
          };

          if (Array.isArray(child.material)) {
            child.material.forEach((mat, idx) => {
              const origMatInfo = orig && orig.isArray ? orig.materials[idx] : null;
              applyStyle(mat, origMatInfo);
              applyGhost(mat);
            });
          } else {
            applyStyle(child.material, orig);
            applyGhost(child.material);
          }
        }
      });
    }
    return () => {
      if (!heart || !heart.scene) return;
      heart.scene.traverse((child) => {
        if (!child.isMesh) return;
        const restore = (mat, origMatInfo) => {
          if (!mat) return;
          if (origMatInfo) {
            mat.opacity = origMatInfo.opacity ?? 1.0;
            mat.transparent = origMatInfo.transparent ?? false;
            mat.depthWrite = origMatInfo.depthWrite ?? true;
          }
          mat.needsUpdate = true;
        };
        if (Array.isArray(child.material)) {
          const orig = originalMaterials.get(`heart_${child.uuid}`);
          child.material.forEach((mat, idx) => restore(mat, orig && orig.isArray ? orig.materials[idx] : null));
        } else {
          restore(child.material, originalMaterials.get(`heart_${child.uuid}`));
        }
      });
    };
  }, [heart, activeOrgan, hoveredOrgan, hoveredMeshName, highlightedOrgans, cursorOrgans, layerOpacities, clipX, clipY, clipZ, clipEnabledX, clipEnabledY, clipEnabledZ, bloodFlowEnabled]);

  return (
    <group>
      <primitive
        object={heart.scene}
        onPointerMove={(e) => handleHeartPointerMove(e, setHoveredMeshName, onHoverOrgan)}
        onPointerOut={(e) => handleHeartPointerOut(e, setHoveredMeshName, onHoverOrgan)}
        onClick={(e) => handleHeartPointerClick(e, onSelectOrgan)}
      />
      {showCardio && cardio && (
        <HeartColorMatcher heartScene={heart.scene} cardio={cardio} originalMaterialsRef={originalMaterialsRef} />
      )}
    </group>
  );
}

// Medical-grade biological realistic coloration and PBR material properties for Muscular System structures
function getMuscularBiologicalMaterial(meshName = '') {
  const n = (meshName || '').toLowerCase().replace(/[_.]/g, ' ');

  // 1. Synovial Bursae (cushioning fluid-filled friction pads: subtendinous/prepatellar bursae)
  if (n.includes('bursa')) {
    return { color: '#bfdbfe', roughness: 0.20, metalness: 0.10, transparent: true, opacity: 0.85 };
  }

  // 2. Synovial Tendon Sheaths (lubricated double-layered tubular sheaths)
  if (n.includes('tendon sheath')) {
    return { color: '#e0f2fe', roughness: 0.22, metalness: 0.08, transparent: true, opacity: 0.88 };
  }

  // 3. Dense Fibrous Aponeuroses & Large Tendons (calcaneal/Achilles tendon, galea aponeurotica, plantar/palmar fascia)
  if (
    n.includes('aponeurosis') || n.includes('calcaneal tendon') ||
    n.includes('tendon of') || n.includes('intermediate tendon') ||
    n.includes('tendinous arch')
  ) {
    return { color: '#f1f5f9', roughness: 0.24, metalness: 0.06, transparent: false, opacity: 1.0, isTendon: true };
  }

  // 4. Cartilaginous & Fibrous Pulleys / Rings (Annulus of Zinn, Trochlea)
  if (n.includes('tendinous ring') || n.includes('trochlea')) {
    return { color: '#eef2f6', roughness: 0.24, metalness: 0.05, transparent: false, opacity: 1.0, isTendon: true };
  }

  // 5. Tarsal Plates (Eyelid fibrous connective tissue plates)
  if (n.includes('tarsus')) {
    return { color: '#ded8ce', roughness: 0.40, metalness: 0.0, transparent: false, opacity: 1.0 };
  }

  // 6. Extraocular eye muscles (Recti, Obliques, Levator palpebrae: delicate motor crimson)
  if (
    n.includes('rectus muscle') || n.includes('oblique muscle') ||
    n.includes('levator palpebrae')
  ) {
    return { color: '#a3342e', roughness: 0.40, metalness: 0.03, transparent: false, opacity: 1.0, isStriated: true };
  }

  // 7. Facial Mimetic & Pharyngeal muscles (thin superficial muscle sheets: warm rose-crimson)
  if (
    n.includes('frontalis') || n.includes('occipitalis') || n.includes('orbicularis') ||
    n.includes('nasalis') || n.includes('zygomaticus') || n.includes('buccinator') ||
    n.includes('mentalis') || n.includes('platysma') || n.includes('auricularis') ||
    n.includes('risorius') || n.includes('depressor') || n.includes('levator labii') ||
    n.includes('temporoparietalis') || n.includes('tongue') || n.includes('pharyngeus') ||
    n.includes('palatopharyngeus') || n.includes('salpingopharyngeus')
  ) {
    return { color: '#ba4842', roughness: 0.44, metalness: 0.02, transparent: false, opacity: 1.0, isStriated: true };
  }

  // 8. Deep Postural / Slow-Twitch High-Myoglobin Type I Muscles (deep dark mahogany-red)
  if (
    n.includes('erector spinae') || n.includes('spinalis') || n.includes('longissimus') ||
    n.includes('iliocostalis') || n.includes('multifidus') || n.includes('rotatores') ||
    n.includes('soleus') || n.includes('psoas') || n.includes('diaphragm') ||
    n.includes('interspinales') || n.includes('intertransversarii') || n.includes('quadratus lumborum')
  ) {
    return { color: '#872420', roughness: 0.42, metalness: 0.03, transparent: false, opacity: 1.0, isStriated: true };
  }

  // 9. Standard Striated Skeletal Muscle Bellies (Pectorals, Biceps, Deltoid, Quads, Hamstrings, Gluteals, etc.)
  return { color: '#a3352f', roughness: 0.41, metalness: 0.03, transparent: false, opacity: 1.0, isStriated: true };
}

// Medical atlas standard biological coloration for Muscle Insertions & Origins
function getMuscularInsertionBiologicalMaterial(meshName = '', object = null) {
  const matName = (object?.material?.name || '').toLowerCase();
  const isOriginByMat = matName.startsWith('origin');
  const isEndByMat = matName.startsWith('end');
  const isOriginByName =
    /\.o(\d*[lr]|$)/i.test(meshName) ||
    /[._\s)]o\d*[lr]?$/i.test(meshName) ||
    meshName.includes('(Origin)');

  if (isOriginByMat || (!isEndByMat && isOriginByName)) {
    // Muscle Origins (Punctum fixum / proximal bony anchor): Vivid Anatomical Crimson Carmine Red
    return { color: '#dc2626', roughness: 0.28, metalness: 0.05, transparent: false, opacity: 1.0 };
  }
  // Muscle Insertions (Punctum mobile / distal tendinous attachment): Vivid Anatomical Cobalt Blue
  return { color: '#2563eb', roughness: 0.28, metalness: 0.05, transparent: false, opacity: 1.0 };
}

// Medical-grade biological realistic coloration and PBR properties for all visceral organs
function getVisceralBiologicalMaterial(meshName, object = null, matName = '') {
  let combinedNames = [meshName || ''];
  if (object) {
    let p = object.parent;
    while (p && p.name && p.name !== 'Scene' && p.name !== 'Scene001') {
      combinedNames.push(p.name);
      p = p.parent;
    }
    if (object.material) {
      if (Array.isArray(object.material)) {
        object.material.forEach(m => m && m.name && combinedNames.push(m.name));
      } else if (object.material.name) {
        combinedNames.push(object.material.name);
      }
    }
  }
  if (matName) combinedNames.push(matName);
  const n = combinedNames.join(' ').toLowerCase().replace(/[_.]/g, ' ');

  // 1. URINARY SYSTEM
  if (n.includes('kidney') && !n.includes('renal pelvis')) {
    // Renal cortex & capsule: deep rich mahogany red-brown
    return { color: '#781818', roughness: 0.32, metalness: 0.05 };
  }
  if (n.includes('renal pelvis') || n.includes('calyx')) {
    // Renal pelvis mucosa: pale mucosal cream-beige
    return { color: '#e5dcce', roughness: 0.42, metalness: 0.0 };
  }
  if (n.includes('ureter')) {
    // Ureters: smooth fibromuscular tubular ivory-buff with visible contrast
    return { color: '#d8c8a8', roughness: 0.38, metalness: 0.0 };
  }
  if (n.includes('bladder') && !n.includes('gall')) {
    // Urinary bladder: thick muscular detrusor wall & urothelium
    return { color: '#b3473b', roughness: 0.40, metalness: 0.05 };
  }
  if (n.includes('urethra')) {
    // Urethra: mucosal urothelial pink-beige
    return { color: '#c86d63', roughness: 0.42, metalness: 0.0 };
  }

  // 2. REPRODUCTIVE SYSTEM (MALE & FEMALE)
  if (n.includes('testis') || n.includes('testes') || n.includes('testic') || n.includes('orch') || n.includes('scrot')) {
    // Testes: glistening vascular rose-pink tunica albuginea
    return { color: '#e17a8e', roughness: 0.28, metalness: 0.05 };
  }
  if (n.includes('epididym')) {
    // Epididymis: lobulated warm golden-tan
    return { color: '#d97706', roughness: 0.40, metalness: 0.0 };
  }
  if (n.includes('ductus') || n.includes('deferens') || n.includes('vas deferens')) {
    // Ductus (Vas) Deferens: smooth glistening cord-like ivory white
    return { color: '#fef08a', roughness: 0.28, metalness: 0.05 };
  }
  if (n.includes('seminal')) {
    // Seminal Vesicles / Glands: lobulated golden amber-tan
    return { color: '#ca8a04', roughness: 0.38, metalness: 0.0 };
  }
  if (n.includes('prostate')) {
    // Prostate Gland: firm fibromuscular glandular walnut-tan
    return { color: '#84522d', roughness: 0.42, metalness: 0.05 };
  }
  if (n.includes('ejaculatory')) {
    // Ejaculatory Ducts: delicate ductal beige
    return { color: '#e0d0bc', roughness: 0.38, metalness: 0.0 };
  }
  if (n.includes('glans penis') || n.includes('penis')) {
    // Glans Penis: delicate vascular mucosal rose-pink
    return { color: '#ba4052', roughness: 0.30, metalness: 0.05 };
  }
  if (n.includes('corpus cavernosum')) {
    // Corpus Cavernosum: rich cavernous vascular deep crimson
    return { color: '#7d1c2c', roughness: 0.38, metalness: 0.08 };
  }
  if (n.includes('corpus spongiosum')) {
    // Corpus Spongiosum: spongy erectile vascular rose-red
    return { color: '#942a3c', roughness: 0.36, metalness: 0.05 };
  }
  if (n.includes('uterus') || n.includes('womb') || n.includes('myometri') || n.includes('endometri')) {
    // Uterus: thick muscular rose-red
    return { color: '#c75d6e', roughness: 0.35, metalness: 0.02 };
  }
  if (n.includes('ovary') || n.includes('ovaries')) {
    // Ovaries: delicate pearlescent pinkish-white
    return { color: '#df9aa6', roughness: 0.32, metalness: 0.05 };
  }
  if (n.includes('uterine tube') || n.includes('fallopian') || n.includes('salpinx')) {
    // Fallopian tubes: delicate tubular rose-pink
    return { color: '#d4808c', roughness: 0.36, metalness: 0.0 };
  }
  if (n.includes('vagina') || n.includes('vulva')) {
    // Vagina: mucosal rose
    return { color: '#bf5868', roughness: 0.38, metalness: 0.0 };
  }

  // 3. RESPIRATORY SYSTEM (AIRWAYS, LUNGS & ITS SUPPLIES)
  if (n.includes('epiglott') || n.includes('cricoid') || n.includes('arytenoid') || n.includes('thyroid cartilage') || n.includes('larynx') || n.includes('vocal')) {
    // Epiglottis & Laryngeal Cartilages: glistening hyaline & elastic pale sky-blue cartilage
    return { color: '#93c5fd', roughness: 0.28, metalness: 0.08 };
  }
  if (n.includes('trachea')) {
    // Trachea: hyaline cartilaginous rings with vivid cyan-blue sheen
    return { color: '#38bdf8', roughness: 0.30, metalness: 0.08 };
  }
  if (n.includes('bronch') || n.includes('carina')) {
    // Bronchial Tree & Segmental Airway Supplies: vivid branching blue-cyan
    return { color: '#0ea5e9', roughness: 0.32, metalness: 0.08 };
  }
  if (n.includes('lung') || n.includes('pulmo') || n.includes('lobe') || n.includes('alveol')) {
    // Lungs (all lobes): rich warm biological spongy lung pink-red
    return { color: '#d2584e', roughness: 0.42, metalness: 0.0 };
  }
  if (n.includes('pleura')) {
    // Pleura: glistening serous membrane
    return { color: '#d8e6eb', roughness: 0.25, metalness: 0.05 };
  }

  // 4. ENDOCRINE GLANDS
  if (n.includes('parathyroid')) {
    // Parathyroid Glands: small ochre/mustard-gold glands
    return { color: '#d49b2a', roughness: 0.42, metalness: 0.0 };
  }
  if (n.includes('thyroid gland') || n.includes('thyroid')) {
    // Thyroid Gland: highly vascular brownish-red / thyroid amber-crimson
    return { color: '#982e22', roughness: 0.36, metalness: 0.05 };
  }
  if (n.includes('suprarenal') || n.includes('adrenal')) {
    // Suprarenal (Adrenal) Glands: rich golden-yellow / ochre adrenal cortex
    return { color: '#dca82a', roughness: 0.38, metalness: 0.0 };
  }
  if (n.includes('hypophysis') || n.includes('pituitary') || n.includes('pineal')) {
    // Pituitary & Pineal: delicate neuro-endocrine pinkish-tan
    return { color: '#bf7c85', roughness: 0.38, metalness: 0.0 };
  }
  if (n.includes('thymus')) {
    // Thymus: lymphoid pale yellowish-pink
    return { color: '#e0a899', roughness: 0.40, metalness: 0.0 };
  }

  // 5. DIGESTIVE TRACT & ACCESSORIES
  if (n.includes('gallbladder') || n.includes('bile duct')) {
    // Biliary System: vivid bile/emerald olive green
    return { color: '#3b7024', roughness: 0.32, metalness: 0.05 };
  }
  if (n.includes('pancreas') && !n.includes('duct')) {
    // Pancreas: lobulated creamy-buff tan
    return { color: '#d49654', roughness: 0.42, metalness: 0.0 };
  }
  if (n.includes('pancreatic duct')) {
    return { color: '#ede2d2', roughness: 0.38, metalness: 0.0 };
  }
  if (n.includes('liver') || n.includes('segment of liver') || n.startsWith('organ')) {
    // Liver parenchyma: rich deep hepatic reddish-brown
    return { color: '#7a2418', roughness: 0.34, metalness: 0.05 };
  }
  if (n.includes('stomach') || n.includes('gaster') || n.includes('fundus') || n.includes('pylor') || n.includes('cardia')) {
    // Stomach: muscular mucosal warm gastric pink-red
    return { color: '#d96b60', roughness: 0.36, metalness: 0.02 };
  }
  if (n.includes('esophag') || n.includes('oesophag') || n.includes('pharynx')) {
    // Esophagus & Pharyngeal tube: fibromuscular pink
    return { color: '#c86d63', roughness: 0.38, metalness: 0.0 };
  }
  if (n.includes('duoden') || n.includes('jejun') || n.includes('ileum') || n.includes('small intestine')) {
    // Small Intestine: rich warm mucosal salmon pink
    return { color: '#e89582', roughness: 0.34, metalness: 0.02 };
  }
  if (n.includes('colon') || n.includes('cecum') || n.includes('caecum') || n.includes('rectum') || n.includes('large intestine') || n.includes('intestine')) {
    // Large Intestine / Colon: muscular reddish-tan
    return { color: '#b3594d', roughness: 0.38, metalness: 0.02 };
  }
  if (n.includes('spleen') || n.includes('lien')) {
    // Spleen: deep vascular splenic maroon
    return { color: '#5c1c24', roughness: 0.32, metalness: 0.05 };
  }
  if (n.includes('parotid') || n.includes('submandibular') || n.includes('sublingual') || n.includes('salivary')) {
    // Salivary Glands: lobulated warm glandular buff
    return { color: '#d49265', roughness: 0.40, metalness: 0.0 };
  }
  if (n.includes('tongue') || n.includes('palate')) {
    // Tongue & Oral Cavity: vascular mucosal red-pink
    return { color: '#c94252', roughness: 0.38, metalness: 0.02 };
  }
  if (n.includes('omentum') || n.includes('mesentery') || n.includes('mesocolon') || n.includes('peritoneum')) {
    // Peritoneal adipose / fatty fold: translucent golden cream
    return { color: '#ecdca8', roughness: 0.50, metalness: 0.0 };
  }
  if (n.includes('taenia')) {
    // Colonic Taenia bands: glistening longitudinal ivory-band
    return { color: '#e8dfd0', roughness: 0.38, metalness: 0.0 };
  }
  if (n.includes('appendix')) {
    return { color: '#c97262', roughness: 0.40, metalness: 0.0 };
  }
  if (n.includes('cartilage')) {
    return { color: '#d5e9f0', roughness: 0.30, metalness: 0.08 };
  }
  if (n.includes('ligament')) {
    return { color: '#ccfff7', roughness: 0.35, metalness: 0.05 };
  }
  if (n.includes('mucosa')) {
    return { color: '#d96b60', roughness: 0.36, metalness: 0.02 };
  }

  return null;
}

function HeartModel({ showHeart, ...props }) {
  if (!showHeart) return null;
  return <HeartPrimitive {...props} />;
}

// Smooth skin bridge tucked into the axillary crease on each side. The body
// model ships regional surface patches without an axillary patch, which leaves
// a visible mesh break between the upper arm and the lateral thorax patches.
const AXILLARY_FILL_SITES = [
  { side: 'l', center: [0.154, 1.265, -0.026], radii: [0.032, 0.108, 0.070], rotY: 8, rotZ: -12 },
  { side: 'r', center: [-0.154, 1.265, -0.026], radii: [0.032, 0.108, 0.070], rotY: -8, rotZ: 12 },
];

export function Model({
  activeOrgan,
  onSelectOrgan,
  highlightedOrgans = [],
  cursorOrgans = [],
  mirrorXIds = null,
  showBody = true,
  showSkeleton = true,
  showCardio = true,
  showHeart = true,
  showNervous = true,
  showVisceral = true,
  showMuscular = false,
  showMuscularInsertions = false,
  showLayerExplosion = false,
  nervousSubsystems = {
    brain: true,
    cranialNerves: true,
    spinalCord: true,
    peripheralNerves: true,
    autonomic: true,
    specialSenses: true
  },
  visceralSubsystems = {
    digestive: true,
    respiratory: true,
    urinary: true,
    endocrine: true,
    reproductive: true
  },
  heartbeatActive = false,
  heartbeatBpm = 72,
  bloodFlowEnabled = false,
  breathingActive = false,
  breathingRate = 14,
  layerOpacities = { body: 0.15, skeleton: 1.0, cardio: 1.0, heart: 1.0, nervous: 1.0, visceral: 1.0, muscular: 1.0, muscularInsertions: 1.0 },
  clipX = 0,
  clipY = 0,
  clipZ = 0,
  clipEnabledX = false,
  clipEnabledY = false,
  clipEnabledZ = false,
  enableArrhythmia = 'none',
  jawSpeechActive = false,
  jawSpeechPhoneme = 'sentence',
  jawSpeechAngle = 0,
  skeletonTrainingState = null
}) {
  // Setup shared shader uniforms for global sync
  const globalUniformsRef = useRef({
    uTime: { value: 0 },
    uGenderMorph: { value: 0 },
    uClipX: { value: 0 },
    uClipY: { value: 0 },
    uClipZ: { value: 0 },
    uClipEnabledX: { value: 0 },
    uClipEnabledY: { value: 0 },
    uClipEnabledZ: { value: 0 },
    uClipGlowColor: { value: new THREE.Color('#06b6d4') }
  });

  const planeX = useRef(new THREE.Plane(new THREE.Vector3(1, 0, 0), 0));
  const planeY = useRef(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0));
  const planeZ = useRef(new THREE.Plane(new THREE.Vector3(0, 0, 1), 0));

  // Custom compiled shader wrapper (clean standard clipping without artificial light fringes)
  const compileCustomShader = (material) => {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = globalUniformsRef.current.uTime;
      shader.uniforms.uGenderMorph = globalUniformsRef.current.uGenderMorph;
      shader.uniforms.uClipX = globalUniformsRef.current.uClipX;
      shader.uniforms.uClipY = globalUniformsRef.current.uClipY;
      shader.uniforms.uClipZ = globalUniformsRef.current.uClipZ;
      shader.uniforms.uClipEnabledX = globalUniformsRef.current.uClipEnabledX;
      shader.uniforms.uClipEnabledY = globalUniformsRef.current.uClipEnabledY;
      shader.uniforms.uClipEnabledZ = globalUniformsRef.current.uClipEnabledZ;
    };
  };

  // Custom skin Fresnel / Rim-lit Glowing Material
  const fresnelMatRef = useRef(new THREE.ShaderMaterial({
    vertexShader: FresnelShader.vertexShader,
    fragmentShader: FresnelShader.fragmentShader,
    uniforms: {
      uColor: { value: new THREE.Color('#06b6d4') },
      uOpacity: { value: 0.15 },
      uFresnelBias: { value: 0.05 },
      uFresnelScale: { value: 0.95 },
      uFresnelPower: { value: 3.0 },
      uGenderMorph: { value: 0.0 },
      uClipX: { value: 0 },
      uClipY: { value: 0 },
      uClipZ: { value: 0 },
      uClipEnabledX: { value: 0 },
      uClipEnabledY: { value: 0 },
      uClipEnabledZ: { value: 0 },
      uClipGlowColor: { value: new THREE.Color('#06b6d4') }
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide
  }));

  // Load the glTF models from the public directory.
  // Body is the default view and small enough to load eagerly. Every other
  // layer is fetched by a <GlbLayer> only after its switch is turned on.
  const { scene } = useGLTF(getGlbUrl('human_model.glb'));
  // Hover is transient interaction state: read it from the store so pointer
  // moves re-render the scene, not App.jsx.
  const hoveredOrgan = useAtlasStore((s) => s.hoveredOrgan);
  const onHoverOrgan = useAtlasStore((s) => s.setHoveredOrgan);

  const [layerScenes, setLayerScenes] = useState({});
  const registerLayer = useCallback((layer, loadedScene) => {
    setLayerScenes((prev) => (prev[layer] === loadedScene ? prev : { ...prev, [layer]: loadedScene }));
  }, []);

  // Wrappers keep the existing `skeleton && skeleton.scene` / dependency arrays
  // working, while staying referentially stable between renders.
  const skeleton = useMemo(() => (layerScenes.skeleton ? { scene: layerScenes.skeleton } : null), [layerScenes.skeleton]);
  const cardio = useMemo(() => (layerScenes.cardio ? { scene: layerScenes.cardio } : null), [layerScenes.cardio]);
  const nervous = useMemo(() => (layerScenes.nervous ? { scene: layerScenes.nervous } : null), [layerScenes.nervous]);
  const visceral = useMemo(() => (layerScenes.visceral ? { scene: layerScenes.visceral } : null), [layerScenes.visceral]);
  const muscular = useMemo(() => (layerScenes.muscular ? { scene: layerScenes.muscular } : null), [layerScenes.muscular]);
  const muscularInsertions = useMemo(() => (layerScenes.muscularInsertions ? { scene: layerScenes.muscularInsertions } : null), [layerScenes.muscularInsertions]);

  const [hoveredMeshName, setHoveredMeshName] = useState(null);
  const modelRef = useRef();

  // Viewport presence state for smooth recovery to neutral gaze on pointer leave
  const isMouseInViewportRef = useRef(true);

  // Procedural micro-saccades generator for authentic human gaze presence
  const microSaccadeRef = useRef({
    timer: 0,
    interval: 2.0,
    offsetYaw: 0,
    offsetPitch: 0
  });

  // Ref to store eye tracking data, eyeball centers, quaternions, pupil scale & original transforms
  const eyeTrackingRef = useRef({
    leftEyeMeshes: [],
    rightEyeMeshes: [],
    leftPupils: [],
    rightPupils: [],
    nerveMeshes: [],
    leftCenterWorld: new THREE.Vector3(),
    rightCenterWorld: new THREE.Vector3(),
    currentQuatLeft: new THREE.Quaternion(),
    currentQuatRight: new THREE.Quaternion(),
    currentPupilScale: 0.5,
    originalTransforms: new Map(),
    initialized: false
  });

  // Stores initial rest positions of all layered meshes
  const meshOriginalPositionsRef = useRef(new Map());

  // Ref to store lung meshes, original transforms, and breathing expansion phase
  const lungAnimationRef = useRef({
    initialized: false,
    leftLungMeshes: [],
    rightLungMeshes: [],
    bronchialMeshes: [],
    originalTransforms: new Map(), // mesh.id -> { position: Vector3, scale: Vector3 }
    breathingPhase: 0,
    currentFactor: 0
  });

  // Ref to store skeleton mandible and lower teeth meshes for synchronous articulation
  const mandibleAnimationRef = useRef({
    initialized: false,
    meshes: [], // Array of { mesh, origPos, origQuat, origScale }
    currentAngle: 0,
    currentTransY: 0,
    currentTransZ: 0,
    currentLateral: 0,
    currentYaw: 0,
    time: 0
  });

  // Ref to store facial skin meshes (lips, chin, cheeks, eyelids) for realistic human elastic deformation
  const facialSkinAnimationRef = useRef({
    initialized: false,
    eyelidMeshes: [], // Array of { mesh, origPos, origQuat, origScale, isLeft }
    jawSkinMeshes: [], // Array of { mesh, origPos, origQuat, origScale, weight }
    chestSkinMeshes: [], // Array of { mesh, origPos, origQuat, origScale, isLeft }
    blinkTime: 0,
    blinkInterval: 3.5
  });

  useEffect(() => {
    const handleMouseLeave = () => { isMouseInViewportRef.current = false; };
    const handleMouseEnter = () => { isMouseInViewportRef.current = true; };

    window.addEventListener('mouseleave', handleMouseLeave);
    window.addEventListener('mouseout', (e) => {
      if (!e.relatedTarget && !e.toElement) isMouseInViewportRef.current = false;
    });
    window.addEventListener('mouseenter', handleMouseEnter);
    window.addEventListener('blur', handleMouseLeave);
    window.addEventListener('focus', handleMouseEnter);

    return () => {
      window.removeEventListener('mouseleave', handleMouseLeave);
      window.removeEventListener('mouseenter', handleMouseEnter);
      window.removeEventListener('blur', handleMouseLeave);
      window.removeEventListener('focus', handleMouseEnter);
    };
  }, []);

  // Slow continuous rotation in Y direction and elastic heartbeat animation
  useFrame((state, delta) => {
    // Update global uniforms
    globalUniformsRef.current.uTime.value = state.clock.getElapsedTime();
    
    
    // Update clipping constants
    globalUniformsRef.current.uClipX.value = clipX;
    globalUniformsRef.current.uClipY.value = clipY;
    globalUniformsRef.current.uClipZ.value = clipZ;
    globalUniformsRef.current.uClipEnabledX.value = clipEnabledX ? 1.0 : 0.0;
    globalUniformsRef.current.uClipEnabledY.value = clipEnabledY ? 1.0 : 0.0;
    globalUniformsRef.current.uClipEnabledZ.value = clipEnabledZ ? 1.0 : 0.0;

    if (fresnelMatRef.current) {
      fresnelMatRef.current.uniforms.uOpacity.value = layerOpacities.body;
      fresnelMatRef.current.uniforms.uClipX.value = clipX;
      fresnelMatRef.current.uniforms.uClipY.value = clipY;
      fresnelMatRef.current.uniforms.uClipZ.value = clipZ;
      fresnelMatRef.current.uniforms.uClipEnabledX.value = clipEnabledX ? 1.0 : 0.0;
      fresnelMatRef.current.uniforms.uClipEnabledY.value = clipEnabledY ? 1.0 : 0.0;
      fresnelMatRef.current.uniforms.uClipEnabledZ.value = clipEnabledZ ? 1.0 : 0.0;
    }

    // 1. Model turntable rotation (paused when an organ is actively selected or layer explosion is active)
    if (modelRef.current && !activeOrgan && !showLayerExplosion) {
      modelRef.current.rotation.x = 0;
      modelRef.current.rotation.z = 0;
      modelRef.current.rotation.y += delta * 0.15;
    } else if (modelRef.current && showLayerExplosion) {
      // Hold fixed orientation during stratified layer inspection
      modelRef.current.rotation.x = 0;
      modelRef.current.rotation.z = 0;
    }

    // 2. Layer Explosion Smooth Mesh Displacement
    if (nervous && nervous.scene) {
      nervous.scene.traverse((child) => {
        if (child.isMesh) {
          const offset = getLayerExplosionOffset(child.name, child);
          if (offset) {
            if (!meshOriginalPositionsRef.current.has(child.id)) {
              meshOriginalPositionsRef.current.set(child.id, child.position.clone());
            }
            const orig = meshOriginalPositionsRef.current.get(child.id);
            const targetPos = showLayerExplosion ? orig.clone().add(offset) : orig;
            child.position.lerp(targetPos, Math.min(1.0, delta * 6.0));
          }
        }
      });
    }

    // Heartbeat animation is handled via HeartPrimitive custom shaders

    // 3. Real-Time 3D Ocular Dynamics, Pupillary Accommodation & Bio-Electric Pulse Sync
    if (showNervous && eyeTrackingRef.current.initialized && !showLayerExplosion) {
      const {
        leftEyeMeshes,
        rightEyeMeshes,
        leftPupils,
        rightPupils,
        nerveMeshes,
        leftCenterWorld,
        rightCenterWorld,
        originalTransforms
      } = eyeTrackingRef.current;

      // Update procedural micro-saccades (subtle random micro-jitters of ~0.5° every 1.5s--2.5s)
      microSaccadeRef.current.timer += delta;
      if (microSaccadeRef.current.timer >= microSaccadeRef.current.interval) {
        microSaccadeRef.current.timer = 0;
        microSaccadeRef.current.interval = 1.5 + Math.random() * 1.0;
        microSaccadeRef.current.offsetYaw = (Math.random() - 0.5) * 0.0174; // +/- 0.5° in radians
        microSaccadeRef.current.offsetPitch = (Math.random() - 0.5) * 0.0174; // +/- 0.5° in radians
      }

      // Dynamically update left & right eye centers in world space
      if (leftEyeMeshes.length > 0) {
        const bL = new THREE.Box3();
        leftEyeMeshes.forEach(m => bL.expandByObject(m));
        bL.getCenter(leftCenterWorld);
      }
      if (rightEyeMeshes.length > 0) {
        const bR = new THREE.Box3();
        rightEyeMeshes.forEach(m => bR.expandByObject(m));
        bR.getCenter(rightCenterWorld);
      }

      const targetQuatL = new THREE.Quaternion();
      const targetQuatR = new THREE.Quaternion();
      let targetPupilScale = 0.5; // Baseline resting pupil size

      // Viewport recovery: Track cursor target if mouse is inside window; otherwise smoothly return to neutral gaze
      if (isMouseInViewportRef.current) {
        // Unproject mouse cursor (state.pointer) to 3D world target position
        const mouseVec = new THREE.Vector3(state.pointer.x, state.pointer.y, 0.5);
        mouseVec.unproject(state.camera);
        const rayDir = mouseVec.sub(state.camera.position).normalize();

        const focusPlaneDistance = state.camera.position.distanceTo(leftCenterWorld);
        const targetWorldPos = state.camera.position.clone().add(rayDir.multiplyScalar(focusPlaneDistance));

        // Model quaternion for orientation compensation
        const modelInvQuat = modelRef.current ? modelRef.current.quaternion.clone().invert() : new THREE.Quaternion();

        // Independent Ocular LookAt Orientation for Left Eye (eye_L)
        const dirL = targetWorldPos.clone().sub(leftCenterWorld).normalize();
        const localDirL = dirL.applyQuaternion(modelInvQuat);
        let yawL = Math.atan2(localDirL.x, localDirL.z);
        let pitchL = Math.atan2(-localDirL.y, Math.hypot(localDirL.x, localDirL.z));

        // Independent Ocular LookAt Orientation for Right Eye (eye_R)
        const dirR = targetWorldPos.clone().sub(rightCenterWorld).normalize();
        const localDirR = dirR.applyQuaternion(modelInvQuat);
        let yawR = Math.atan2(localDirR.x, localDirR.z);
        let pitchR = Math.atan2(-localDirR.y, Math.hypot(localDirR.x, localDirR.z));

        // Add procedural micro-saccades for living human gaze presence
        yawL += microSaccadeRef.current.offsetYaw;
        pitchL += microSaccadeRef.current.offsetPitch;
        yawR += microSaccadeRef.current.offsetYaw;
        pitchR += microSaccadeRef.current.offsetPitch;

        // Physiological rotation limits:
        // Horizontal yaw: +/- 35° (adduction/abduction limits)
        // Vertical pitch: -25° down to +30° up
        const maxYaw = (35 * Math.PI) / 180;
        const minPitch = (-25 * Math.PI) / 180;
        const maxPitch = (30 * Math.PI) / 180;

        yawL = THREE.MathUtils.clamp(yawL, -maxYaw, maxYaw);
        pitchL = THREE.MathUtils.clamp(pitchL, minPitch, maxPitch);
        yawR = THREE.MathUtils.clamp(yawR, -maxYaw, maxYaw);
        pitchR = THREE.MathUtils.clamp(pitchR, minPitch, maxPitch);

        targetQuatL.setFromEuler(new THREE.Euler(pitchL, yawL, 0, 'YXZ'));
        targetQuatR.setFromEuler(new THREE.Euler(pitchR, yawR, 0, 'YXZ'));

        // 3D Euclidean Distance calculation: d = sqrt((dx)^2 + (dy)^2 + (dz)^2)
        const d = leftCenterWorld.distanceTo(targetWorldPos);

        // Near Object (d < 0.6m): Pupillary Constriction (Miosis) -> S = 0.35 (sharp aperture for depth of field)
        // Far Object (d > 2.5m): Pupillary Dilation (Mydriasis) -> S = 1.0 (1.45x expanded aperture)
        if (d <= 0.6) {
          targetPupilScale = 0.35;
        } else if (d >= 2.5) {
          targetPupilScale = 1.0;
        } else {
          const t = (d - 0.6) / 1.9;
          const smoothT = t * t * (3.0 - 2.0 * t);
          targetPupilScale = THREE.MathUtils.lerp(0.35, 1.0, smoothT);
        }
      }

      // Slerp quaternions with realistic human saccadic responsiveness (~0.10 damping)
      eyeTrackingRef.current.currentQuatLeft.slerp(targetQuatL, 1 - Math.exp(-11 * delta));
      eyeTrackingRef.current.currentQuatRight.slerp(targetQuatR, 1 - Math.exp(-11 * delta));

      // Damped pupil scale transition mirroring parasympathetic/sympathetic latency (T_reaction ~ 180ms-240ms)
      const prevPupilScale = eyeTrackingRef.current.currentPupilScale;
      eyeTrackingRef.current.currentPupilScale = THREE.MathUtils.damp(
        prevPupilScale,
        targetPupilScale,
        5.5,
        delta
      );

      // Apply rotations around eyeball centers
      const qL = eyeTrackingRef.current.currentQuatLeft;
      leftEyeMeshes.forEach((mesh) => {
        const orig = originalTransforms.get(mesh.uuid);
        if (orig) mesh.quaternion.copy(orig.quaternion).premultiply(qL);
      });

      const qR = eyeTrackingRef.current.currentQuatRight;
      rightEyeMeshes.forEach((mesh) => {
        const orig = originalTransforms.get(mesh.uuid);
        if (orig) mesh.quaternion.copy(orig.quaternion).premultiply(qR);
      });

      // Apply biological pupil dilation/constriction scale
      const pScale = eyeTrackingRef.current.currentPupilScale;
      [...leftPupils, ...rightPupils].forEach((mesh) => {
        const orig = originalTransforms.get(mesh.uuid);
        if (orig) mesh.scale.copy(orig.scale).multiplyScalar(pScale);
      });

      // Bio-Electric Pulse Wave Synchronization along Optic (CN II) & Oculomotor (CN III) Pathways
      if (nerveMeshes && nerveMeshes.length > 0) {
        const isPupilChanging = Math.abs(targetPupilScale - prevPupilScale) > 0.005;
        const pulsePhase = state.clock.elapsedTime * 7.0;

        nerveMeshes.forEach((mesh, idx) => {
          if (mesh.material && mesh.material.color) {
            const wave = Math.sin(pulsePhase - idx * 0.7) * 0.5 + 0.5;
            const baseColor = new THREE.Color('#facc15'); // Anatomical nerve gold
            const pulseColor = new THREE.Color('#38bdf8'); // Bio-electric cyan

            if (isPupilChanging || activeOrgan?.toLowerCase().includes('optic') || activeOrgan?.toLowerCase().includes('oculomotor') || activeOrgan?.toLowerCase().includes('nervous')) {
              mesh.material.color.lerpColors(baseColor, pulseColor, wave * 0.75);
              mesh.material.roughness = 0.25;
            } else {
              mesh.material.color.lerp(baseColor, delta * 3.0);
              mesh.material.roughness = 0.35;
            }
          }
        });
      }
    } else if (eyeTrackingRef.current.initialized && eyeTrackingRef.current.currentPupilScale !== 0.5) {
      // Smooth reset to neutral gaze and baseline pupil size when Nervous layer is deactivated
      const { leftEyeMeshes, rightEyeMeshes, leftPupils, rightPupils, originalTransforms } = eyeTrackingRef.current;

      const identityQuat = new THREE.Quaternion();
      eyeTrackingRef.current.currentQuatLeft.slerp(identityQuat, 1 - Math.exp(-10 * delta));
      eyeTrackingRef.current.currentQuatRight.slerp(identityQuat, 1 - Math.exp(-10 * delta));
      eyeTrackingRef.current.currentPupilScale = THREE.MathUtils.damp(eyeTrackingRef.current.currentPupilScale, 0.5, 6.0, delta);

      const qL = eyeTrackingRef.current.currentQuatLeft;
      leftEyeMeshes.forEach((mesh) => {
        const orig = originalTransforms.get(mesh.uuid);
        if (orig) mesh.quaternion.copy(orig.quaternion).premultiply(qL);
      });

      const qR = eyeTrackingRef.current.currentQuatRight;
      rightEyeMeshes.forEach((mesh) => {
        const orig = originalTransforms.get(mesh.uuid);
        if (orig) mesh.quaternion.copy(orig.quaternion).premultiply(qR);
      });

      const pScale = eyeTrackingRef.current.currentPupilScale;
      [...leftPupils, ...rightPupils].forEach((mesh) => {
        const orig = originalTransforms.get(mesh.uuid);
        if (orig) mesh.scale.copy(orig.scale).multiplyScalar(pScale);
      });
    }

    // 4. ANATOMICALLY-CONSTRAINED LUNGS EXPANSION & CONTRACTION (BREATHING KINEMATICS)
    if (visceral && visceral.scene) {
      const la = lungAnimationRef.current;
      if (!la.initialized) {
        la.superiorRightMeshes = [];
        la.middleRightMeshes = [];
        la.inferiorRightMeshes = [];
        la.superiorLeftMeshes = [];
        la.inferiorLeftMeshes = [];
        la.bronchialMeshes = [];

        visceral.scene.traverse((child) => {
          if (child.isMesh) {
            const nameLower = (child.name || '').toLowerCase();
            const parentNameLower = (child.parent?.name || '').toLowerCase();
            const matNameLower = (child.material?.name || '').toLowerCase();
            const fullName = `${nameLower} ${parentNameLower} ${matNameLower}`;

            if (fullName.includes('lung') || fullName.includes('pulmo') || fullName.includes('lobe')) {
              // Compute local geometry bounding box center to scale strictly around local centroid
              if (child.geometry) {
                child.geometry.computeBoundingBox();
              }
              const localCenter = new THREE.Vector3();
              if (child.geometry && child.geometry.boundingBox) {
                child.geometry.boundingBox.getCenter(localCenter);
              }

              la.originalTransforms.set(child.id, {
                position: child.position.clone(),
                scale: child.scale.clone(),
                localCenter: localCenter
              });

              const isLeft = fullName.includes('left') || fullName.includes('.l') || nameLower.includes('left');
              if (isLeft) {
                if (fullName.includes('superior') || fullName.includes('upper') || fullName.includes('lingul')) {
                  la.superiorLeftMeshes.push(child);
                } else {
                  la.inferiorLeftMeshes.push(child);
                }
              } else {
                if (fullName.includes('superior') || fullName.includes('upper')) {
                  la.superiorRightMeshes.push(child);
                } else if (fullName.includes('middle')) {
                  la.middleRightMeshes.push(child);
                } else {
                  la.inferiorRightMeshes.push(child);
                }
              }
            } else if (fullName.includes('bronch') || fullName.includes('trachea')) {
              if (child.geometry) {
                child.geometry.computeBoundingBox();
              }
              const localCenter = new THREE.Vector3();
              if (child.geometry && child.geometry.boundingBox) {
                child.geometry.boundingBox.getCenter(localCenter);
              }

              la.originalTransforms.set(child.id, {
                position: child.position.clone(),
                scale: child.scale.clone(),
                localCenter: localCenter
              });
              la.bronchialMeshes.push(child);
            }
          }
        });
        la.initialized = true;
      }

      if (breathingActive) {
        const bps = (breathingRate || 14) / 60; // Breaths per second (default 14 BPM = ~0.233 Hz)
        la.breathingPhase = (la.breathingPhase + delta * bps) % 1.0;
        const p = la.breathingPhase;

        // Physiological Inspiration (0.0 to 0.40), Plateau (0.40 to 0.45), Passive Recoil (0.45 to 1.0)
        let targetFactor;
        if (p < 0.40) {
          const u = p / 0.40;
          // Smooth biological S-curve inspiration
          targetFactor = Math.sin((u * Math.PI) / 2) ** 2;
        } else if (p < 0.45) {
          // Peak tidal volume plateau
          targetFactor = 1.0;
        } else {
          // Passive elastic recoil expiration
          const u = (p - 0.45) / 0.55;
          targetFactor = Math.cos((u * Math.PI) / 2) ** 2;
        }

        // Smoothly interpolate factor for natural organic fluid motion
        la.currentFactor = THREE.MathUtils.lerp(la.currentFactor, targetFactor, Math.min(1.0, delta * 12.0));
      } else {
        // Smoothly return to resting baseline when paused
        la.currentFactor = THREE.MathUtils.lerp(la.currentFactor, 0.0, Math.min(1.0, delta * 5.0));
      }

      const f = la.currentFactor;
      if (f > 0.0001 || breathingActive) {
        // --- 1. SUPERIOR LOBES (APICAL ANCHORING - Zero upward drift, gentle upper expansion) ---
        const supScaleX = 1.0 + 0.035 * f;
        const supScaleY = 1.0 + 0.038 * f; // World Z forward (+Y local)
        const supScaleZ = 1.0 + 0.022 * f; // World Y height (+Z local)

        // Superior Right Lobe (+X lateral, stable Y, +Z forward)
        la.superiorRightMeshes?.forEach((mesh) => {
          const orig = la.originalTransforms.get(mesh.id);
          if (orig) {
            mesh.scale.set(orig.scale.x * supScaleX, orig.scale.y * supScaleY, orig.scale.z * supScaleZ);
            const pX = (supScaleX - 1.0) * orig.localCenter.x;
            const pY = (supScaleY - 1.0) * orig.localCenter.y;
            const pZ = (supScaleZ - 1.0) * orig.localCenter.z;

            mesh.position.set(
              orig.position.x - pX + 0.0010 * f,
              orig.position.y - pY + 0.0012 * f,
              orig.position.z - pZ
            );
          }
        });

        // Superior Left Lobe (-X lateral, stable Y, +Z forward with cardiac notch contouring)
        la.superiorLeftMeshes?.forEach((mesh) => {
          const orig = la.originalTransforms.get(mesh.id);
          if (orig) {
            mesh.scale.set(orig.scale.x * supScaleX, orig.scale.y * supScaleY, orig.scale.z * supScaleZ);
            const pX = (supScaleX - 1.0) * orig.localCenter.x;
            const pY = (supScaleY - 1.0) * orig.localCenter.y;
            const pZ = (supScaleZ - 1.0) * orig.localCenter.z;

            mesh.position.set(
              orig.position.x - pX - 0.0010 * f,
              orig.position.y - pY + 0.0012 * f,
              orig.position.z - pZ
            );
          }
        });

        // --- 2. MIDDLE RIGHT LOBE (Costal widening and gentle downward excursion) ---
        const midScaleX = 1.0 + 0.046 * f;
        const midScaleY = 1.0 + 0.050 * f;
        const midScaleZ = 1.0 + 0.038 * f;

        la.middleRightMeshes?.forEach((mesh) => {
          const orig = la.originalTransforms.get(mesh.id);
          if (orig) {
            mesh.scale.set(orig.scale.x * midScaleX, orig.scale.y * midScaleY, orig.scale.z * midScaleZ);
            const pX = (midScaleX - 1.0) * orig.localCenter.x;
            const pY = (midScaleY - 1.0) * orig.localCenter.y;
            const pZ = (midScaleZ - 1.0) * orig.localCenter.z;

            mesh.position.set(
              orig.position.x - pX + 0.0015 * f,
              orig.position.y - pY + 0.0018 * f,
              orig.position.z - pZ + 0.0018 * f // Gentle downward excursion in World Y (Local +Z)
            );
          }
        });

        // --- 3. INFERIOR BASAL LOBES (Diaphragmatic base descent and costodiaphragmatic filling) ---
        const infScaleX = 1.0 + 0.052 * f;
        const infScaleY = 1.0 + 0.055 * f;
        const infScaleZ = 1.0 + 0.046 * f;

        // Inferior Right Lobe
        la.inferiorRightMeshes?.forEach((mesh) => {
          const orig = la.originalTransforms.get(mesh.id);
          if (orig) {
            mesh.scale.set(orig.scale.x * infScaleX, orig.scale.y * infScaleY, orig.scale.z * infScaleZ);
            const pX = (infScaleX - 1.0) * orig.localCenter.x;
            const pY = (infScaleY - 1.0) * orig.localCenter.y;
            const pZ = (infScaleZ - 1.0) * orig.localCenter.z;

            mesh.position.set(
              orig.position.x - pX + 0.0018 * f,
              orig.position.y - pY + 0.0020 * f,
              orig.position.z - pZ + 0.0032 * f // Diaphragmatic descent into costodiaphragmatic recess
            );
          }
        });

        // Inferior Left Lobe
        la.inferiorLeftMeshes?.forEach((mesh) => {
          const orig = la.originalTransforms.get(mesh.id);
          if (orig) {
            mesh.scale.set(orig.scale.x * infScaleX, orig.scale.y * infScaleY, orig.scale.z * infScaleZ);
            const pX = (infScaleX - 1.0) * orig.localCenter.x;
            const pY = (infScaleY - 1.0) * orig.localCenter.y;
            const pZ = (infScaleZ - 1.0) * orig.localCenter.z;

            mesh.position.set(
              orig.position.x - pX - 0.0018 * f,
              orig.position.y - pY + 0.0020 * f,
              orig.position.z - pZ + 0.0032 * f // Diaphragmatic descent
            );
          }
        });

        // --- 4. AIRWAY COMPLIANCE (~1.5% compliant pulse along bronchial tree) ---
        const airwayScale = 1.0 + 0.015 * f;
        la.bronchialMeshes?.forEach((mesh) => {
          const orig = la.originalTransforms.get(mesh.id);
          if (orig) {
            mesh.scale.set(orig.scale.x * airwayScale, orig.scale.y * airwayScale, orig.scale.z * airwayScale);
            const pX = (airwayScale - 1.0) * orig.localCenter.x;
            const pY = (airwayScale - 1.0) * orig.localCenter.y;
            const pZ = (airwayScale - 1.0) * orig.localCenter.z;
            mesh.position.set(
              orig.position.x - pX,
              orig.position.y - pY,
              orig.position.z - pZ
            );
          }
        });
      } else {
        // Reset to exact original rest transforms when resting
        const allMeshes = [
          ...(la.superiorRightMeshes || []),
          ...(la.middleRightMeshes || []),
          ...(la.inferiorRightMeshes || []),
          ...(la.superiorLeftMeshes || []),
          ...(la.inferiorLeftMeshes || []),
          ...(la.bronchialMeshes || [])
        ];
        allMeshes.forEach((mesh) => {
          const orig = la.originalTransforms.get(mesh.id);
          if (orig) {
            mesh.scale.copy(orig.scale);
            mesh.position.copy(orig.position);
          }
        });
      }
    }

    // 5. ANATOMICALLY-ACCURATE BICONDYLAR GINGLYMOARTHRODIAL JAW & LOWER TEETH KINEMATICS
    if (skeleton && skeleton.scene) {
      const ma = mandibleAnimationRef.current;
      if (!ma.initialized) {
        ma.meshes = [];
        skeleton.scene.traverse((child) => {
          if (child.isMesh) {
            const n = (child.name || '').toLowerCase();
            const isMandibularStructure = 
              n.includes('mandible') || 
              n.includes('mandib') || 
              (n.includes('lower') && (
                n.includes('canine') || 
                n.includes('incisor') || 
                n.includes('molar') || 
                n.includes('premolar') || 
                n.includes('tooth') || 
                n.includes('teeth')
              ));

            if (isMandibularStructure) {
              ma.meshes.push({
                mesh: child,
                origPos: child.position.clone(),
                origQuat: child.quaternion.clone(),
                origScale: child.scale.clone()
              });
            }
          }
        });
        ma.initialized = true;
      }

      if (ma.meshes && ma.meshes.length > 0) {
        let targetAngle = 0.0;
        let targetTransY = 0.0;
        let targetTransZ = 0.0;
        let targetLateral = 0.0;
        let targetYaw = 0.0;

        // Check if dedicated Skeleton Training module is controlling the jaw
        if (skeletonTrainingState) {
          const st = skeletonTrainingState;
          ma.time += delta;

          if (st.mode === 'chewing') {
            // Masticatory loop: Posselt's envelope with working-side Bennett excursion
            const chewSpd = (st.chewSpeed || 1.0) * 1.2;
            const phi = ma.time * chewSpd * 2.0 * Math.PI;
            
            // Cyclic vertical opening (0 to 18 mm)
            const chewOpenMm = (0.5 - 0.5 * Math.cos(phi)) * 18.0;
            targetAngle = (chewOpenMm / 50.0) * (32.0 * Math.PI / 180.0);

            // Phase 2 translation during chewing
            if (chewOpenMm > 12.0) {
              const chewTrans = ((chewOpenMm - 12.0) / 38.0) * 0.0035;
              targetTransY = chewTrans * 0.819; // cos(35 deg)
              targetTransZ = -chewTrans * 0.573; // sin(35 deg)
            }

            // Lateral excursion cycle
            const latAmp = 0.0032; // ~4mm lateral shift
            if (st.chewPattern === 'left') {
              targetLateral = -Math.sin(phi - 0.35) * latAmp;
            } else if (st.chewPattern === 'bilateral') {
              targetLateral = Math.sin(phi * 0.5) * Math.sin(phi - 0.35) * latAmp;
            } else {
              // default right
              targetLateral = Math.sin(phi - 0.35) * latAmp;
            }
            targetYaw = -(targetLateral / 0.008) * (2.5 * Math.PI / 180.0);

          } else if (st.mode === 'speech') {
            const key = (st.phoneme || jawSpeechPhoneme || '').toUpperCase().trim();
            const profile = PHONICS_A_TO_Z[key];
            if (profile) {
              targetAngle = (profile.angle * Math.PI) / 180.0;
              targetTransY = profile.protrusion || 0.0;
            } else {
              // Natural conversational flow
              const t = ma.time;
              const syllPulse = Math.max(0, Math.sin(t * 18.0) * 0.7 + Math.sin(t * 9.0) * 0.3);
              const stressMod = 0.55 + 0.45 * Math.sin(t * 3.5);
              targetAngle = syllPulse * stressMod * (7.0 * Math.PI / 180.0);
              targetTransY = syllPulse * 0.0005;
            }
          } else {
            // Manual / Clinical TMJ Kinematics Mode
            const openMm = st.openingMm || 0.0;
            const protrudeMm = st.protrusionMm || 0.0;
            const latMm = st.lateralMm || 0.0;

            // Phase 1: Infradiscal Hinge Rotation (0 to 32 degrees)
            targetAngle = (openMm / 50.0) * (32.0 * Math.PI / 180.0);

            // Phase 2: Supradiscal Articular Eminence Translation (activated > 20 mm opening)
            if (openMm > 20.0) {
              const transDist = Math.pow((openMm - 20.0) / 30.0, 1.2) * 0.0055;
              // 35-degree articular eminence slope (downward and anterior glide)
              targetTransY += transDist * 0.819; // cos(35 deg)
              targetTransZ += -transDist * 0.573; // sin(35 deg)
            }

            // Anteroposterior Protrusion / Retrusion
            targetTransY += (protrudeMm / 1000.0) * 0.75;

            // Lateral Excursion (Bennett movement & Bennett angle)
            targetLateral = (latMm / 1000.0) * 0.75;
            targetYaw = -(latMm / 10.0) * (2.5 * Math.PI / 180.0);
          }
        } else if (jawSpeechAngle > 0) {
          targetAngle = (jawSpeechAngle * Math.PI) / 180.0;
        } else if (jawSpeechActive) {
          ma.time += delta;
          const key = (jawSpeechPhoneme || '').toUpperCase().trim();
          const profile = PHONICS_A_TO_Z[key];

          if (profile) {
            targetAngle = (profile.angle * Math.PI) / 180.0;
            targetTransY = profile.protrusion || 0;
          } else if (key === 'SENTENCE' || key === 'SPEECH' || !key) {
            const t = ma.time;
            const syllPulse = Math.max(0, Math.sin(t * 18.0) * 0.7 + Math.sin(t * 9.0) * 0.3);
            const stressMod = 0.55 + 0.45 * Math.sin(t * 3.5);
            targetAngle = syllPulse * stressMod * (6.0 * Math.PI / 180.0);
            targetTransY = syllPulse * 0.0004;
          }
        }

        // Smooth organic kinematic interpolation (24 Hz tracking with realistic inertia)
        const lerpFactor = Math.min(1.0, delta * 24.0);
        ma.currentAngle = THREE.MathUtils.lerp(ma.currentAngle, targetAngle, lerpFactor);
        ma.currentTransY = THREE.MathUtils.lerp(ma.currentTransY || 0, targetTransY, lerpFactor);
        ma.currentTransZ = THREE.MathUtils.lerp(ma.currentTransZ || 0, targetTransZ, lerpFactor);
        ma.currentLateral = THREE.MathUtils.lerp(ma.currentLateral || 0, targetLateral, lerpFactor);
        ma.currentYaw = THREE.MathUtils.lerp(ma.currentYaw || 0, targetYaw, lerpFactor);

        const hasMotion = Math.abs(ma.currentAngle) > 0.0001 || 
                          Math.abs(ma.currentTransY) > 0.00005 || 
                          Math.abs(ma.currentTransZ) > 0.00005 || 
                          Math.abs(ma.currentLateral) > 0.00005 ||
                          Math.abs(ma.currentYaw) > 0.0001;

        // Apply synchronized transformation to Mandible AND all 14 lower teeth
        const pivotLocal = new THREE.Vector3(0, -0.0412, 0.0397);
        for (let i = 0; i < ma.meshes.length; i++) {
          const item = ma.meshes[i];
          const mesh = item.mesh;
          const origPos = item.origPos;
          const origQuat = item.origQuat;
          const origScale = item.origScale;

          if (hasMotion) {
            mesh.position.copy(origPos);
            mesh.quaternion.copy(origQuat);

            // Apply translation vector (Articular eminence glide + Protrusion + Bennett Lateral shift)
            const displacementLocal = new THREE.Vector3(
              ma.currentLateral,
              ma.currentTransY,
              ma.currentTransZ
            );
            const worldDisplacement = displacementLocal.clone().applyQuaternion(origQuat).multiply(origScale);
            mesh.position.add(worldDisplacement);

            // Apply Condylar Hinge Rotation + Bennett Yaw about TMJ condylar pivot
            const pivotOffset = pivotLocal.clone().applyQuaternion(origQuat).multiply(origScale);
            mesh.position.add(pivotOffset);

            mesh.rotateX(ma.currentAngle);
            if (Math.abs(ma.currentYaw) > 0.0001) {
              mesh.rotateZ(ma.currentYaw);
            }

            mesh.position.sub(pivotLocal.clone().applyQuaternion(mesh.quaternion).multiply(origScale));
          } else {
            mesh.position.copy(origPos);
            mesh.quaternion.copy(origQuat);
          }
        }
      }
    }

    // 6. REALISTIC HUMAN FACIAL SKIN, EYELID BLINKING, AND LIP ARTICULATION (ZERO TEARING & ZERO CLIPPING)
    if (scene) {
      const fsa = facialSkinAnimationRef.current;
      if (!fsa.initialized) {
        fsa.eyelidMeshes = [];
        fsa.jawSkinMeshes = [];
        fsa.chestSkinMeshes = [];

        scene.traverse((child) => {
          if (child.isMesh) {
            const n = (child.name || '').toLowerCase();
            const origPos = child.position.clone();
            const origQuat = child.quaternion.clone();
            const origScale = child.scale.clone();

            // 1. Orbital & Eyelid regions (kept stationary - blinking disabled per user request)

            // 2. Mental (Chin), Oral (Lips), Mentolabial, Buccal (Cheeks), Submandibular, Submental
            // Strictly exclude tongue, lingual, hyoid, palate, pharynx to prevent unwanted tongue movement
            const isTongueOrInternal = n.includes('tongue') || n.includes('lingual') || n.includes('hyoid') || n.includes('palate') || n.includes('pharynx');
            if (
              !isTongueOrInternal && (
                n.includes('mental') ||
                n.includes('oral') ||
                n.includes('buccal') ||
                n.includes('parotideomasseteric') ||
                n.includes('submandibular') ||
                n.includes('submental') ||
                n.includes('labial') ||
                n.includes('philtrum') ||
                n.includes('tubercle') ||
                n.includes('angle of mouth')
              )
            ) {
              let weight = 0.35;
              if (n.includes('mental') || n.includes('submental')) weight = 1.0;
              else if (n.includes('submandibular')) weight = 0.85;
              else if (n.includes('oral') || n.includes('labial') || n.includes('tubercle')) weight = 0.80;
              else if (n.includes('mentolabial')) weight = 0.85;
              else if (n.includes('angle of mouth') || n.includes('commissure')) weight = 0.65;
              else if (n.includes('buccal') || n.includes('parotideomasseteric')) weight = 0.40;

              fsa.jawSkinMeshes.push({
                mesh: child,
                origPos,
                origQuat,
                origScale,
                weight
              });
            }

            // 3. Thorax & Pectoral skin for elastic breathing
            if (n.includes('pectoral') || n.includes('thorax') || n.includes('mammary') || n.includes('inframammary')) {
              const isLeft = n.includes('.l');
              fsa.chestSkinMeshes.push({
                mesh: child,
                origPos,
                origQuat,
                origScale,
                isLeft
              });
            }
          }
        });
        fsa.initialized = true;
      }

      if (fsa.initialized) {

        // (B) Realistic Mandibular & Lip Elastic Deformation (Zero Tearing, Zero Clipping)
        const ma = mandibleAnimationRef.current;
        const hasMotion = ma && (Math.abs(ma.currentAngle) > 0.001 || Math.abs(ma.currentTransY) > 0.0001 || Math.abs(ma.currentLateral) > 0.0001);

        for (let i = 0; i < fsa.jawSkinMeshes.length; i++) {
          const item = fsa.jawSkinMeshes[i];
          const mesh = item.mesh;
          const origPos = item.origPos;
          const origQuat = item.origQuat;
          const origScale = item.origScale;
          const w = item.weight;

          if (hasMotion) {
            mesh.position.copy(origPos);
            mesh.quaternion.copy(origQuat);

            // Apply biological translation vector weighted by tissue elasticity
            // With outward +Y cushioning so teeth NEVER pierce through the skin
            const displacementLocal = new THREE.Vector3(
              ma.currentLateral * w,
              (ma.currentTransY * w) + (Math.abs(ma.currentAngle) * 0.008 * w), // Outward expansion
              ma.currentTransZ * w
            );
            const worldDisplacement = displacementLocal.clone().applyQuaternion(origQuat).multiply(origScale);
            mesh.position.add(worldDisplacement);

            // Apply condylar rotation weighted by tissue depth
            const pivotLocal = new THREE.Vector3(0, -0.0412, 0.0397);
            const pivotOffset = pivotLocal.clone().applyQuaternion(origQuat).multiply(origScale);
            mesh.position.add(pivotOffset);
            mesh.rotateX(ma.currentAngle * w);
            if (Math.abs(ma.currentYaw) > 0.0001) {
              mesh.rotateZ(ma.currentYaw * w);
            }
            mesh.position.sub(pivotLocal.clone().applyQuaternion(mesh.quaternion).multiply(origScale));
          } else {
            mesh.position.copy(origPos);
            mesh.quaternion.copy(origQuat);
          }
        }

        // (C) Elastic Thoracic Chest Expansion
        const la = lungAnimationRef.current;
        const chestExpansion = la ? Math.max(0, la.currentScale - 1.0) : 0;
        for (let i = 0; i < fsa.chestSkinMeshes.length; i++) {
          const item = fsa.chestSkinMeshes[i];
          if (chestExpansion > 0.001) {
            item.mesh.position.copy(item.origPos);
            item.mesh.position.z += chestExpansion * 0.15; // Anterior expansion
            item.mesh.position.x += (item.isLeft ? 1 : -1) * chestExpansion * 0.08; // Lateral expansion
          } else {
            item.mesh.position.copy(item.origPos);
          }
        }
      }
    }
  });

  // Store original materials/colors so we can revert them
  const originalMaterialsRef = useRef(new Map());

  useEffect(() => {
    // Bridge the missing axillary skin patch on both sides. Added before the
    // traversal below so the fillers pick up the body's cloned skin material,
    // opacity/ghost/clipping updates and original-material bookkeeping.
    if (!scene.getObjectByName('Skin.Axillary fold.l')) {
      let skinTemplate = null;
      scene.traverse((child) => {
        if (!skinTemplate && child.isMesh && child.material && /thorax|pectoral/i.test(child.name || '')) {
          skinTemplate = child.material;
        }
      });
      if (skinTemplate) {
        const geometry = new THREE.SphereGeometry(1, 28, 20);
        for (const site of AXILLARY_FILL_SITES) {
          const material = skinTemplate.clone();
          material.side = THREE.FrontSide;
          const filler = new THREE.Mesh(geometry, material);
          filler.name = `Skin.Axillary fold.${site.side}`;
          filler.position.set(...site.center);
          filler.scale.set(...site.radii);
          const qz = new THREE.Quaternion().setFromAxisAngle(
            new THREE.Vector3(0, 0, 1),
            THREE.MathUtils.degToRad(site.rotZ),
          );
          const qy = new THREE.Quaternion().setFromAxisAngle(
            new THREE.Vector3(0, 1, 0),
            THREE.MathUtils.degToRad(site.rotY),
          );
          filler.quaternion.copy(qy).multiply(qz);
          filler.castShadow = false;
          filler.receiveShadow = false;
          scene.add(filler);
        }
      }
    }

    // Initial traversal to save original materials and configure default styling
    scene.traverse((child) => {
      if (child.isMesh) {
        // Save original material if not already saved
        const cacheKey = `body_${child.name}`;
        if (!originalMaterialsRef.current.has(cacheKey)) {
          const originalMat = child.material;
          originalMaterialsRef.current.set(cacheKey, {
            material: originalMat,
            color: originalMat.color ? originalMat.color.clone() : new THREE.Color(0xf8fafc),
            map: originalMat.map || null,
            normalMap: originalMat.normalMap || null,
            bumpMap: originalMat.bumpMap || null,
            roughnessMap: originalMat.roughnessMap || null,
            metalnessMap: originalMat.metalnessMap || null,
            roughness: originalMat.roughness ?? 0.7,
            metalness: originalMat.metalness ?? 0.1,
            opacity: originalMat.opacity ?? 1.0,
            transparent: originalMat.transparent ?? false
          });

          // Clone the material so modifications are independent per mesh and retain original features (e.g. textures)
          child.material = originalMat.clone();
          child.material.side = THREE.FrontSide; // Set to FrontSide to avoid z-fighting shadow acne grid patterns
        }

        // Disable shadows for pure white shadowless illumination
        child.castShadow = false;
        child.receiveShadow = false;
      }
    });

    // Configure skeleton scene shadows and material settings
    if (skeleton && skeleton.scene) {
      skeleton.scene.traverse((child) => {
        if (child.isMesh) {
          child.castShadow = false;
          child.receiveShadow = false;

          // Apply a clean matte bone material to fix the black rendering issue
          // We check if the material is already replaced to avoid recreating it
          if (!(child.material instanceof THREE.MeshStandardMaterial) || child.material.name !== 'soma-bone') {
            child.material = new THREE.MeshStandardMaterial({
              name: 'soma-bone',
              color: new THREE.Color('#eae6df'), // Clean, realistic ivory/bone-white
              roughness: 0.8,
              metalness: 0.05,
              side: THREE.DoubleSide // Ensure bones render double-sided for internal inspection
            });
          }
        }
      });
    }

    // Configure cardiovascular scene shadows and material settings
    if (cardio && cardio.scene) {
      cardio.scene.traverse((child) => {
        if (child.isMesh) {
          child.castShadow = false;
          child.receiveShadow = false;

          const cacheKey = `cardio_${child.name}`;
          if (!originalMaterialsRef.current.has(cacheKey)) {
            const originalMat = child.material;
            const clonedMat = originalMat.clone();
            clonedMat.side = THREE.DoubleSide; // DoubleSide required because left-side mirrored Blender nodes use [-1,-1,-1] scale

            // Programmatically apply anatomical PBR colors based on mesh name & material name
            const meshOrMatName = `${child.name} ${originalMat.name || ''}`.toLowerCase();
            if (meshOrMatName.includes('vein') || meshOrMatName.includes('vena') || meshOrMatName.includes('jugular') || meshOrMatName.includes('saphenous') || meshOrMatName.includes('cava')) {
              clonedMat.color.set('#2563eb'); // Deoxygenated royal blue for veins
              clonedMat.roughness = 0.35;
              clonedMat.metalness = 0.1;
            } else if (meshOrMatName.includes('artery') || meshOrMatName.includes('aorta') || meshOrMatName.includes('carotid') || meshOrMatName.includes('subclavian') || meshOrMatName.includes('iliac') || meshOrMatName.includes('femoral') || meshOrMatName.includes('brachial')) {
              clonedMat.color.set('#dc2626'); // Oxygenated crimson red for arteries
              clonedMat.roughness = 0.35;
              clonedMat.metalness = 0.1;
            } else if (meshOrMatName.includes('ligament') || meshOrMatName.includes('cartilage') || meshOrMatName.includes('valve')) {
              clonedMat.color.set('#f1f5f9'); // Off-white/cream for valves
              clonedMat.roughness = 0.3;
            } else {
              clonedMat.color.set('#dc2626'); // Default vascular crimson red
              clonedMat.roughness = 0.35;
              clonedMat.metalness = 0.1;
            }

            originalMaterialsRef.current.set(cacheKey, {
              material: originalMat,
              color: clonedMat.color.clone(),
              map: originalMat.map || null,
              normalMap: originalMat.normalMap || null,
              bumpMap: originalMat.bumpMap || null,
              roughnessMap: originalMat.roughnessMap || null,
              metalnessMap: originalMat.metalnessMap || null,
              roughness: clonedMat.roughness ?? 0.35,
              metalness: clonedMat.metalness ?? 0.1,
              opacity: originalMat.opacity ?? 1.0,
              transparent: originalMat.transparent ?? false
            });
            child.material = clonedMat;
          }
        }
      });
    }

    // Configure nervous system scene shadows and material settings
    if (nervous && nervous.scene) {
      const leftMeshes = [];
      const rightMeshes = [];
      const leftPupils = [];
      const rightPupils = [];
      const nerveMeshes = [];
      const tempCenter = new THREE.Vector3();

      nervous.scene.traverse((child) => {
        if (child.isMesh) {
          child.castShadow = false;
          child.receiveShadow = false;

          const meshOrMatName = `${child.name} ${child.material?.name || ''}`.toLowerCase();
          const isPupil = meshOrMatName.includes('pupil');
          const isEyeRelated = (
            meshOrMatName.includes('cornea') ||
            meshOrMatName.includes('iris') ||
            meshOrMatName.includes('lens') ||
            meshOrMatName.includes('retina') ||
            isPupil ||
            meshOrMatName.includes('sclera') ||
            meshOrMatName.includes('eyeball') ||
            meshOrMatName.includes('globe') ||
            meshOrMatName.includes('vitreous') ||
            meshOrMatName.includes('zonular') ||
            meshOrMatName.includes('anterior chamber') ||
            meshOrMatName.includes('anterior segment') ||
            meshOrMatName.includes('posterior segment')
          );

          if (isEyeRelated) {
            if (!eyeTrackingRef.current.originalTransforms.has(child.uuid)) {
              child.updateMatrix();
              eyeTrackingRef.current.originalTransforms.set(child.uuid, {
                position: child.position.clone(),
                quaternion: child.quaternion.clone(),
                scale: child.scale.clone(),
                matrix: child.matrix.clone()
              });
            }

            child.getWorldPosition(tempCenter);
            const isLeft = meshOrMatName.endsWith('.l') || meshOrMatName.includes('.l ') || meshOrMatName.includes('_l') || meshOrMatName.includes('left') || tempCenter.x < 0;

            if (isLeft) {
              leftMeshes.push(child);
              if (isPupil || meshOrMatName.includes('iris')) leftPupils.push(child);
            } else {
              rightMeshes.push(child);
              if (isPupil || meshOrMatName.includes('iris')) rightPupils.push(child);
            }
          }

          // Optic Nerve (CN II) & Oculomotor Nerve (CN III) pathway detection for electrical pulse wave synchronization
          const isCraniallySynched = (
            meshOrMatName.includes('optic nerve') ||
            meshOrMatName.includes('optic chiasm') ||
            meshOrMatName.includes('optic tract') ||
            meshOrMatName.includes('oculomotor')
          );
          if (isCraniallySynched) {
            nerveMeshes.push(child);
          }

          const cacheKey = `nervous_${child.name}`;
          if (!originalMaterialsRef.current.has(cacheKey)) {
            const originalMat = child.material;
            const clonedMat = originalMat.clone();
            clonedMat.side = THREE.DoubleSide; // DoubleSide required because left-side mirrored Blender nodes use [-1,-1,-1] scale

            // Preserve authentic GLTF maps and textures authored in the 3D model
            if (originalMat.map) clonedMat.map = originalMat.map;
            if (originalMat.normalMap) clonedMat.normalMap = originalMat.normalMap;
            if (originalMat.bumpMap) clonedMat.bumpMap = originalMat.bumpMap;
            if (originalMat.roughnessMap) clonedMat.roughnessMap = originalMat.roughnessMap;
            if (originalMat.metalnessMap) clonedMat.metalnessMap = originalMat.metalnessMap;

            // Only apply yellow fiber accent if the material is plain untextured white (#ffffff/#cccccc)
            const isPlainWhite = !originalMat.map && (
              !originalMat.color ||
              originalMat.color.getHexString() === 'ffffff' ||
              originalMat.color.getHexString() === 'cccccc'
            );

            const isBrainStructure = meshOrMatName.includes('brain') || 
                                     meshOrMatName.includes('cerebrum') || 
                                     meshOrMatName.includes('cerebellum') || 
                                     meshOrMatName.includes('stem') || 
                                     meshOrMatName.includes('thalamus') || 
                                     meshOrMatName.includes('lobe') ||
                                     meshOrMatName.includes('sulcus') ||
                                     meshOrMatName.includes('gyrus') ||
                                     meshOrMatName.includes('cortex') ||
                                     meshOrMatName.includes('insula') ||
                                     meshOrMatName.includes('peduncle') ||
                                     meshOrMatName.includes('colliculus') ||
                                     meshOrMatName.includes('corpus callosum') ||
                                     meshOrMatName.includes('fornix') ||
                                     meshOrMatName.includes('commissure') ||
                                     meshOrMatName.includes('hippocampus');

            const isNervousStructure = !isBrainStructure && (
                                       meshOrMatName.includes('nerve') || 
                                       meshOrMatName.includes('bulb') || 
                                       meshOrMatName.includes('tract') || 
                                       meshOrMatName.includes('spinal') || 
                                       meshOrMatName.includes('cranial') || 
                                       meshOrMatName.includes('chiasm') || 
                                       meshOrMatName.includes('plexus') || 
                                       meshOrMatName.includes('ganglion') || 
                                       meshOrMatName.includes('root') || 
                                       meshOrMatName.includes('cord') || 
                                       meshOrMatName.includes('nervous')
            );

            const isCornea = meshOrMatName.includes('cornea');
            const isIris = meshOrMatName.includes('iris');
            const isLens = meshOrMatName.includes('lens');
            const isInternalStructure = meshOrMatName.includes('anterior segment') || meshOrMatName.includes('anterior chamber') || meshOrMatName.includes('zonular') || meshOrMatName.includes('vitreous');
            const isSclera = meshOrMatName.includes('sclera') || meshOrMatName.includes('posterior segment') || meshOrMatName.includes('eyeball') || meshOrMatName.includes('globe');

            if (isInternalStructure) {
              // Hide inner working structures so only external realistic cornea, iris, pupil, and sclera render
              child.visible = false;
              clonedMat.transparent = true;
              clonedMat.opacity = 0.0;
              clonedMat.depthWrite = false;
            } else if (isCornea) {
              // Crystal Optical Glass Cornea: Clearly visible glass dome with soft cyan reflection
              child.visible = true;
              clonedMat.color.set('#bae6fd'); // Delicate optical glass cyan tint
              clonedMat.map = null;
              clonedMat.normalMap = null;
              clonedMat.roughness = 0.10;
              clonedMat.metalness = 0.05;
              clonedMat.clearcoat = 1.0;
              clonedMat.clearcoatRoughness = 0.05;
              clonedMat.transparent = true;
              clonedMat.opacity = 0.45; // Visible to the naked eye while fully transparent
              clonedMat.depthWrite = false; // Inner iris, pupil and lens remain 100% visible
              clonedMat.side = THREE.DoubleSide; // Renders the full curved dome glass profile
            } else if (isIris) {
              // Natural deep human Iris with pupil
              child.visible = true;
              clonedMat.color.set('#0a0a0a'); // Deep human black iris
              clonedMat.map = null;
              clonedMat.normalMap = null;
              clonedMat.roughness = 0.35;
              clonedMat.metalness = 0.0;
              clonedMat.transparent = false;
              clonedMat.opacity = 1.0;
              clonedMat.depthWrite = true;
              clonedMat.side = THREE.DoubleSide;
            } else if (isLens) {
              // Distinct Biconvex Optical Glass Crystalline Lens
              child.visible = false;
              clonedMat.color.set('#38bdf8'); // Clear optical blue glass
              clonedMat.map = null;
              clonedMat.normalMap = null;
              clonedMat.roughness = 0.08;
              clonedMat.metalness = 0.05;
              clonedMat.clearcoat = 1.0;
              clonedMat.clearcoatRoughness = 0.04;
              clonedMat.transparent = true;
              clonedMat.opacity = 0.65; // Clearly visible biconvex glass lens
              clonedMat.depthWrite = false;
              clonedMat.side = THREE.DoubleSide; // Highlights both convex/concave glass curvatures
            } else if (isSclera && !isInternalStructure) {
              // Pristine Ivory Sclera: Natural soft eyeball sphere without excessive glossy rim
              child.visible = true;
              clonedMat.map = getScleraTexture();
              clonedMat.normalMap = null;
              clonedMat.color.set('#ffffff');
              clonedMat.roughness = 0.3;
              clonedMat.clearcoat = 0.15;
              clonedMat.clearcoatRoughness = 0.2;
              clonedMat.metalness = 0.0;
            } else if (isPupil) {
              child.visible = true;
              clonedMat.color.set('#000000'); // Ultra-absorbent absolute black pupil core
              clonedMat.roughness = 1.0;
              clonedMat.metalness = 0.0;
              clonedMat.depthWrite = true;
            } else if (isBrainStructure) {
              if (isPlainWhite) clonedMat.color.set('#f472b6'); // Soft brain pink
              else if (originalMat.color) clonedMat.color.copy(originalMat.color);
              clonedMat.roughness = 0.55;
              clonedMat.metalness = 0.05;
            } else if (isNervousStructure || isPlainWhite) {
              // Bright anatomical gold/yellow for all nerves, olfactory bulbs/tracts, spinal cord
              clonedMat.color.set('#facc15');
              clonedMat.roughness = 0.35;
              clonedMat.metalness = 0.1;
            } else if (originalMat.color) {
              clonedMat.color.copy(originalMat.color);
            }

            originalMaterialsRef.current.set(cacheKey, {
              material: originalMat,
              color: clonedMat.color.clone(),
              map: clonedMat.map || originalMat.map || null,
              normalMap: clonedMat.normalMap || originalMat.normalMap || null,
              bumpMap: clonedMat.bumpMap || originalMat.bumpMap || null,
              roughnessMap: clonedMat.roughnessMap || originalMat.roughnessMap || null,
              metalnessMap: clonedMat.metalnessMap || originalMat.metalnessMap || null,
              roughness: clonedMat.roughness ?? originalMat.roughness ?? 0.6,
              metalness: clonedMat.metalness ?? originalMat.metalness ?? 0.1,
              clearcoat: clonedMat.clearcoat ?? 0.0,
              clearcoatRoughness: clonedMat.clearcoatRoughness ?? 0.0,
              ior: clonedMat.ior ?? 1.5,
              opacity: clonedMat.opacity ?? originalMat.opacity ?? 1.0,
              transparent: clonedMat.transparent ?? originalMat.transparent ?? false,
              depthWrite: clonedMat.depthWrite ?? originalMat.depthWrite ?? true,
              side: clonedMat.side ?? originalMat.side ?? THREE.FrontSide
            });
            child.material = clonedMat;
          }
        }
      });

      // Compute initial left & right eye centers in world space
      if (leftMeshes.length > 0) {
        const bL = new THREE.Box3();
        leftMeshes.forEach(m => bL.expandByObject(m));
        bL.getCenter(eyeTrackingRef.current.leftCenterWorld);
      }
      if (rightMeshes.length > 0) {
        const bR = new THREE.Box3();
        rightMeshes.forEach(m => bR.expandByObject(m));
        bR.getCenter(eyeTrackingRef.current.rightCenterWorld);
      }

      eyeTrackingRef.current.leftEyeMeshes = leftMeshes;
      eyeTrackingRef.current.rightEyeMeshes = rightMeshes;
      eyeTrackingRef.current.leftPupils = leftPupils;
      eyeTrackingRef.current.rightPupils = rightPupils;
      eyeTrackingRef.current.nerveMeshes = nerveMeshes;
      eyeTrackingRef.current.initialized = leftMeshes.length > 0 || rightMeshes.length > 0;
    }

    // Configure visceral system scene shadows and material settings
    if (visceral && visceral.scene) {
      visceral.scene.traverse((child) => {
        if (child.isMesh) {
          child.castShadow = false;
          child.receiveShadow = false;

          const cacheKey = `visceral_${child.name}`;
          if (!originalMaterialsRef.current.has(cacheKey)) {
            const originalMat = child.material;
            const clonedMat = originalMat.clone();
            clonedMat.side = THREE.DoubleSide; // DoubleSide required because left-side mirrored Blender nodes use [-1,-1,-1] scale

            const bioMat = getVisceralBiologicalMaterial(child.name, child, child.material?.name);
            if (bioMat) {
              clonedMat.color.set(bioMat.color);
              if (bioMat.roughness !== undefined) clonedMat.roughness = bioMat.roughness;
              if (bioMat.metalness !== undefined) clonedMat.metalness = bioMat.metalness;
            }

            if (originalMat.map) clonedMat.map = originalMat.map;
            if (originalMat.normalMap) clonedMat.normalMap = originalMat.normalMap;
            if (originalMat.bumpMap) clonedMat.bumpMap = originalMat.bumpMap;
            if (originalMat.roughnessMap) clonedMat.roughnessMap = originalMat.roughnessMap;
            if (originalMat.metalnessMap) clonedMat.metalnessMap = originalMat.metalnessMap;

            originalMaterialsRef.current.set(cacheKey, {
              material: originalMat,
              color: clonedMat.color.clone(),
              map: originalMat.map || null,
              normalMap: originalMat.normalMap || null,
              bumpMap: originalMat.bumpMap || null,
              roughnessMap: originalMat.roughnessMap || null,
              metalnessMap: originalMat.metalnessMap || null,
              roughness: clonedMat.roughness ?? 0.6,
              metalness: clonedMat.metalness ?? 0.1,
              opacity: originalMat.opacity ?? 1.0,
              transparent: originalMat.transparent ?? false
            });
            child.material = clonedMat;
          }
        }
      });
    }


  
    // Configure muscular system scene shadows and material settings
    if (muscular && muscular.scene) {
      muscular.scene.traverse((child) => {
        if (child.isMesh) {
          child.castShadow = false;
          child.receiveShadow = false;

          const cacheKey = `muscular_${child.name}`;
          if (!originalMaterialsRef.current.has(cacheKey)) {
            const originalMat = child.material;
            const clonedMat = originalMat.clone();
            clonedMat.side = THREE.DoubleSide; // DoubleSide required because left-side mirrored Blender nodes use [-1,-1,-1] scale

            const bioMat = getMuscularBiologicalMaterial(child.name, child);
            if (bioMat) {
              clonedMat.color.set(bioMat.color);
              if (bioMat.roughness !== undefined) clonedMat.roughness = bioMat.roughness;
              if (bioMat.metalness !== undefined) clonedMat.metalness = bioMat.metalness;
              if (bioMat.transparent !== undefined) clonedMat.transparent = bioMat.transparent;
              if (bioMat.opacity !== undefined) clonedMat.opacity = bioMat.opacity;
            }

            // Neutralize GLB white emissive factor so biological base colors are vivid
            if (clonedMat.emissive) {
              clonedMat.emissive.set('#000000');
              clonedMat.emissiveIntensity = 0.0;
            }

            if (originalMat.map) clonedMat.map = originalMat.map;
            if (originalMat.normalMap) clonedMat.normalMap = originalMat.normalMap;

            // Apply procedural muscle fiber striation ("strips") or tendon collagen texture
            if (bioMat?.isStriated && !clonedMat.map) {
              const { map, bumpMap } = getMuscleFiberTextures();
              clonedMat.map = map;
              clonedMat.bumpMap = bumpMap;
              clonedMat.bumpScale = 0.012;
            } else if (bioMat?.isTendon && !clonedMat.bumpMap) {
              clonedMat.bumpMap = getTendonBumpTexture();
              clonedMat.bumpScale = 0.006;
            }

            originalMaterialsRef.current.set(cacheKey, {
              material: originalMat,
              color: clonedMat.color.clone(),
              map: clonedMat.map || null,
              bumpMap: clonedMat.bumpMap || null,
              bumpScale: clonedMat.bumpScale ?? 0.0,
              roughness: clonedMat.roughness ?? 0.41,
              metalness: clonedMat.metalness ?? 0.03,
              opacity: bioMat?.opacity ?? originalMat.opacity ?? 1.0,
              transparent: bioMat?.transparent ?? originalMat.transparent ?? false
            });
            child.material = clonedMat;
          }
        }
      });
    }

    // Configure muscular insertions scene
    if (muscularInsertions && muscularInsertions.scene) {
      muscularInsertions.scene.updateWorldMatrix(true, true);
      const meshesToMirrorX = [];

      muscularInsertions.scene.traverse((child) => {
        if (child.isMesh) {
          child.castShadow = false;
          child.receiveShadow = false;

          // Blender exported left-side attachments at -X, stacked on top of the
          // right-side ones. The manifest build flags those meshes (mirrorX);
          // the geometric check below is only a fallback when the manifest
          // has not loaded yet.
          if (child.parent?.name !== 'SomaMirrorXGroup') {
            let needsMirror = false;
            if (mirrorXIds) {
              needsMirror = mirrorXIds.has(child.name);
            } else if (/[oe]\d*l$/i.test(child.name || '')) {
              const box = new THREE.Box3().setFromObject(child);
              const center = new THREE.Vector3();
              box.getCenter(center);
              needsMirror = center.x < -0.002;
            }
            if (needsMirror) meshesToMirrorX.push(child);
          }

          const cacheKey = `muscular_ins_${child.name}`;
          if (!originalMaterialsRef.current.has(cacheKey)) {
            const originalMat = child.material;
            const clonedMat = originalMat.clone();
            clonedMat.side = THREE.DoubleSide;

            const bioMat = getMuscularInsertionBiologicalMaterial(child.name, child);
            if (bioMat) {
              clonedMat.color.set(bioMat.color);
              if (bioMat.roughness !== undefined) clonedMat.roughness = bioMat.roughness;
              if (bioMat.metalness !== undefined) clonedMat.metalness = bioMat.metalness;
            }

            // Neutralize GLB white emissive factor to prevent washed-out pastel tints
            if (clonedMat.emissive) {
              clonedMat.emissive.set('#000000');
              clonedMat.emissiveIntensity = 0.0;
            }

            originalMaterialsRef.current.set(cacheKey, {
              material: originalMat,
              color: clonedMat.color.clone(),
              roughness: clonedMat.roughness ?? 0.28,
              metalness: clonedMat.metalness ?? 0.05,
              opacity: originalMat.opacity ?? 1.0,
              transparent: originalMat.transparent ?? false
            });
            child.material = clonedMat;
          }
        }
      });

      // Wrap stacked left-side attachments in a sagittal X-mirror group after traversal
      meshesToMirrorX.forEach((child) => {
        const parent = child.parent;
        if (parent && parent.name !== 'SomaMirrorXGroup') {
          const mirrorGroup = new THREE.Group();
          mirrorGroup.name = 'SomaMirrorXGroup';
          mirrorGroup.scale.set(-1, 1, 1);
          parent.add(mirrorGroup);
          mirrorGroup.add(child);
        }
      });
    }
  }, [scene, skeleton, cardio, nervous, visceral, muscular, muscularInsertions, mirrorXIds]);

  // Update materials based on hover and selection state
  useEffect(() => {
    const shareParentRegion = (name1, name2) => {
      if (!name1 || !name2) return false;
      const base1 = name1.split('.').slice(0, 2).join('.').toLowerCase();
      const base2 = name2.split('.').slice(0, 2).join('.').toLowerCase();
      return base1 === base2;
    };

    // Calculate active clipping planes
    const planes = [];
    if (clipEnabledX) {
      planeX.current.constant = clipX;
      planes.push(planeX.current);
    }
    if (clipEnabledY) {
      planeY.current.constant = clipY;
      planes.push(planeY.current);
    }
    if (clipEnabledZ) {
      planeZ.current.constant = clipZ;
      planes.push(planeZ.current);
    }

    // 1. Update Body scene materials
    scene.traverse((child) => {
      // Hide hair meshes/groups permanently
      let isHair = false;
      let temp = child;
      while (temp) {
        if (temp.name && (temp.name.startsWith('Hair.Hairs of head') || temp.name.startsWith('Hair.Pubic hairs'))) {
          isHair = true;
          break;
        }
        temp = temp.parent;
      }
      if (isHair) {
        child.visible = false;
      }

      if (child.isMesh) {
        const isSelected = child.name === activeOrgan || highlightedOrgans.includes(child.name) || shareParentRegion(child.name, activeOrgan);
        const isHovered = showBody && (layerOpacities.body > 0.05) && (cursorOrgans.includes(child.name) || child.name === hoveredOrgan || child.name === hoveredMeshName || shareParentRegion(child.name, hoveredOrgan) || shareParentRegion(child.name, hoveredMeshName));
        const orig = originalMaterialsRef.current.get(`body_${child.name}`);

        // Enable raycasting whenever body skin layer is visible. The axillary
        // fillers are cosmetic and never act as selectable organs.
        if (!showBody || layerOpacities.body <= 0.05 || (child.name || '').startsWith('Skin.Axillary fold')) {
          child.raycast = () => null;
        } else {
          child.raycast = THREE.Mesh.prototype.raycast;
        }

        const applyPlanes = planes.length > 0 && (!activeOrgan || isSelected);
        const childPlanes = applyPlanes ? planes : null;

        if (isSelected) {
          // Selected state: show original color when transparency is applied, else solid blue
          child.material = orig && orig.material ? orig.material.clone() : new THREE.MeshStandardMaterial();
          const isTrans = layerOpacities.body < 0.99;
          if (isTrans && orig) {
            child.material.color.copy(orig.color);
          } else {
            child.material.color.set('#3b82f6');
          }
          child.material.opacity = 1.0;
          child.material.transparent = false;
          child.material.clippingPlanes = childPlanes;
          if ('roughness' in child.material) child.material.roughness = 0.4;
          if ('metalness' in child.material) child.material.metalness = 0.2;
          if (!child.material.onBeforeCompileCustomSoma) {
            child.material.onBeforeCompileCustomSoma = true;
            compileCustomShader(child.material, false);
          }
          child.material.needsUpdate = true;
        } else if (isHovered) {
          // Hovered state: Vibrant deep sky blue highlight for body skin
          child.material = orig && orig.material ? orig.material.clone() : new THREE.MeshStandardMaterial();
          child.material.color.set('#0ea5e9');
          child.material.opacity = Math.max(0.85, layerOpacities.body);
          child.material.transparent = true;
          child.material.clippingPlanes = childPlanes;
          if ('roughness' in child.material) child.material.roughness = 0.3;
          if ('metalness' in child.material) child.material.metalness = 0.1;
          if (!child.material.onBeforeCompileCustomSoma) {
            child.material.onBeforeCompileCustomSoma = true;
            compileCustomShader(child.material, false);
          }
          child.material.needsUpdate = true;
        } else {
          // Reverted body skin to its original material/color
          if (orig && orig.material) {
            child.material = orig.material;
            child.material.opacity = layerOpacities.body;
            child.material.transparent = layerOpacities.body < 0.99;
          } else {
            child.material = fresnelMatRef.current;
          }
          child.material.clippingPlanes = childPlanes;
        }
      }
    });

      // 2. Update Skeleton scene materials
    if (skeleton && skeleton.scene) {
      skeleton.scene.traverse((child) => {
        if (child.isMesh) {
          const isSelected = child.name === activeOrgan || highlightedOrgans.includes(child.name) || shareParentRegion(child.name, activeOrgan);
          const isHovered = showSkeleton && (layerOpacities.skeleton > 0.05) && (cursorOrgans.includes(child.name) || child.name === hoveredOrgan || child.name === hoveredMeshName || shareParentRegion(child.name, hoveredOrgan) || shareParentRegion(child.name, hoveredMeshName));
          const isLigament = child.name.toLowerCase().includes('ligament') || child.name.toLowerCase().includes('capsule') || child.name.toLowerCase().includes('tendon');

          // Enable raycasting whenever skeleton layer is visible
          if (!showSkeleton || layerOpacities.skeleton <= 0.05) {
            child.raycast = () => null;
          } else {
            child.raycast = THREE.Mesh.prototype.raycast;
          }

          const applyPlanes = planes.length > 0 && (!activeOrgan || isSelected);
          const childPlanes = applyPlanes ? planes : null;
          child.material.clippingPlanes = childPlanes;

          if (!child.material.onBeforeCompileCustomSoma) {
            child.material.onBeforeCompileCustomSoma = true;
            compileCustomShader(child.material, false);
          }

          if (isSelected) {
            // Selected state: show original styled bone/ligament color when transparency is applied, else solid blue
            const isTrans = layerOpacities.skeleton < 0.99;
            if (isTrans) {
              child.material.color.set(isLigament ? '#f8fafc' : '#eae6df');
            } else {
              child.material.color.set('#3b82f6');
            }
            child.material.opacity = 1.0;
            child.material.transparent = false;
            child.material.roughness = 0.4;
            child.material.metalness = 0.2;
            child.material.needsUpdate = true;
          } else if (isHovered) {
            child.material.color.set('#0ea5e9');
            child.material.opacity = Math.max(0.85, layerOpacities.skeleton);
            child.material.transparent = true;
            child.material.roughness = 0.3;
            child.material.metalness = 0.1;
            child.material.needsUpdate = true;
          } else {
            // Style ligaments and joints pearlescent white, otherwise ivory bone-white
            if (isLigament) {
              child.material.color.set('#f8fafc');
              child.material.roughness = 0.25;
              child.material.metalness = 0.15;
            } else {
              child.material.color.set('#eae6df');
              child.material.roughness = 0.8;
              child.material.metalness = 0.05;
            }
            child.material.opacity = layerOpacities.skeleton;
            child.material.transparent = layerOpacities.skeleton < 0.99;
            child.material.needsUpdate = true;
          }
        }
      });
    }

    // 3. Update Cardiovascular scene materials
    if (cardio && cardio.scene) {
      const cardioOpacity = layerOpacities.cardio ?? 1;
      const cardioVisible = showCardio && cardioOpacity > 0.05;
      // Toggling the layer unmounts the render group, but an already-cached
      // GLB scene can survive in the useGLTF cache. Keep every mesh explicitly
      // hidden so structures such as the external iliac artery can never
      // linger after the layer (and heart) are switched off.
      const ghostWalls = bloodFlowEnabled && cardioVisible;
      cardio.scene.traverse((child) => {
        if (!child.isMesh) return;
        const isSelected = child.name === activeOrgan || highlightedOrgans.includes(child.name) || shareParentRegion(child.name, activeOrgan);
        const isHovered = cardioVisible && (cursorOrgans.includes(child.name) || child.name === hoveredOrgan || child.name === hoveredMeshName || shareParentRegion(child.name, hoveredOrgan) || shareParentRegion(child.name, hoveredMeshName));
        const orig = originalMaterialsRef.current.get(`cardio_${child.name}`);

        child.visible = cardioVisible;
        // Enable raycasting whenever cardio layer is visible
        if (!cardioVisible) {
          child.raycast = () => null;
          return;
        }
        child.raycast = THREE.Mesh.prototype.raycast;

        const applyPlanes = planes.length > 0 && (!activeOrgan || isSelected);
        const childPlanes = applyPlanes ? planes : null;
        const materials = Array.isArray(child.material) ? child.material : [child.material];

        for (const material of materials) {
          if (!material) continue;
          material.clippingPlanes = childPlanes;

          if (!material.onBeforeCompileCustomSoma) {
            material.onBeforeCompileCustomSoma = true;
            compileCustomShader(material, true); // True triggers flowlines pulsing animation
          }

          if (isSelected) {
            // Selected state: show original vascular color when transparency is applied, else solid blue
            const isTrans = cardioOpacity < 0.99;
            if (isTrans && orig) {
              material.color.copy(orig.color);
            } else {
              material.color.set('#3b82f6');
            }
            material.opacity = 1.0;
            material.transparent = false;
            material.needsUpdate = true;
          } else if (isHovered) {
            material.color.set('#0ea5e9');
            material.opacity = Math.max(0.85, cardioOpacity);
            material.transparent = true;
            material.needsUpdate = true;
          } else {
            if (orig) {
              material.color.copy(orig.color);
            }
            material.opacity = cardioOpacity;
            material.transparent = cardioOpacity < 0.99;
            material.needsUpdate = true;
          }

          if (ghostWalls) {
            material.opacity = Math.min(material.opacity, BLOOD_FLOW_GHOST_OPACITY);
            material.transparent = true;
          }
          material.depthWrite = !ghostWalls;
          material.needsUpdate = true;
        }
      });
    }

    // Heart materials are managed inside HeartPrimitive component

    // 5. Update Nervous scene materials & sub-system visibility
    if (nervous && nervous.scene) {
      nervous.scene.traverse((child) => {
        if (child.isMesh) {
          const isSelected = child.name === activeOrgan || highlightedOrgans.includes(child.name) || shareParentRegion(child.name, activeOrgan);
          const orig = originalMaterialsRef.current.get(`nervous_${child.name}`);

          const sub = getNervousMeshSubsystem(child.name);
          const isSubEnabled = !nervousSubsystems || nervousSubsystems[sub] !== false;
          const isHovered = isSubEnabled && (layerOpacities.nervous > 0.05) && (cursorOrgans.includes(child.name) || child.name === hoveredOrgan || child.name === hoveredMeshName || shareParentRegion(child.name, hoveredOrgan) || shareParentRegion(child.name, hoveredMeshName));

          // Check if mesh is an internal placeholder structure
          const meshOrMatName = `${child.name} ${child.material?.name || ''}`.toLowerCase();
          const isInternalStructure = meshOrMatName.includes('anterior segment') || 
                                      meshOrMatName.includes('anterior chamber') || 
                                      meshOrMatName.includes('zonular') || 
                                      meshOrMatName.includes('vitreous');
          const isLens = meshOrMatName.includes('lens');
          const isLayerMesh = !!getLayerExplosionOffset(child.name, child);

          if (isInternalStructure) {
            if (showLayerExplosion && isLayerMesh && isSubEnabled && layerOpacities.nervous > 0.05) {
              child.visible = true;
              child.raycast = THREE.Mesh.prototype.raycast;
              child.material.transparent = true;
              child.material.depthWrite = true;
              if (meshOrMatName.includes('anterior segment') || meshOrMatName.includes('anterior chamber')) {
                child.material.color.set('#0ea5e9');
                child.material.opacity = 0.55;
              } else if (meshOrMatName.includes('zonular')) {
                child.material.color.set('#fde047');
                child.material.opacity = 0.85;
              } else if (meshOrMatName.includes('vitreous')) {
                child.material.color.set('#7dd3fc');
                child.material.opacity = 0.45;
              }
              child.material.needsUpdate = true;
              return;
            } else {
              child.visible = false;
              child.raycast = () => null;
              return;
            }
          }

          if (isLens) {
            if (showLayerExplosion && isSubEnabled && layerOpacities.nervous > 0.05) {
              child.visible = true;
              child.raycast = THREE.Mesh.prototype.raycast;
              child.material.color.set('#0ea5e9'); // Clear optical blue biconvex glass
              child.material.roughness = 0.08;
              child.material.metalness = 0.05;
              child.material.clearcoat = 1.0;
              child.material.clearcoatRoughness = 0.04;
              child.material.transparent = true;
              child.material.opacity = 0.65; // Clearly visible biconvex optical glass lens
              child.material.depthWrite = false;
              child.material.side = THREE.DoubleSide; // Highlights both convex/concave glass curvatures
              child.material.needsUpdate = true;
            } else {
              child.visible = false;
              child.raycast = () => null;
              return;
            }
          }

          const isChoroid = meshOrMatName.includes('posterior segment') || meshOrMatName.includes('choroid');
          if (isChoroid) {
            if (showLayerExplosion && isSubEnabled && layerOpacities.nervous > 0.05) {
              child.visible = true;
              child.raycast = THREE.Mesh.prototype.raycast;
              child.material.color.set('#881337'); // Authentic deep vascular burgundy/wine Choroid
              child.material.roughness = 0.55;
              child.material.transparent = false;
              child.material.opacity = 0.95;
              child.material.depthWrite = true;
              child.material.needsUpdate = true;
            } else {
              child.visible = false;
              child.raycast = () => null;
              return;
            }
          }

          const isCorneaMesh = meshOrMatName.includes('cornea');
          if (isCorneaMesh) {
            child.visible = true;
            child.raycast = () => null; // Translucent optical cornea passes raycast through to internal eye
            if (!isSelected && !isHovered) {
              child.material.color.set('#bae6fd'); // Crystal glass tint visible on white background
              child.material.opacity = 0.45 * layerOpacities.nervous;
              child.material.transparent = true;
              child.material.depthWrite = false;
              child.material.side = THREE.DoubleSide;
              child.material.roughness = 0.10;
              child.material.clearcoat = 1.0;
              child.material.needsUpdate = true;
              return;
            }
          }

          if (!isSubEnabled || layerOpacities.nervous <= 0.05) {
            child.visible = false;
            child.raycast = () => null;
            return;
          }

          // Apply sub-system visibility & raycasting
          child.visible = true;
          child.raycast = THREE.Mesh.prototype.raycast;

          const applyPlanes = planes.length > 0 && (!activeOrgan || isSelected);
          const childPlanes = applyPlanes ? planes : null;
          child.material.clippingPlanes = childPlanes;

          if (!child.material.onBeforeCompileCustomSoma) {
            child.material.onBeforeCompileCustomSoma = true;
            compileCustomShader(child.material, false);
          }

          if (isSelected) {
            // Selected state: show original color when transparency is applied, else solid blue
            const isTrans = layerOpacities.nervous < 0.99;
            if (isTrans && orig) {
              child.material.color.copy(orig.color);
            } else {
              child.material.color.set('#2563eb');
            }
            child.material.opacity = 1.0;
            child.material.transparent = false;
            child.material.needsUpdate = true;
          } else if (isHovered) {
            child.material.color.set('#0ea5e9');
            child.material.opacity = Math.max(0.85, layerOpacities.nervous);
            child.material.transparent = true;
            child.material.needsUpdate = true;
          } else {
            if (orig) {
              child.material.color.copy(orig.color);
            }
            child.material.opacity = layerOpacities.nervous;
            child.material.transparent = layerOpacities.nervous < 0.99;
            child.material.needsUpdate = true;
          }
        }
      });
    }

    // 6. Update Visceral scene materials & sub-system visibility
    if (visceral && visceral.scene) {
      visceral.scene.traverse((child) => {
        if (child.isMesh) {
          const subSystem = getVisceralMeshSubsystem(child.name, child);
          const isSubEnabled = !visceralSubsystems || visceralSubsystems[subSystem] !== false;

          if (!isSubEnabled || layerOpacities.visceral <= 0.05) {
            child.visible = false;
            child.raycast = () => null;
            return;
          }

          // Check if mesh is the outer pleura membrane shell
          const meshOrParentName = `${child.name} ${child.parent?.name || ''} ${child.material?.name || ''}`.toLowerCase();
          const isPleura = meshOrParentName.includes('pleura');

          const isSelected = child.name === activeOrgan || highlightedOrgans.includes(child.name) || shareParentRegion(child.name, activeOrgan);
          const isHovered = isSubEnabled && (layerOpacities.visceral > 0.05) && (cursorOrgans.includes(child.name) || child.name === hoveredOrgan || child.name === hoveredMeshName || shareParentRegion(child.name, hoveredOrgan) || shareParentRegion(child.name, hoveredMeshName));

          if (isPleura && !isSelected && !isHovered) {
            child.visible = false;
            child.raycast = () => null;
            return;
          }

          // Apply sub-system visibility & raycasting
          child.visible = true;
          child.raycast = THREE.Mesh.prototype.raycast;

          const orig = originalMaterialsRef.current.get(`visceral_${child.name}`);

          const applyPlanes = planes.length > 0 && (!activeOrgan || isSelected);
          const childPlanes = applyPlanes ? planes : null;
          child.material.clippingPlanes = childPlanes;

          if (!child.material.onBeforeCompileCustomSoma) {
            child.material.onBeforeCompileCustomSoma = true;
            compileCustomShader(child.material, false);
          }

          const bioMat = getVisceralBiologicalMaterial(child.name, child, child.material?.name);

          if (isSelected) {
            // Selected state: show original color when transparency is applied, else solid blue
            const isTrans = layerOpacities.visceral < 0.99;
            if (isTrans) {
              if (bioMat) child.material.color.set(bioMat.color);
              else if (orig) child.material.color.copy(orig.color);
            } else {
              child.material.color.set('#2563eb');
            }
            child.material.opacity = 1.0;
            child.material.transparent = false;
            child.material.depthWrite = true;
            child.material.side = THREE.DoubleSide;
            child.material.needsUpdate = true;
          } else if (isHovered) {
            child.material.color.set('#0ea5e9');
            child.material.opacity = Math.max(0.85, layerOpacities.visceral);
            child.material.transparent = true;
            child.material.depthWrite = true;
            child.material.needsUpdate = true;
          } else {
            if (bioMat) {
              child.material.color.set(bioMat.color);
              child.material.roughness = bioMat.roughness ?? 0.38;
              child.material.metalness = bioMat.metalness ?? 0.05;
            } else if (orig) {
              child.material.color.copy(orig.color);
              child.material.roughness = orig.roughness;
              child.material.metalness = orig.metalness;
            }
            child.material.opacity = layerOpacities.visceral;
            child.material.transparent = layerOpacities.visceral < 0.95;
            child.material.depthWrite = true;
            child.material.side = THREE.DoubleSide;
            child.material.needsUpdate = true;
          }
        }
      });
    }
  
    // 7. Update Muscular System materials & visibility
    if (muscular && muscular.scene) {
      muscular.scene.traverse((child) => {
        if (child.isMesh) {
          if (!showMuscular || layerOpacities.muscular <= 0.05) {
            child.visible = false;
            child.raycast = () => null;
            return;
          }

          child.visible = true;
          child.raycast = THREE.Mesh.prototype.raycast;

          const canonChild = canonicalMeshKey(child.name);
          const canonActive = canonicalMeshKey(activeOrgan);
          const canonHovered = canonicalMeshKey(hoveredOrgan || hoveredMeshName);

          const isSelected = child.name === activeOrgan || (canonActive && canonChild === canonActive) || highlightedOrgans.includes(child.name) || shareParentRegion(child.name, activeOrgan);
          const isHovered = showMuscular && (layerOpacities.muscular > 0.05) && (cursorOrgans.includes(child.name) || child.name === hoveredOrgan || child.name === hoveredMeshName || (canonHovered && canonChild === canonHovered) || shareParentRegion(child.name, hoveredOrgan) || shareParentRegion(child.name, hoveredMeshName));

          const orig = originalMaterialsRef.current.get(`muscular_${child.name}`);

          const applyPlanes = planes.length > 0 && (!activeOrgan || isSelected);
          const childPlanes = applyPlanes ? planes : null;
          child.material.clippingPlanes = childPlanes;

          if (!child.material.onBeforeCompileCustomSoma) {
            child.material.onBeforeCompileCustomSoma = true;
            compileCustomShader(child.material, false);
          }

          if (isSelected) {
            const isTrans = layerOpacities.muscular < 0.99;
            if (isTrans && orig) {
              child.material.color.copy(orig.color);
              child.material.map = orig.map || null;
              child.material.bumpMap = orig.bumpMap || null;
              child.material.bumpScale = orig.bumpScale ?? 0.0;
            } else {
              child.material.color.set('#38bdf8');
              child.material.map = null;
              child.material.bumpMap = null;
            }
            child.material.opacity = 1.0;
            child.material.transparent = false;
          } else if (isHovered) {
            child.material.color.set('#0ea5e9');
            child.material.map = null;
            child.material.bumpMap = null;
            child.material.opacity = 1.0;
            child.material.transparent = false;
          } else {
            if (orig) {
              child.material.color.copy(orig.color);
              child.material.map = orig.map || null;
              child.material.bumpMap = orig.bumpMap || null;
              child.material.bumpScale = orig.bumpScale ?? 0.0;
              child.material.opacity = orig.transparent && orig.opacity < 1.0 ? orig.opacity * layerOpacities.muscular : layerOpacities.muscular;
              child.material.transparent = layerOpacities.muscular < 0.99 || orig.transparent;
            }
          }
          child.material.needsUpdate = true;
        }
      });
    }

    // 8. Update Muscular Insertions materials & visibility
    if (muscularInsertions && muscularInsertions.scene) {
      muscularInsertions.scene.traverse((child) => {
        if (child.isMesh) {
          if (!showMuscularInsertions || layerOpacities.muscularInsertions <= 0.05) {
            child.visible = false;
            child.raycast = () => null;
            return;
          }

          child.visible = true;
          child.raycast = THREE.Mesh.prototype.raycast;

          const canonChild = canonicalMeshKey(child.name);
          const canonActive = canonicalMeshKey(activeOrgan);
          const canonHovered = canonicalMeshKey(hoveredOrgan || hoveredMeshName);

          const isSelected = child.name === activeOrgan || (canonActive && canonChild === canonActive) || highlightedOrgans.includes(child.name);
          const isHovered = showMuscularInsertions && (layerOpacities.muscularInsertions > 0.05) && (cursorOrgans.includes(child.name) || child.name === hoveredOrgan || child.name === hoveredMeshName || (canonHovered && canonChild === canonHovered));

          const orig = originalMaterialsRef.current.get(`muscular_ins_${child.name}`);

          const applyPlanes = planes.length > 0 && (!activeOrgan || isSelected);
          const childPlanes = applyPlanes ? planes : null;
          child.material.clippingPlanes = childPlanes;

          if (!child.material.onBeforeCompileCustomSoma) {
            child.material.onBeforeCompileCustomSoma = true;
            compileCustomShader(child.material, false);
          }

          if (isSelected) {
            child.material.color.set('#f59e0b'); // Vivid golden-amber highlight contrasting with red origins and blue insertions
            child.material.opacity = 1.0;
            child.material.transparent = false;
          } else if (isHovered) {
            child.material.color.set('#38bdf8'); // Sky blue hover highlight
            child.material.opacity = 1.0;
            child.material.transparent = false;
          } else {
            if (orig) {
              child.material.color.copy(orig.color);
              child.material.opacity = layerOpacities.muscularInsertions;
              child.material.transparent = layerOpacities.muscularInsertions < 0.99;
            }
          }
          child.material.needsUpdate = true;
        }
      });
    }
  }, [activeOrgan, hoveredOrgan, hoveredMeshName, scene, skeleton, cardio, nervous, visceral, muscular, muscularInsertions, highlightedOrgans, cursorOrgans, layerOpacities, nervousSubsystems, visceralSubsystems, showLayerExplosion, showBody, showCardio, showSkeleton, showMuscular, showMuscularInsertions, clipX, clipY, clipZ, clipEnabledX, clipEnabledY, clipEnabledZ, bloodFlowEnabled]);

  // Handle pointer interactions across all systems
  const handlePointerMove = (e) => {
    if (e.object && e.object.isMesh) {
      if (!e.object.visible) return;

      // If mesh belongs to a disabled nervous or visceral subsystem, ignore
      const nervousSub = getNervousMeshSubsystem(e.object.name);
      if (nervousSubsystems && nervousSubsystems[nervousSub] === false) {
        return;
      }

      const visceralSub = getVisceralMeshSubsystem(e.object.name, e.object);
      if (visceralSubsystems && visceralSubsystems[visceralSub] === false) {
        return;
      }

      // Valid solid, visible mesh target - consume event and apply hover
      e.stopPropagation();
      const meshName = e.object.name;
      if (meshName && meshName !== hoveredMeshName) {
        setHoveredMeshName(meshName);
        if (onHoverOrgan) onHoverOrgan(meshName);
      }
    }
  };

  const handlePointerOut = () => {
    setHoveredMeshName(null);
    if (onHoverOrgan) onHoverOrgan(null);
  };

  const handlePointerClick = (e) => {
    if (e.object && e.object.isMesh) {
      if (!e.object.visible) return;

      // If mesh belongs to a disabled nervous or visceral subsystem, ignore
      const nervousSub = getNervousMeshSubsystem(e.object.name);
      if (nervousSubsystems && nervousSubsystems[nervousSub] === false) {
        return;
      }

      const visceralSub = getVisceralMeshSubsystem(e.object.name, e.object);
      if (visceralSubsystems && visceralSubsystems[visceralSub] === false) {
        return;
      }

      e.stopPropagation();
      const meshName = e.object.name;
      if (meshName && onSelectOrgan) {
        onSelectOrgan(meshName);
      }
    }
  };

  return (
    <group
      ref={modelRef}
      scale={1.4}
      position={[0, -1.2, 0]}
      onPointerMove={handlePointerMove}
      onPointerOut={handlePointerOut}
      onClick={handlePointerClick}
    >
      {/* Layer loaders: mounting one is what triggers its GLB download. */}
      {(showSkeleton || skeleton) && (
        <Suspense fallback={null}>
          <GlbLayer layer="skeleton" url="SkeletonJoints.glb" onLoad={registerLayer} />
        </Suspense>
      )}
      {(showCardio || cardio) && (
        <Suspense fallback={null}>
          <GlbLayer layer="cardio" url="Cardiovascular_system.glb" onLoad={registerLayer} />
        </Suspense>
      )}
      {(showNervous || nervous) && (
        <Suspense fallback={null}>
          <GlbLayer layer="nervous" url="Nervous_system.glb" onLoad={registerLayer} />
        </Suspense>
      )}
      {(showVisceral || visceral) && (
        <Suspense fallback={null}>
          <GlbLayer layer="visceral" url="Visceral_systems.glb" onLoad={registerLayer} />
        </Suspense>
      )}
      {(showMuscular || muscular) && (
        <Suspense fallback={null}>
          <GlbLayer layer="muscular" url="Muscular_system.glb" onLoad={registerLayer} />
        </Suspense>
      )}
      {(showMuscularInsertions || muscularInsertions) && (
        <Suspense fallback={null}>
          <GlbLayer layer="muscularInsertions" url="Muscular_insertions.glb" onLoad={registerLayer} />
        </Suspense>
      )}

      {showBody && (
        <primitive object={scene} />
      )}
      {showSkeleton && skeleton && (
        <primitive object={skeleton.scene} />
      )}
      {showCardio && cardio && (
        <group name="cardio-group">
          <primitive object={cardio.scene} />
        </group>
      )}
      <HeartModel
        showHeart={showHeart}
        showCardio={showCardio}
        cardio={cardio}
        activeOrgan={activeOrgan}
        hoveredOrgan={hoveredOrgan}
        hoveredMeshName={hoveredMeshName}
        setHoveredMeshName={setHoveredMeshName}
        onSelectOrgan={onSelectOrgan}
        onHoverOrgan={onHoverOrgan}
        highlightedOrgans={highlightedOrgans}
        cursorOrgans={cursorOrgans}
        heartbeatActive={heartbeatActive}
        heartbeatBpm={heartbeatBpm}
        enableArrhythmia={enableArrhythmia}
        bloodFlowEnabled={bloodFlowEnabled}
        layerOpacities={layerOpacities}
        clipX={clipX}
        clipY={clipY}
        clipZ={clipZ}
        clipEnabledX={clipEnabledX}
        clipEnabledY={clipEnabledY}
        clipEnabledZ={clipEnabledZ}
      />
      {bloodFlowEnabled && (
        <BloodFlowCells
          showHeart={showHeart}
          showCardio={showCardio}
          layerOpacities={layerOpacities}
          heartbeatActive={heartbeatActive}
          heartbeatBpm={heartbeatBpm}
          enableArrhythmia={enableArrhythmia}
        />
      )}
      {showNervous && nervous && (
        <group name="nervous-group">
          <primitive object={nervous.scene} />
        </group>
      )}
      {showVisceral && visceral && (
        <group name="visceral-group">
          <primitive object={visceral.scene} />
        </group>
      )}
      {showMuscular && muscular && (
        <group name="muscular-group">
          <primitive object={muscular.scene} />
        </group>
      )}
      {showMuscularInsertions && muscularInsertions && (
        <group name="muscular-insertions-group">
          <primitive object={muscularInsertions.scene} />
        </group>
      )}
    </group>
  );
}
