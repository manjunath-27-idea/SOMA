import { useRef, useEffect, useState, Suspense } from 'react';
import { useGLTF, Html } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { cardioAnatomyData } from './CardioAnatomyData';

function ModelSpinner({ isAppLoaded }) {
  if (!isAppLoaded) return null;
  return (
    <Html center>
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'rgba(255, 255, 255, 0.85)',
        backdropFilter: 'blur(8px)',
        padding: '12px 16px',
        borderRadius: '12px',
        boxShadow: '0 4px 20px rgba(0, 0, 0, 0.08)',
        border: '1px solid rgba(226, 232, 240, 0.8)',
        gap: '10px',
        whiteSpace: 'nowrap',
        pointerEvents: 'none',
        userSelect: 'none',
        transform: 'scale(0.8)'
      }}>
        <div style={{
          width: '16px',
          height: '16px',
          border: '2px solid #e2e8f0',
          borderTopColor: '#3b82f6',
          borderRadius: '50%',
          animation: 'spin 0.8s linear infinite'
        }} />
        <span style={{
          fontSize: '12px',
          fontWeight: '600',
          color: '#475569',
          fontFamily: 'sans-serif'
        }}>Loading 3D asset...</span>
        <style>{`
          @keyframes spin {
            0% { transform: rotate(0deg); }
            100% { transform: rotate(360deg); }
          }
        `}</style>
      </div>
    </Html>
  );
}

const getGlbUrl = (path) => {
  // Always load GLB assets relatively from the local server/origin to ensure reliability,
  // speed, and support for large files across both development (localhost) and production (GitHub Pages).
  // This bypasses third-party CDN size limits (jsDelivr 403s on >50MB files) and cache delay issues.
  const cleanPath = path.replace(/^\.\//, '');
  return `./${cleanPath}`;
};

// Shared Helpers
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

const normalizeMeshName = (name) => {
  if (!name) return '';
  let clean = name.toLowerCase().trim();
  
  // Strip trailing .g, .j, .t helper suffixes
  clean = clean.replace(/[._][gjt](\b|[._]|$)/i, '');
  
  // 1. Strip system prefix at the start
  clean = clean.replace(/^(head|arm|leg|neck|back|chest|abdomen|pelvis|cardio|nervous|visceral|skeleton|heart)[._\s]?/i, '');
  
  // 2. Strip side suffixes like l/r separated by dot, space, underscore, or attached directly
  clean = clean.replace(/[._\s][lr](\b|[._\s]|$)/i, '');
  clean = clean.replace(/\b(bone|region|muscle|joint|ligament|vessel|artery|vein|nerve|cartilage|disc|atrium|ventricle|arch|sinus|tract|lobe|organ|tissue|tendon)[lr]$/i, '$1');
  
  // 3. Strip trailing numerical suffixes like .001, _2
  clean = clean.replace(/[._\s]?\d+[._\s\d]*$/, '');
  clean = clean.replace(/(\D)\d+$/, '$1');
  
  // Replace underscores and dots with spaces and trim
  return clean.replace(/[._]/g, ' ').trim();
};

const shareParentRegion = (name1, name2) => {
  if (!name1 || !name2) return false;
  return normalizeMeshName(name1) === normalizeMeshName(name2);
};

const handlePointerMove = (e, setHoveredMeshName, onHoverOrgan) => {
  e.stopPropagation();
  if (e.face && e.object && e.object.isMesh) {
    const meshName = getAnatomicalName(e.object);
    setHoveredMeshName(meshName);
    if (onHoverOrgan) onHoverOrgan(meshName);
  }
};

const handlePointerOut = (e, setHoveredMeshName, onHoverOrgan) => {
  e.stopPropagation();
  setHoveredMeshName(null);
  if (onHoverOrgan) onHoverOrgan(null);
};

const handlePointerClick = (e, onSelectOrgan) => {
  e.stopPropagation();
  if (e.object && e.object.isMesh) {
    const meshName = getAnatomicalName(e.object);
    if (onSelectOrgan) {
      onSelectOrgan(meshName);
    }
  }
};

// 1. Skeleton Model (Loaded by default)
function SkeletonModel({ showSkeleton, activeOrgan, hoveredOrgan, hoveredMeshName, setHoveredMeshName, onSelectOrgan, onHoverOrgan, highlightedOrgans }) {
  if (!showSkeleton) return null;
  const skeleton = useGLTF(getGlbUrl('./SkeletonJoints.glb'));
  
  useEffect(() => {
    if (skeleton && skeleton.scene) {
      skeleton.scene.traverse((child) => {
        if (child.isMesh) {
          if (!(child.material instanceof THREE.MeshStandardMaterial) || child.material.name !== 'soma-bone') {
            child.material = new THREE.MeshStandardMaterial({
              name: 'soma-bone',
              color: new THREE.Color('#eae6df'), // Clean, realistic ivory/bone-white
              roughness: 0.8,
              metalness: 0.05,
              side: THREE.DoubleSide
            });
          }
        }
      });
    }
  }, [skeleton]);

  useEffect(() => {
    if (skeleton && skeleton.scene) {
      skeleton.scene.traverse((child) => {
        if (child.isMesh) {
          const anatomicalName = getAnatomicalName(child);
          const cleanChild = normalizeMeshName(anatomicalName);
          const isSelected = cleanChild === normalizeMeshName(activeOrgan) || highlightedOrgans.some(org => normalizeMeshName(org) === cleanChild) || shareParentRegion(anatomicalName, activeOrgan);
          const isHovered = cleanChild === normalizeMeshName(hoveredOrgan) || cleanChild === normalizeMeshName(hoveredMeshName) || shareParentRegion(anatomicalName, hoveredOrgan) || shareParentRegion(anatomicalName, hoveredMeshName);

          if (isSelected) {
            child.material.color.set('#3b82f6');
            child.material.opacity = 1.0;
            child.material.transparent = false;
            child.material.roughness = 0.4;
            child.material.metalness = 0.2;
            child.material.needsUpdate = true;
          } else if (isHovered) {
            child.material.color.set('#cbd5e1');
            child.material.opacity = 0.95;
            child.material.transparent = true;
            child.material.roughness = 0.6;
            child.material.metalness = 0.1;
            child.material.needsUpdate = true;
          } else {
            child.material.color.set('#eae6df');
            child.material.opacity = 1.0;
            child.material.transparent = false;
            child.material.roughness = 0.8;
            child.material.metalness = 0.05;
            child.material.needsUpdate = true;
          }
        }
      });
    }
  }, [skeleton, activeOrgan, hoveredOrgan, hoveredMeshName, highlightedOrgans]);

  return (
    <primitive
      object={skeleton.scene}
      onPointerMove={(e) => handlePointerMove(e, setHoveredMeshName, onHoverOrgan)}
      onPointerOut={(e) => handlePointerOut(e, setHoveredMeshName, onHoverOrgan)}
      onClick={(e) => handlePointerClick(e, onSelectOrgan)}
    />
  );
}

// 2. Body Model (Lazy-loaded)
function BodyModel({ showBody, activeOrgan, hoveredOrgan, hoveredMeshName, setHoveredMeshName, onSelectOrgan, onHoverOrgan, highlightedOrgans }) {
  if (!showBody) return null;
  const { scene } = useGLTF(getGlbUrl('./human_model.glb'));
  const originalMaterialsRef = useRef(new Map());

  useEffect(() => {
    if (scene) {
      scene.traverse((child) => {
        if (child.isMesh) {
          const cacheKey = `body_${child.name}`;
          if (!originalMaterialsRef.current.has(cacheKey)) {
            const originalMat = child.material;
            originalMaterialsRef.current.set(cacheKey, {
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
            child.material = originalMat.clone();
            child.material.side = THREE.FrontSide;
          }
        }
      });
    }
  }, [scene]);

  useEffect(() => {
    if (scene) {
      scene.traverse((child) => {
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
          const anatomicalName = getAnatomicalName(child);
          const cleanChild = normalizeMeshName(anatomicalName);
          const isSelected = cleanChild === normalizeMeshName(activeOrgan) || highlightedOrgans.some(org => normalizeMeshName(org) === cleanChild) || shareParentRegion(anatomicalName, activeOrgan);
          const isHovered = cleanChild === normalizeMeshName(hoveredOrgan) || cleanChild === normalizeMeshName(hoveredMeshName) || shareParentRegion(anatomicalName, hoveredOrgan) || shareParentRegion(anatomicalName, hoveredMeshName);
          const orig = originalMaterialsRef.current.get(`body_${child.name}`);

          if (isSelected) {
            child.material.color.set('#3b82f6');
            child.material.map = null;
            child.material.normalMap = null;
            child.material.bumpMap = null;
            child.material.roughnessMap = null;
            child.material.metalnessMap = null;
            child.material.opacity = 1.0;
            child.material.transparent = false;
            if ('roughness' in child.material) child.material.roughness = 0.4;
            if ('metalness' in child.material) child.material.metalness = 0.2;
            child.material.needsUpdate = true;
          } else if (isHovered) {
            child.material.color.set('#cbd5e1');
            child.material.map = null;
            child.material.normalMap = null;
            child.material.bumpMap = null;
            child.material.roughnessMap = null;
            child.material.metalnessMap = null;
            child.material.opacity = 0.95;
            child.material.transparent = true;
            if ('roughness' in child.material) child.material.roughness = 0.6;
            if ('metalness' in child.material) child.material.metalness = 0.1;
            child.material.needsUpdate = true;
          } else {
            if (orig) {
              child.material.color.copy(orig.color);
              child.material.map = orig.map;
              child.material.normalMap = orig.normalMap;
              child.material.bumpMap = orig.bumpMap;
              child.material.roughnessMap = orig.roughnessMap;
              child.material.metalnessMap = orig.metalnessMap;
              child.material.opacity = orig.opacity;
              child.material.transparent = orig.transparent;
              if ('roughness' in child.material) child.material.roughness = orig.roughness;
              if ('metalness' in child.material) child.material.metalness = orig.metalness;
              child.material.needsUpdate = true;
            } else {
              child.material.color.set('#f8fafc'); 
              child.material.opacity = 0.85;
              child.material.transparent = true;
              if ('roughness' in child.material) child.material.roughness = 0.7;
              if ('metalness' in child.material) child.material.metalness = 0.1;
              child.material.needsUpdate = true;
            }
          }
        }
      });
    }
  }, [scene, activeOrgan, hoveredOrgan, hoveredMeshName, highlightedOrgans]);

  return (
    <primitive
      object={scene}
      onPointerMove={(e) => handlePointerMove(e, setHoveredMeshName, onHoverOrgan)}
      onPointerOut={(e) => handlePointerOut(e, setHoveredMeshName, onHoverOrgan)}
      onClick={(e) => handlePointerClick(e, onSelectOrgan)}
    />
  );
}

// 3. Cardiovascular Model (Lazy-loaded)
function CardioModel({ showCardio, activeOrgan, hoveredOrgan, hoveredMeshName, setHoveredMeshName, onSelectOrgan, onHoverOrgan, highlightedOrgans, enableFlowlines = false }) {
  if (!showCardio) return null;
  const cardio = useGLTF(getGlbUrl('./Cardiovascular_system.glb'));
  const originalMaterialsRef = useRef(new Map());

  const uniformsRef = useRef({
    uTime: { value: 0 },
    uEnableFlow: { value: 0.0 },
    uFlowColor: { value: new THREE.Color('#93c5fd') } // Sleek cyan-blue pulse
  });

  useFrame((state) => {
    uniformsRef.current.uTime.value = state.clock.getElapsedTime();
    uniformsRef.current.uEnableFlow.value = enableFlowlines ? 1.0 : 0.0;
  });

  useEffect(() => {
    if (cardio && cardio.scene) {
      cardio.scene.traverse((child) => {
        if (child.isMesh) {
          // Hide cardiovascular heart meshes
          const isCardioHeart = cardioAnatomyData[child.name]?.group === 'Heart';
          if (isCardioHeart) {
            child.visible = false;
          }
          
          const cacheKey = `cardio_${child.name}`;
          if (!originalMaterialsRef.current.has(cacheKey)) {
            const originalMat = child.material;
            const clonedMat = originalMat.clone();
            clonedMat.side = THREE.FrontSide;

            // Inject shader code to create glowing flowlines on top of PBR rendering
            clonedMat.onBeforeCompile = (shader) => {
              shader.uniforms.uTime = uniformsRef.current.uTime;
              shader.uniforms.uEnableFlow = uniformsRef.current.uEnableFlow;
              shader.uniforms.uFlowColor = uniformsRef.current.uFlowColor;

              shader.vertexShader = shader.vertexShader.replace(
                '#include <common>',
                `#include <common>
                 varying vec3 vLocalPosition;`
              );
              shader.vertexShader = shader.vertexShader.replace(
                '#include <begin_vertex>',
                `#include <begin_vertex>
                 vLocalPosition = position;`
              );

              shader.fragmentShader = shader.fragmentShader.replace(
                '#include <common>',
                `#include <common>
                 varying vec3 vLocalPosition;
                 uniform float uTime;
                 uniform float uEnableFlow;
                 uniform vec3 uFlowColor;`
              );
              shader.fragmentShader = shader.fragmentShader.replace(
                '#include <dithering_fragment>',
                `#include <dithering_fragment>
                 if (uEnableFlow > 0.5) {
                   float wave = sin(vLocalPosition.y * 15.0 - uTime * 4.0) * 0.5 + 0.5;
                   float pulse = pow(wave, 12.0);
                   gl_FragColor.rgb = mix(gl_FragColor.rgb, uFlowColor, pulse * 0.9);
                 }`
              );
            };

            originalMaterialsRef.current.set(cacheKey, {
              color: clonedMat.color.clone(),
              map: originalMat.map || null,
              normalMap: originalMat.normalMap || null,
              bumpMap: originalMat.bumpMap || null,
              roughnessMap: originalMat.roughnessMap || null,
              metalnessMap: originalMat.metalnessMap || null,
              roughness: clonedMat.roughness ?? 0.7,
              metalness: clonedMat.metalness ?? 0.1,
              opacity: originalMat.opacity ?? 1.0,
              transparent: originalMat.transparent ?? false
            });
            child.material = clonedMat;
          }
        }
      });
    }
  }, [cardio]);

  useEffect(() => {
    if (cardio && cardio.scene) {
      cardio.scene.traverse((child) => {
        if (child.isMesh) {
          const isCardioHeart = cardioAnatomyData[child.name]?.group === 'Heart';
          if (isCardioHeart) {
            child.visible = false;
            return;
          }

          const anatomicalName = getAnatomicalName(child);
          const cleanChild = normalizeMeshName(anatomicalName);
          const isSelected = cleanChild === normalizeMeshName(activeOrgan) || highlightedOrgans.some(org => normalizeMeshName(org) === cleanChild) || shareParentRegion(anatomicalName, activeOrgan);
          const isHovered = cleanChild === normalizeMeshName(hoveredOrgan) || cleanChild === normalizeMeshName(hoveredMeshName) || shareParentRegion(anatomicalName, hoveredOrgan) || shareParentRegion(anatomicalName, hoveredMeshName);
          const orig = originalMaterialsRef.current.get(`cardio_${child.name}`);

          if (isSelected) {
            child.material.color.set('#3b82f6');
            child.material.map = null;
            child.material.normalMap = null;
            child.material.bumpMap = null;
            child.material.roughnessMap = null;
            child.material.metalnessMap = null;
            child.material.opacity = 1.0;
            child.material.transparent = false;
            if ('roughness' in child.material) child.material.roughness = 0.4;
            if ('metalness' in child.material) child.material.metalness = 0.2;
            child.material.needsUpdate = true;
          } else if (isHovered) {
            child.material.color.set('#cbd5e1');
            child.material.map = null;
            child.material.normalMap = null;
            child.material.bumpMap = null;
            child.material.roughnessMap = null;
            child.material.metalnessMap = null;
            child.material.opacity = 0.95;
            child.material.transparent = true;
            if ('roughness' in child.material) child.material.roughness = 0.6;
            if ('metalness' in child.material) child.material.metalness = 0.1;
            child.material.needsUpdate = true;
          } else {
            if (orig) {
              child.material.color.copy(orig.color);
              child.material.map = orig.map;
              child.material.normalMap = orig.normalMap;
              child.material.bumpMap = orig.bumpMap;
              child.material.roughnessMap = orig.roughnessMap;
              child.material.metalnessMap = orig.metalnessMap;
              child.material.opacity = orig.opacity;
              child.material.transparent = orig.transparent;
              if ('roughness' in child.material) child.material.roughness = orig.roughness;
              if ('metalness' in child.material) child.material.metalness = orig.metalness;
              child.material.needsUpdate = true;
            }
          }
        }
      });
    }
  }, [cardio, activeOrgan, hoveredOrgan, hoveredMeshName, highlightedOrgans]);

  return (
    <primitive
      object={cardio.scene}
      onPointerMove={(e) => handlePointerMove(e, setHoveredMeshName, onHoverOrgan)}
      onPointerOut={(e) => handlePointerOut(e, setHoveredMeshName, onHoverOrgan)}
      onClick={(e) => handlePointerClick(e, onSelectOrgan)}
    />
  );
}

// 4. Nervous Model (Lazy-loaded)
function NervousModel({ showNervous, activeOrgan, hoveredOrgan, hoveredMeshName, setHoveredMeshName, onSelectOrgan, onHoverOrgan, highlightedOrgans, enableFlowlines = false }) {
  if (!showNervous) return null;
  const nervous = useGLTF(getGlbUrl('./Nervous_system.glb?v=3'));
  const originalMaterialsRef = useRef(new Map());

  const uniformsRef = useRef({
    uTime: { value: 0 },
    uEnableFlow: { value: 0.0 },
    uFlowColor: { value: new THREE.Color('#fbbf24') } // Electric amber/yellow pulse
  });

  useFrame((state) => {
    uniformsRef.current.uTime.value = state.clock.getElapsedTime();
    uniformsRef.current.uEnableFlow.value = enableFlowlines ? 1.0 : 0.0;
  });

  useEffect(() => {
    if (nervous && nervous.scene) {
      nervous.scene.traverse((child) => {
        if (child.isMesh) {
          const cacheKey = `nervous_${child.name}`;
          if (!originalMaterialsRef.current.has(cacheKey)) {
            const originalMat = child.material;
            const clonedMat = originalMat.clone();
            clonedMat.side = THREE.FrontSide;

            const nameLower = child.name.toLowerCase();
            if (nameLower.includes('segment of eyeball') || nameLower.includes('chamber of eyeball') || nameLower.includes('axis of eyeball') || nameLower.includes('meridians of eyeball')) {
              clonedMat.transparent = true;
              clonedMat.opacity = 0.0;
              clonedMat.visible = false;
            } else if (nameLower.includes('cornea')) {
              clonedMat.transparent = true;
              clonedMat.opacity = 0.3; // Beautiful warm transparent brown eye lens dome!
            } else if (nameLower.includes('lens')) {
              clonedMat.transparent = true;
              clonedMat.opacity = 0.15;
            } else if (nameLower.includes('vitreous')) {
              clonedMat.transparent = true;
              clonedMat.opacity = 0.03;
            } else if (nameLower.includes('tympanic')) {
              clonedMat.transparent = true;
              clonedMat.opacity = 0.4;
            }

            // Inject shader code to create glowing flowlines on top of PBR rendering
            clonedMat.onBeforeCompile = (shader) => {
              shader.uniforms.uTime = uniformsRef.current.uTime;
              shader.uniforms.uEnableFlow = uniformsRef.current.uEnableFlow;
              shader.uniforms.uFlowColor = uniformsRef.current.uFlowColor;

              shader.vertexShader = shader.vertexShader.replace(
                '#include <common>',
                `#include <common>
                 varying vec3 vLocalPosition;`
              );
              shader.vertexShader = shader.vertexShader.replace(
                '#include <begin_vertex>',
                `#include <begin_vertex>
                 vLocalPosition = position;`
              );

              shader.fragmentShader = shader.fragmentShader.replace(
                '#include <common>',
                `#include <common>
                 varying vec3 vLocalPosition;
                 uniform float uTime;
                 uniform float uEnableFlow;
                 uniform vec3 uFlowColor;`
              );
              shader.fragmentShader = shader.fragmentShader.replace(
                '#include <dithering_fragment>',
                `#include <dithering_fragment>
                 if (uEnableFlow > 0.5) {
                   float wave = sin(vLocalPosition.y * 12.0 - uTime * 3.5) * 0.5 + 0.5;
                   float pulse = pow(wave, 12.0);
                   gl_FragColor.rgb = mix(gl_FragColor.rgb, uFlowColor, pulse * 0.95);
                 }`
              );
            };

            originalMaterialsRef.current.set(cacheKey, {
              color: clonedMat.color.clone(),
              map: originalMat.map || null,
              normalMap: originalMat.normalMap || null,
              bumpMap: originalMat.bumpMap || null,
              roughnessMap: originalMat.roughnessMap || null,
              metalnessMap: originalMat.metalnessMap || null,
              roughness: clonedMat.roughness ?? 0.7,
              metalness: clonedMat.metalness ?? 0.1,
              opacity: clonedMat.opacity ?? 1.0,
              transparent: clonedMat.transparent ?? false
            });
            child.material = clonedMat;
          }
        }
      });
    }
  }, [nervous]);

  useEffect(() => {
    if (nervous && nervous.scene) {
      nervous.scene.traverse((child) => {
        if (child.isMesh) {
          const anatomicalName = getAnatomicalName(child);
          const cleanChild = normalizeMeshName(anatomicalName);
          const isSelected = cleanChild === normalizeMeshName(activeOrgan) || highlightedOrgans.some(org => normalizeMeshName(org) === cleanChild) || shareParentRegion(anatomicalName, activeOrgan);
          const isHovered = cleanChild === normalizeMeshName(hoveredOrgan) || cleanChild === normalizeMeshName(hoveredMeshName) || shareParentRegion(anatomicalName, hoveredOrgan) || shareParentRegion(anatomicalName, hoveredMeshName);
          const orig = originalMaterialsRef.current.get(`nervous_${child.name}`);

          if (isSelected) {
            child.material.color.set('#3b82f6');
            child.material.map = null;
            child.material.normalMap = null;
            child.material.bumpMap = null;
            child.material.roughnessMap = null;
            child.material.metalnessMap = null;
            child.material.opacity = 1.0;
            child.material.transparent = false;
            if ('roughness' in child.material) child.material.roughness = 0.4;
            if ('metalness' in child.material) child.material.metalness = 0.2;
            child.material.needsUpdate = true;
          } else if (isHovered) {
            child.material.color.set('#cbd5e1');
            child.material.map = null;
            child.material.normalMap = null;
            child.material.bumpMap = null;
            child.material.roughnessMap = null;
            child.material.metalnessMap = null;
            child.material.opacity = 0.95;
            child.material.transparent = true;
            if ('roughness' in child.material) child.material.roughness = 0.6;
            if ('metalness' in child.material) child.material.metalness = 0.1;
            child.material.needsUpdate = true;
          } else {
            if (orig) {
              child.material.color.copy(orig.color);
              child.material.map = orig.map;
              child.material.normalMap = orig.normalMap;
              child.material.bumpMap = orig.bumpMap;
              child.material.roughnessMap = orig.roughnessMap;
              child.material.metalnessMap = orig.metalnessMap;
              child.material.opacity = orig.opacity;
              child.material.transparent = orig.transparent;
              if ('roughness' in child.material) child.material.roughness = orig.roughness;
              if ('metalness' in child.material) child.material.metalness = orig.metalness;
              child.material.needsUpdate = true;
            }
          }
        }
      });
    }
  }, [nervous, activeOrgan, hoveredOrgan, hoveredMeshName, highlightedOrgans]);

  return (
    <primitive
      object={nervous.scene}
      onPointerMove={(e) => handlePointerMove(e, setHoveredMeshName, onHoverOrgan)}
      onPointerOut={(e) => handlePointerOut(e, setHoveredMeshName, onHoverOrgan)}
      onClick={(e) => handlePointerClick(e, onSelectOrgan)}
    />
  );
}

// 5. Visceral Model (Lazy-loaded)
// 5. Visceral Model (Lazy-loaded)
function VisceralModel({ showVisceral, activeOrgan, hoveredOrgan, hoveredMeshName, setHoveredMeshName, onSelectOrgan, onHoverOrgan, highlightedOrgans }) {
  if (!showVisceral) return null;
  const visceral = useGLTF(getGlbUrl('./Visceral_systems.glb?v=6'));
  const originalMaterialsRef = useRef(new Map());

  useEffect(() => {
    if (visceral && visceral.scene) {
      visceral.scene.traverse((child) => {
        if (child.isMesh) {
          const cacheKey = `visceral_${child.name}`;
          if (!originalMaterialsRef.current.has(cacheKey)) {
            const originalMat = child.material;
            
            if (Array.isArray(originalMat)) {
              const clonedMats = originalMat.map(m => {
                const cloned = m.clone();
                cloned.side = THREE.FrontSide;
                return cloned;
              });
              
              originalMaterialsRef.current.set(cacheKey, {
                isArray: true,
                materials: clonedMats.map(clonedMat => ({
                  color: clonedMat.color.clone(),
                  map: clonedMat.map || null,
                  normalMap: clonedMat.normalMap || null,
                  bumpMap: clonedMat.bumpMap || null,
                  roughnessMap: clonedMat.roughnessMap || null,
                  metalnessMap: clonedMat.metalnessMap || null,
                  roughness: clonedMat.roughness ?? 0.7,
                  metalness: clonedMat.metalness ?? 0.1,
                  opacity: clonedMat.opacity ?? 1.0,
                  transparent: clonedMat.transparent ?? false
                }))
              });
              child.material = clonedMats;
            } else {
              const clonedMat = originalMat.clone();
              clonedMat.side = THREE.FrontSide;

              originalMaterialsRef.current.set(cacheKey, {
                isArray: false,
                color: clonedMat.color.clone(),
                map: originalMat.map || null,
                normalMap: originalMat.normalMap || null,
                bumpMap: originalMat.bumpMap || null,
                roughnessMap: originalMat.roughnessMap || null,
                metalnessMap: originalMat.metalnessMap || null,
                roughness: clonedMat.roughness ?? 0.7,
                metalness: clonedMat.metalness ?? 0.1,
                opacity: clonedMat.opacity ?? 1.0,
                transparent: clonedMat.transparent ?? false
              });
              child.material = clonedMat;
            }
          }
        }
      });
    }
  }, [visceral]);

  useEffect(() => {
    if (visceral && visceral.scene) {
      visceral.scene.traverse((child) => {
        if (child.isMesh) {
          const anatomicalName = getAnatomicalName(child);
          const cleanChild = normalizeMeshName(anatomicalName);
          const isSelected = cleanChild === normalizeMeshName(activeOrgan) || highlightedOrgans.some(org => normalizeMeshName(org) === cleanChild) || shareParentRegion(anatomicalName, activeOrgan);
          const isHovered = cleanChild === normalizeMeshName(hoveredOrgan) || cleanChild === normalizeMeshName(hoveredMeshName) || shareParentRegion(anatomicalName, hoveredOrgan) || shareParentRegion(anatomicalName, hoveredMeshName);
          const orig = originalMaterialsRef.current.get(`visceral_${child.name}`);

          const applyStyle = (mat, origMatInfo) => {
            if (isSelected) {
              mat.color.set('#3b82f6');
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
              mat.color.set('#cbd5e1');
              mat.map = null;
              mat.normalMap = null;
              mat.bumpMap = null;
              mat.roughnessMap = null;
              mat.metalnessMap = null;
              mat.opacity = 0.95;
              mat.transparent = true;
              if ('roughness' in mat) mat.roughness = 0.6;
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

          if (Array.isArray(child.material)) {
            child.material.forEach((mat, idx) => {
              const origMatInfo = orig && orig.isArray ? orig.materials[idx] : null;
              applyStyle(mat, origMatInfo);
            });
          } else {
            applyStyle(child.material, orig);
          }
        }
      });
    }
  }, [visceral, activeOrgan, hoveredOrgan, hoveredMeshName, highlightedOrgans]);

  return (
    <primitive
      object={visceral.scene}
      onPointerMove={(e) => handlePointerMove(e, setHoveredMeshName, onHoverOrgan)}
      onPointerOut={(e) => handlePointerOut(e, setHoveredMeshName, onHoverOrgan)}
      onClick={(e) => handlePointerClick(e, onSelectOrgan)}
    />
  );
}

// 5. Heart Color Matcher (Loads Cardio.glb on-demand only when Cardio is enabled to copy colors)
function HeartColorMatcher({ heartScene, originalMaterialsRef }) {
  const cardio = useGLTF(getGlbUrl('./Cardiovascular_system.glb'));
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

// 6. Heart Model (Lazy-loaded, manages its own heartbeat vertex shader & custom depth)
function HeartPrimitive({ showCardio, activeOrgan, hoveredOrgan, hoveredMeshName, setHoveredMeshName, onSelectOrgan, onHoverOrgan, highlightedOrgans, heartbeatActive, heartbeatBpm }) {
  const heart = useGLTF(getGlbUrl('./Heart.glb'));
  const originalMaterialsRef = useRef(new Map());
  const heartbeatPhaseRef = useRef(0);
  const heartCenterRef = useRef(new THREE.Vector3());
  const heartYMinRef = useRef(-0.1);
  const heartYMaxRef = useRef(0.1);
  const needsResetRef = useRef(false);

  useFrame((state, delta) => {
    if (heartbeatActive) {
      const bps = heartbeatBpm / 60;
      heartbeatPhaseRef.current += delta * bps;
      const p = heartbeatPhaseRef.current % 1.0;

      let atriaScale = 1.0;
      let ventricleScale = 1.0;

      if (p < 0.15) {
        const pAtria = p / 0.15;
        atriaScale = 1.0 - 0.08 * Math.sin(pAtria * Math.PI);
        ventricleScale = 1.0 + 0.02 * Math.sin(pAtria * Math.PI);
      } else if (p >= 0.15 && p < 0.50) {
        const pVent = (p - 0.15) / 0.35;
        ventricleScale = 1.0 - 0.14 * Math.sin(pVent * Math.PI);
        atriaScale = 1.0 + 0.03 * Math.sin(pVent * Math.PI);
      }

      let jiggle = 0;
      if (p >= 0.18 && p < 0.33) {
        const d = p - 0.18;
        jiggle += 0.015 * Math.exp(-25 * d) * Math.sin(60 * Math.PI * d);
      }
      if (p >= 0.50 && p < 0.70) {
        const d = p - 0.50;
        jiggle += 0.012 * Math.exp(-20 * d) * Math.sin(50 * Math.PI * d);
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

            if (child.material && child.material.userData && child.material.userData.uDeformEnabled) {
              const ud = child.material.userData;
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
          }
        });
      }
    } else {
      if (needsResetRef.current && heart.scene) {
        heart.scene.traverse((child) => {
          if (child.isMesh && child.material && child.material.userData && child.material.userData.uDeformEnabled) {
            child.material.userData.uDeformEnabled.value = 0.0;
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
          const cacheKey = `heart_${child.uuid}`;
          if (!originalMaterialsRef.current.has(cacheKey)) {
            const originalMat = child.material;
            const clonedMat = originalMat.clone();
            clonedMat.side = THREE.FrontSide;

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

            clonedMat.userData.uHeartCenter = { value: new THREE.Vector3().copy(heartCenterRef.current) };
            clonedMat.userData.uYMin = { value: heartYMinRef.current };
            clonedMat.userData.uYMax = { value: heartYMaxRef.current };
            clonedMat.userData.uVentricleScale = { value: 1.0 };
            clonedMat.userData.uAtriaScale = { value: 1.0 };
            clonedMat.userData.uJiggle = { value: 0.0 };
            clonedMat.userData.uLocalToHeartMatrix = { value: new THREE.Matrix4().copy(localToHeart) };
            clonedMat.userData.uHeartToLocalMatrix = { value: new THREE.Matrix4().copy(heartToLocal) };
            clonedMat.userData.uDeformEnabled = { value: 0.0 };

            clonedMat.customProgramCacheKey = () => `deform_${child.uuid}`;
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

            const depthMat = new THREE.MeshDepthMaterial({
              depthPacking: THREE.RGBADepthPacking
            });
            depthMat.userData.uHeartCenter = clonedMat.userData.uHeartCenter;
            depthMat.userData.uYMin = depthMat.userData.uYMin;
            depthMat.userData.uYMax = depthMat.userData.uYMax;
            depthMat.userData.uVentricleScale = depthMat.userData.uVentricleScale;
            depthMat.userData.uAtriaScale = depthMat.userData.uAtriaScale;
            depthMat.userData.uJiggle = depthMat.userData.uJiggle;
            depthMat.userData.uLocalToHeartMatrix = depthMat.userData.uLocalToHeartMatrix;
            depthMat.userData.uHeartToLocalMatrix = depthMat.userData.uHeartToLocalMatrix;
            depthMat.userData.uDeformEnabled = depthMat.userData.uDeformEnabled;

            depthMat.customProgramCacheKey = () => `deform_depth_${child.uuid}`;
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
            child.customDepthMaterial = depthMat;

            originalMaterialsRef.current.set(cacheKey, {
              color: clonedMat.color.clone(),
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
              transparent: originalMat.transparent ?? false
            });
            child.material = clonedMat;
          }
        }
      });
    }
  }, [heart]);

  useEffect(() => {
    if (heart && heart.scene) {
      heart.scene.traverse((child) => {
        if (child.isMesh) {
          const anatomicalName = getAnatomicalName(child);
          const cleanChild = normalizeMeshName(anatomicalName);
          const isSelected = cleanChild === normalizeMeshName(activeOrgan) || highlightedOrgans.some(org => normalizeMeshName(org) === cleanChild) || shareParentRegion(anatomicalName, activeOrgan);
          const isHovered = cleanChild === normalizeMeshName(hoveredOrgan) || cleanChild === normalizeMeshName(hoveredMeshName) || shareParentRegion(anatomicalName, hoveredOrgan) || shareParentRegion(anatomicalName, hoveredMeshName);
          const orig = originalMaterialsRef.current.get(`heart_${child.uuid}`);

          if (isSelected) {
            child.material.color.set('#3b82f6');
            child.material.map = null;
            child.material.normalMap = null;
            child.material.bumpMap = null;
            child.material.roughnessMap = null;
            child.material.metalnessMap = null;
            child.material.opacity = 1.0;
            child.material.transparent = false;
            if ('roughness' in child.material) child.material.roughness = 0.4;
            if ('metalness' in child.material) child.material.metalness = 0.2;
            child.material.needsUpdate = true;
          } else if (isHovered) {
            child.material.color.set('#cbd5e1');
            child.material.map = null;
            child.material.normalMap = null;
            child.material.bumpMap = null;
            child.material.roughnessMap = null;
            child.material.metalnessMap = null;
            child.material.opacity = 0.95;
            child.material.transparent = true;
            if ('roughness' in child.material) child.material.roughness = 0.6;
            if ('metalness' in child.material) child.material.metalness = 0.1;
            child.material.needsUpdate = true;
          } else {
            if (orig) {
              child.material.color.copy(orig.color);
              child.material.map = orig.map;
              child.material.normalMap = orig.normalMap;
              child.material.bumpMap = orig.bumpMap;
              child.material.roughnessMap = orig.roughnessMap;
              child.material.metalnessMap = orig.metalnessMap;
              child.material.opacity = orig.opacity;
              child.material.transparent = orig.transparent;
              if ('roughness' in child.material) child.material.roughness = orig.roughness;
              if ('metalness' in child.material) child.material.metalness = orig.metalness;
              child.material.needsUpdate = true;
            }
          }
        }
      });
    }
  }, [heart, activeOrgan, hoveredOrgan, hoveredMeshName, highlightedOrgans]);

  return (
    <group>
      <primitive
        object={heart.scene}
        onPointerMove={(e) => handlePointerMove(e, setHoveredMeshName, onHoverOrgan)}
        onPointerOut={(e) => handlePointerOut(e, setHoveredMeshName, onHoverOrgan)}
        onClick={(e) => handlePointerClick(e, onSelectOrgan)}
      />
      {showCardio && (
        <HeartColorMatcher heartScene={heart.scene} originalMaterialsRef={originalMaterialsRef} />
      )}
    </group>
  );
}

function HeartModel({ showHeart, ...props }) {
  if (!showHeart) return null;
  return <HeartPrimitive {...props} />;
}

// 7. Main Model Renderer (Manages shared rotation, scales, position, and renders sub-models on-demand)
export function Model({ activeOrgan, hoveredOrgan, onSelectOrgan, onHoverOrgan, highlightedOrgans = [], showBody = true, showSkeleton = false, showCardio = false, showHeart = false, showNervous = false, showVisceral = false, heartbeatActive = false, heartbeatBpm = 72, isExploded = false, isMobile = false, activeExplodedLayerIndex = 0, isAppLoaded = false, enableFlowlines = false }) {
  const [hoveredMeshName, setHoveredMeshName] = useState(null);
  const modelRef = useRef();
  const bodyGroupRef = useRef();
  const skeletonGroupRef = useRef();
  const cardioGroupRef = useRef();
  const heartGroupRef = useRef();
  const nervousGroupRef = useRef();
  const visceralGroupRef = useRef();

  const getIsLayerActive = (layerId) => {
    if (!isMobile || !isExploded) return true;
    
    let currentLevel = 0;
    let myLevel = -1;
    
    if (showBody) {
      if (layerId === 'body') myLevel = currentLevel;
      currentLevel++;
    }
    if (showSkeleton) {
      if (layerId === 'skeleton') myLevel = currentLevel;
      currentLevel++;
    }
    let hasCardioOrHeart = false;
    if (showCardio) {
      if (layerId === 'cardio') myLevel = currentLevel;
      hasCardioOrHeart = true;
    }
    if (showHeart) {
      if (layerId === 'heart') myLevel = currentLevel;
      hasCardioOrHeart = true;
    }
    if (hasCardioOrHeart) {
      currentLevel++;
    }
    if (showNervous) {
      if (layerId === 'nervous') myLevel = currentLevel;
      currentLevel++;
    }
    if (showVisceral) {
      if (layerId === 'visceral') myLevel = currentLevel;
      currentLevel++;
    }
    
    return myLevel === activeExplodedLayerIndex;
  };

  // Background preloading of heavy 3D assets to make toggling them lag-free
  useEffect(() => {
    const timer = setTimeout(() => {
      console.log("SOMA: Background preloading heavy 3D assets...");
      useGLTF.preload(getGlbUrl('./Cardiovascular_system.glb'));
      useGLTF.preload(getGlbUrl('./Heart.glb'));
      useGLTF.preload(getGlbUrl('./Nervous_system.glb?v=3'));
      useGLTF.preload(getGlbUrl('./Visceral_systems.glb?v=6'));
      useGLTF.preload(getGlbUrl('./human_model.glb'));
    }, 2000);
    return () => clearTimeout(timer);
  }, []);

  useFrame((state, delta) => {
    // 1. Global rotation if NOT exploded and no active selected organ
    if (modelRef.current && !activeOrgan && !isExploded) {
      modelRef.current.rotation.x = 0;
      modelRef.current.rotation.z = 0;
      modelRef.current.rotation.y += delta * 0.15;
    } else if (isExploded && modelRef.current) {
      // Reset global rotation to face forward in exploded view
      modelRef.current.rotation.set(0, 0, 0);
    }

    // 2. Individual layer offsets and local rotations
    let currentLevel = 0;
    const activeLayers = [];
    if (showBody) {
      activeLayers.push({ id: 'body', ref: bodyGroupRef, level: currentLevel });
      currentLevel++;
    }
    if (showSkeleton) {
      activeLayers.push({ id: 'skeleton', ref: skeletonGroupRef, level: currentLevel });
      currentLevel++;
    }
    let hasCardioOrHeart = false;
    if (showCardio) {
      activeLayers.push({ id: 'cardio', ref: cardioGroupRef, level: currentLevel });
      hasCardioOrHeart = true;
    }
    if (showHeart) {
      activeLayers.push({ id: 'heart', ref: heartGroupRef, level: currentLevel });
      hasCardioOrHeart = true;
    }
    if (hasCardioOrHeart) {
      currentLevel++;
    }
    if (showNervous) {
      activeLayers.push({ id: 'nervous', ref: nervousGroupRef, level: currentLevel });
      currentLevel++;
    }
    if (showVisceral) {
      activeLayers.push({ id: 'visceral', ref: visceralGroupRef, level: currentLevel });
      currentLevel++;
    }

    const N = currentLevel;
    // Calculate spacing dynamically based on viewport width to never exceed screen bounds
    const targetWidth = state.viewport.width * 0.8;
    const calculatedSpacing = N > 1 ? (targetWidth - 1.0) / (N - 1) : 1.6;
    const spacing = Math.max(1.1, Math.min(2.0, calculatedSpacing));

    // Use a single synchronized clock time for unison rotation
    const rotationY = state.clock.getElapsedTime() * 0.3;

    activeLayers.forEach((layer) => {
      if (layer.ref.current) {
        if (isExploded) {
          // Separate them in order along X-axis using their level
          const targetX = isMobile ? (layer.level - activeExplodedLayerIndex) * 4.0 : (layer.level - (N - 1) / 2) * spacing;
          layer.ref.current.position.x += (targetX - layer.ref.current.position.x) * 0.1;
          layer.ref.current.position.y = 0;
          layer.ref.current.position.z = 0;

          // Rotate in unison (all models have the exact same rotation angle!)
          layer.ref.current.rotation.y = rotationY;
        } else {
          // Lerp position back to center
          layer.ref.current.position.x += (0 - layer.ref.current.position.x) * 0.1;
          layer.ref.current.position.y = 0;
          layer.ref.current.position.z = 0;
          
          // Smoothly lerp rotation back to 0 (wrapped to 2*PI to avoid fast spinning)
          let currentRot = layer.ref.current.rotation.y % (Math.PI * 2);
          if (currentRot < 0) currentRot += Math.PI * 2;
          
          let targetRot = 0;
          if (currentRot > Math.PI) {
            targetRot = Math.PI * 2;
          }
          
          const nextRot = currentRot + (targetRot - currentRot) * 0.1;
          layer.ref.current.rotation.y = nextRot % (Math.PI * 2);
        }
      }
    });
  });

  return (
    <group ref={modelRef} scale={1.4} position={[0, -1.2, 0]}>
      <group ref={bodyGroupRef} visible={getIsLayerActive('body')}>
        <Suspense fallback={<ModelSpinner isAppLoaded={isAppLoaded} />}>
          <BodyModel
            showBody={showBody}
            activeOrgan={activeOrgan}
            hoveredOrgan={hoveredOrgan}
            hoveredMeshName={hoveredMeshName}
            setHoveredMeshName={setHoveredMeshName}
            onSelectOrgan={onSelectOrgan}
            onHoverOrgan={onHoverOrgan}
            highlightedOrgans={highlightedOrgans}
          />
        </Suspense>
      </group>
      <group ref={skeletonGroupRef} visible={getIsLayerActive('skeleton')}>
        <Suspense fallback={<ModelSpinner isAppLoaded={isAppLoaded} />}>
          <SkeletonModel
            showSkeleton={showSkeleton}
            activeOrgan={activeOrgan}
            hoveredOrgan={hoveredOrgan}
            hoveredMeshName={hoveredMeshName}
            setHoveredMeshName={setHoveredMeshName}
            onSelectOrgan={onSelectOrgan}
            onHoverOrgan={onHoverOrgan}
            highlightedOrgans={highlightedOrgans}
          />
        </Suspense>
      </group>
      <group ref={cardioGroupRef} visible={getIsLayerActive('cardio')}>
        <Suspense fallback={<ModelSpinner isAppLoaded={isAppLoaded} />}>
          <CardioModel
            showCardio={showCardio}
            activeOrgan={activeOrgan}
            hoveredOrgan={hoveredOrgan}
            hoveredMeshName={hoveredMeshName}
            setHoveredMeshName={setHoveredMeshName}
            onSelectOrgan={onSelectOrgan}
            onHoverOrgan={onHoverOrgan}
            highlightedOrgans={highlightedOrgans}
            enableFlowlines={enableFlowlines}
          />
        </Suspense>
      </group>
      <group ref={heartGroupRef} visible={getIsLayerActive('heart')}>
        <Suspense fallback={<ModelSpinner isAppLoaded={isAppLoaded} />}>
          <HeartModel
            showHeart={showHeart}
            showCardio={showCardio}
            activeOrgan={activeOrgan}
            hoveredOrgan={hoveredOrgan}
            hoveredMeshName={hoveredMeshName}
            setHoveredMeshName={setHoveredMeshName}
            onSelectOrgan={onSelectOrgan}
            onHoverOrgan={onHoverOrgan}
            highlightedOrgans={highlightedOrgans}
            heartbeatActive={heartbeatActive}
            heartbeatBpm={heartbeatBpm}
          />
        </Suspense>
      </group>
      <group ref={nervousGroupRef} visible={getIsLayerActive('nervous')}>
        <Suspense fallback={<ModelSpinner isAppLoaded={isAppLoaded} />}>
          <NervousModel
            showNervous={showNervous}
            activeOrgan={activeOrgan}
            hoveredOrgan={hoveredOrgan}
            hoveredMeshName={hoveredMeshName}
            setHoveredMeshName={setHoveredMeshName}
            onSelectOrgan={onSelectOrgan}
            onHoverOrgan={onHoverOrgan}
            highlightedOrgans={highlightedOrgans}
            enableFlowlines={enableFlowlines}
          />
        </Suspense>
      </group>
      <group ref={visceralGroupRef} visible={getIsLayerActive('visceral')}>
        <Suspense fallback={<ModelSpinner isAppLoaded={isAppLoaded} />}>
          <VisceralModel
            showVisceral={showVisceral}
            activeOrgan={activeOrgan}
            hoveredOrgan={hoveredOrgan}
            hoveredMeshName={hoveredMeshName}
            setHoveredMeshName={setHoveredMeshName}
            onSelectOrgan={onSelectOrgan}
            onHoverOrgan={onHoverOrgan}
            highlightedOrgans={highlightedOrgans}
          />
        </Suspense>
      </group>
    </group>
  );
}

// Pre-load only the default Skeleton model to optimize initial paint
useGLTF.preload(getGlbUrl('./SkeletonJoints.glb'));
