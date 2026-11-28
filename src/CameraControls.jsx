import { useEffect, useRef, useCallback } from 'react';
import { useThree, useFrame } from '@react-three/fiber';
import { useProgress } from '@react-three/drei';
import * as THREE from 'three';
import { getNervousMeshSubsystem, getVisceralMeshSubsystem, getLayerExplosionOffset, canonicalMeshKey } from './Model';

const getAnatomicalName = (object) => {
  if (!object) return '';
  const systems = ['skeleton', 'cardio', 'nervous', 'visceral', 'heart', 'body', 'head', 'arm', 'leg', 'neck', 'back', 'chest', 'abdomen', 'pelvis'];
  const hasSystemPrefix = (name) => {
    if (!name) return false;
    const lower = name.toLowerCase();
    const matchedSys = systems.find(sys => lower.startsWith(sys + '.'));
    if (!matchedSys) return false;
    const rest = lower.substring(matchedSys.length + 1);
    const cleanRest = rest.replace(/[._\d]/g, '').replace(/\b[lr]\b/g, '').trim();
    return cleanRest.length > 0;
  };

  // 1. If the object itself has a system prefix, use it
  if (object.name && hasSystemPrefix(object.name)) {
    return object.name;
  }

  // 2. Otherwise traverse up to find a parent that has a system prefix
  let temp = object.parent;
  while (temp && temp.name && temp.name !== 'Scene') {
    if (hasSystemPrefix(temp.name)) {
      return temp.name;
    }
    temp = temp.parent;
  }

  // 3. Fallback: check if the object name has a dot-split
  if (object.name && object.name.includes('.') && object.name.split('.').length > 1) {
    return object.name;
  }

  // 4. Fallback: check parents for a dot-split name
  temp = object.parent;
  while (temp && temp.name && temp.name !== 'Scene') {
    const parentName = temp.name;
    if (parentName.includes('.') && parentName.split('.').length > 1) {
      return parentName;
    }
    temp = temp.parent;
  }
  return object.name || '';
};

const normalizeMeshName = (name) => {
  if (!name) return '';
  let raw = name.toLowerCase().trim();
  let clean = raw;
  
  // Strip trailing .g, .j, .t helper suffixes
  clean = clean.replace(/[._][gjt](?=\b|[._]|$)/i, '');
  
  // 1. Strip system prefix at the start IF it has more words after it
  clean = clean.replace(/^(head|arm|leg|neck|back|chest|abdomen|pelvis|cardio|nervous|visceral|skeleton|heart)[._\s]+(.+)$/i, '$2');
  
  // 2. Strip side suffixes like l/r separated by dot, space, underscore, or attached directly
  clean = clean.replace(/[._\s][lr](?=\b|[._\s]|$)/i, '');
  clean = clean.replace(/\b(bone|region|muscle|joint|ligament|vessel|artery|vein|nerve|cartilage|disc|atrium|ventricle|arch|sinus|tract|lobe|organ|tissue|tendon|canine|incisor|molar|premolar|tooth|teeth|concha|process)[lr]\b/i, '$1');
  
  // Strip left/right whole words
  clean = clean.replace(/\b(left|right|l|r)\b/gi, '');
  
  // 3. Strip trailing numerical suffixes like .001, _2
  clean = clean.replace(/[._\s]?\d+[._\s\d]*$/, '');
  clean = clean.replace(/(\D)\d+$/, '$1');
  
  // Replace underscores and dots with spaces, replace multiple spaces, and trim
  clean = clean.replace(/[._]/g, ' ').replace(/\s+/g, ' ').trim();
  return clean || raw.replace(/[._]/g, ' ').trim();
};

const shareParent = (name1, name2) => {
  if (!name1 || !name2) return false;
  const n1 = normalizeMeshName(name1);
  const n2 = normalizeMeshName(name2);
  if (!n1 || !n2) return false;
  return n1 === n2;
};

export function cubicEaseInOut(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export function calculateAutoFitDistance(maxDim, fovDegrees = 45, padding = 1.25) {
  const fovRad = fovDegrees * (Math.PI / 180);
  const dist = Math.abs(maxDim / Math.sin(fovRad / 2));
  return Math.max(dist * padding, 0.35);
}

export function CameraControls({ 
  activeOrgan, 
  highlightedOrgans = [], 
  zoomToWholeTour = false, 
  tourRegions = [], 
  showHeart = false, 
  showCardio = false, 
  showNervous = false,
  nervousSubsystems = null,
  showSkeleton = false,
  showVisceral = false,
  visceralSubsystems = null,
  showMuscular = false,
  showMuscularInsertions = false,
  showBody = true,
  showLayerExplosion = false,
  isExploded = false,
  hasLockedCamera = false,
  onCameraError,
  onCameraSuccess
}) {
  const { camera, scene, controls } = useThree();
  const { active: loading } = useProgress();
  const isInitialMount = useRef(true);
  
  // Track target positions for interpolation
  const targetPos = useRef(new THREE.Vector3(0, 0, 5));
  const targetLookAt = useRef(new THREE.Vector3(0, 0, 0));

  // Spherical SLERP Camera Animation State
  const isSlerpActive = useRef(false);
  const slerpProgress = useRef(0);
  const slerpDuration = useRef(1.0); // 1.0s (1000ms duration)
  const startCamPos = useRef(new THREE.Vector3());
  const startLookAt = useRef(new THREE.Vector3());

  // Interrupt handler: user touch/drag gesture gracefully cancels automated transition without snapping
  useEffect(() => {
    if (!controls) return;
    const handleGestureInterrupt = () => {
      if (isSlerpActive.current) {
        console.log("[CameraControls] User gesture interrupt detected. Gracefully yielding camera control.");
        isSlerpActive.current = false;
      }
    };

    controls.addEventListener('start', handleGestureInterrupt);
    return () => {
      controls.removeEventListener('start', handleGestureInterrupt);
    };
  }, [controls]);

  // Count remaining transition frames
  const framesRemaining = useRef(0);

  // Flag to schedule checking scene graph for lazy-loaded / mounting meshes
  const needsTargetSearch = useRef(false);

  // Verification tracking refs
  const retryCount = useRef(0);
  const hasLoggedStatus = useRef(false);

  const updateCameraTargets = useCallback(() => {
    console.log("[CameraControls] updateCameraTargets entry. zoomToWholeTour:", zoomToWholeTour, "activeOrgan:", activeOrgan, "highlightedOrgans count:", highlightedOrgans?.length, "showLayerExplosion:", showLayerExplosion);
    
    // Determine the current horizontal angle/direction of the camera
    const currentTarget = controls ? controls.target.clone() : new THREE.Vector3(0, -0.2, 0);
    const currentDir = new THREE.Vector3().subVectors(camera.position, currentTarget);
    const horizontalDir = new THREE.Vector3(currentDir.x, 0, currentDir.z).normalize();
    if (horizontalDir.lengthSq() < 0.0001) {
      horizontalDir.set(0, 0, 1);
    }

    // 1. Layer Explosion Mode: Smoothly auto-focus to Side/Oblique Profile View of stratified layers
    if (showLayerExplosion) {
      const layerMeshes = [];
      scene.traverse((child) => {
        if (child.isMesh && child.visible && getLayerExplosionOffset(child.name, child)) {
          layerMeshes.push(child);
        }
      });

      if (layerMeshes.length > 0) {
        const combinedBox = new THREE.Box3();
        layerMeshes.forEach((mesh, idx) => {
          const box = new THREE.Box3().setFromObject(mesh);
          if (idx === 0) combinedBox.copy(box);
          else combinedBox.union(box);
        });

        const center = new THREE.Vector3();
        combinedBox.getCenter(center);
        const size = new THREE.Vector3();
        combinedBox.getSize(size);
        const maxDim = Math.max(size.x, size.y, size.z);

        const isBrainFocus = !nervousSubsystems || nervousSubsystems.brain !== false;

        if (isBrainFocus) {
          // Dynamic oblique 3/4 framing showing both left/right cerebral expansion & deep core
          targetLookAt.current.set(center.x, center.y, center.z);
          targetPos.current.set(
            center.x + Math.max(maxDim * 1.3, 0.75),
            center.y + 0.20,
            center.z + Math.max(maxDim * 1.3, 0.75)
          );
        } else {
          // Target center of the forward-expanded eye layer column in world coordinates
          const targetLayerCenter = new THREE.Vector3(
            0,
            center.y,
            center.z + (0.18 * 1.4)
          );
          targetLookAt.current.copy(targetLayerCenter);
          targetPos.current.set(
            targetLayerCenter.x + 0.52,
            targetLayerCenter.y + 0.04,
            targetLayerCenter.z + 0.10
          );
        }
        console.log("[CameraControls] Layer explosion auto-focus. isBrainFocus:", isBrainFocus, "targetLookAt:", targetLookAt.current, "targetPos:", targetPos.current);
        return true;
      }
    }

    if (zoomToWholeTour && tourRegions.length > 0) {
      let targetMeshes = [];
      const allKeys = tourRegions.flatMap(r => r.keys);
      scene.traverse((child) => {
        if (child.isMesh && allKeys.includes(child.name)) {
          targetMeshes.push(child);
        }
      });

      console.log("[CameraControls] zoomToWholeTour traversal found meshes:", targetMeshes.length);

      if (targetMeshes.length > 0) {
        const combinedBox = new THREE.Box3();
        targetMeshes.forEach((mesh, index) => {
          const box = new THREE.Box3().setFromObject(mesh);
          if (index === 0) {
            combinedBox.copy(box);
          } else {
            combinedBox.union(box);
          }
        });

        const center = new THREE.Vector3();
        combinedBox.getCenter(center);
        
        const size = new THREE.Vector3();
        combinedBox.getSize(size);
        
        const maxDim = Math.max(size.x, size.y, size.z);
        const fovRad = camera.fov * (Math.PI / 180);
        let distance = Math.abs(maxDim / Math.sin(fovRad / 2));

        targetLookAt.current.set(0, center.y, 0);
        distance = Math.max(distance * 1.2, 1.2);
        targetPos.current.set(0, center.y + 0.1, distance);
        console.log("[CameraControls] zoomToWholeTour success. center:", center, "distance:", distance, "targetPos:", targetPos.current);
        return true;
      }
      return false;
    }

    if (!activeOrgan && (!highlightedOrgans || highlightedOrgans.length === 0)) {
      // Dynamic camera auto-framing when Nervous Sub-systems are actively customized
      if (showNervous && nervousSubsystems) {
        const activeSubKeys = Object.entries(nervousSubsystems).filter(([k, v]) => v).map(([k]) => k);
        const allOn = activeSubKeys.length === 6;
        const isNervousIsolated = !showBody && !showSkeleton && !showCardio && !showVisceral && !showMuscular && !showMuscularInsertions;

        if ((!allOn || isNervousIsolated) && activeSubKeys.length > 0) {
          const visibleMeshes = [];
          scene.traverse((child) => {
            if (child.isMesh && child.visible) {
              const sub = getNervousMeshSubsystem(child.name);
              if (nervousSubsystems[sub]) {
                visibleMeshes.push(child);
              }
            }
          });

          if (visibleMeshes.length > 0) {
            const combinedBox = new THREE.Box3();
            visibleMeshes.forEach((mesh, idx) => {
              const box = new THREE.Box3().setFromObject(mesh);
              if (idx === 0) combinedBox.copy(box);
              else combinedBox.union(box);
            });

            const center = new THREE.Vector3();
            combinedBox.getCenter(center);
            const size = new THREE.Vector3();
            combinedBox.getSize(size);
            const maxDim = Math.max(size.x, size.y, size.z);
            const fovRad = camera.fov * (Math.PI / 180);
            let distance = Math.abs(maxDim / Math.sin(fovRad / 2));

            // Custom framing based on sub-system scope
            if (activeSubKeys.length === 1 && activeSubKeys[0] === 'specialSenses') {
              // Close-up framing on eye / ocular region
              targetLookAt.current.set(center.x, center.y, center.z);
              distance = Math.max(distance * 1.05, 0.65);
            } else if (activeSubKeys.length === 1 && activeSubKeys[0] === 'brain') {
              targetLookAt.current.set(center.x, center.y, center.z);
              distance = Math.max(distance * 1.15, 0.85);
            } else if (activeSubKeys.length === 1 && activeSubKeys[0] === 'cranialNerves') {
              targetLookAt.current.set(center.x, center.y, center.z);
              distance = Math.max(distance * 1.10, 0.75);
            } else if (activeSubKeys.length === 1 && activeSubKeys[0] === 'spinalCord') {
              targetLookAt.current.set(center.x, center.y, center.z);
              distance = Math.max(distance * 1.20, 1.10);
            } else {
              targetLookAt.current.set(center.x, center.y, center.z);
              distance = Math.max(distance * 1.20, 1.0);
            }

            targetPos.current.copy(targetLookAt.current).addScaledVector(horizontalDir, distance);
            targetPos.current.y += maxDim * 0.05;
            console.log("[CameraControls] Nervous subsystem auto-framing. activeSubKeys:", activeSubKeys, "center:", center, "distance:", distance);
            return true;
          }
        }
      }

      // Dynamic camera auto-framing when Visceral Sub-systems are actively customized
      if (showVisceral && visceralSubsystems) {
        const activeVisceralKeys = Object.entries(visceralSubsystems).filter(([k, v]) => v).map(([k]) => k);
        const allOn = activeVisceralKeys.length === 5;
        const isVisceralIsolated = !showBody && !showSkeleton && !showCardio && !showNervous && !showMuscular && !showMuscularInsertions;

        if ((!allOn || isVisceralIsolated) && activeVisceralKeys.length > 0) {
          const visibleMeshes = [];
          scene.traverse((child) => {
            if (child.isMesh && child.visible) {
              const sub = getVisceralMeshSubsystem(child.name, child);
              if (visceralSubsystems[sub]) {
                visibleMeshes.push(child);
              }
            }
          });

          if (visibleMeshes.length > 0) {
            const combinedBox = new THREE.Box3();
            visibleMeshes.forEach((mesh, idx) => {
              const box = new THREE.Box3().setFromObject(mesh);
              if (idx === 0) combinedBox.copy(box);
              else combinedBox.union(box);
            });

            const center = new THREE.Vector3();
            combinedBox.getCenter(center);
            const size = new THREE.Vector3();
            combinedBox.getSize(size);
            const maxDim = Math.max(size.x, size.y, size.z);
            const fovRad = camera.fov * (Math.PI / 180);
            let distance = Math.abs(maxDim / Math.sin(fovRad / 2));

            // Tailored framing per active visceral subsystem
            if (activeVisceralKeys.length === 1) {
              const singleKey = activeVisceralKeys[0];
              targetLookAt.current.set(center.x, center.y, center.z);
              if (singleKey === 'digestive') {
                distance = Math.max(distance * 1.20, 1.05);
              } else if (singleKey === 'respiratory') {
                distance = Math.max(distance * 1.20, 0.95);
              } else if (singleKey === 'urinary') {
                distance = Math.max(distance * 1.25, 0.85);
              } else if (singleKey === 'endocrine') {
                distance = Math.max(distance * 1.20, 0.80);
              } else if (singleKey === 'reproductive') {
                distance = Math.max(distance * 1.25, 0.75);
              }
            } else {
              targetLookAt.current.set(center.x, center.y, center.z);
              distance = Math.max(distance * 1.25, 1.10);
            }

            targetPos.current.copy(targetLookAt.current).addScaledVector(horizontalDir, distance);
            targetPos.current.y += maxDim * 0.05;
            console.log("[CameraControls] Visceral subsystem auto-framing. activeVisceralKeys:", activeVisceralKeys, "center:", center, "distance:", distance);
            return true;
          }
        }
      }

      // Default camera state: Reset back to viewing the entire body preserving current viewing angle
      const defaultZ = (typeof window !== 'undefined' && window.innerWidth < 768) ? 5.5 : 4.5;
      targetLookAt.current.set(0, -0.2, 0);
      targetPos.current.copy(targetLookAt.current).addScaledVector(horizontalDir, defaultZ);
      console.log("[CameraControls] Default camera reset. targetPos:", targetPos.current, "targetLookAt:", targetLookAt.current);
      return true;
    }

    const isHeartMesh = (name) => {
      if (!name) return false;
      const lower = name.toLowerCase();
      return (
        lower.includes('heart') ||
        lower.includes('atrium') ||
        lower.includes('ventricle') ||
        lower.includes('coronary') ||
        lower.includes('valve') ||
        lower.includes('leaflet') ||
        lower.includes('cusp') ||
        lower.includes('papillary') ||
        lower.includes('septum') ||
        lower.includes('circumflex') ||
        lower.includes('interventricular') ||
        lower.includes('myocardium') ||
        lower.includes('cardiac') ||
        lower.includes('auricle') ||
        lower.includes('mitral') ||
        lower.includes('tricuspid') ||
        lower.includes('chordae') ||
        lower.includes('atrioventricular') ||
        lower.includes('trabeculae') ||
        lower.includes('marginal')
      );
    };

    // Traverse the scene to locate the target meshes
    let targetMeshes = [];
    const activeLower = (activeOrgan || '').toLowerCase().trim();
    const isWholeHeartSelected = activeLower === 'heart' || activeLower === 'heart.heart';

    scene.traverse((child) => {
      if (child.isMesh) { // Search meshes even if not currently visible to handle pending mounts
        const anatomicalName = getAnatomicalName(child);
        const childName = child.name || '';
        const cleanChild = normalizeMeshName(anatomicalName || childName);
        const cleanActive = normalizeMeshName(activeOrgan);
        const canonChild = canonicalMeshKey(childName);
        const canonAnat = canonicalMeshKey(anatomicalName);
        const canonActive = canonicalMeshKey(activeOrgan);

        let isMatch = false;
        if (activeOrgan) {
          if (isWholeHeartSelected) {
            isMatch = isHeartMesh(childName) || isHeartMesh(anatomicalName);
          } else {
            isMatch = (cleanChild && cleanActive && cleanChild === cleanActive) || 
                      shareParent(anatomicalName, activeOrgan) ||
                      (canonActive && (canonChild === canonActive || canonAnat === canonActive)) ||
                      (childName && childName === activeOrgan) ||
                      (anatomicalName && anatomicalName === activeOrgan);
          }
        } else if (highlightedOrgans && highlightedOrgans.length > 0) {
          isMatch = highlightedOrgans.some(org => {
            const cleanOrg = normalizeMeshName(org);
            const canonOrg = canonicalMeshKey(org);
            return (cleanOrg && cleanChild && cleanOrg === cleanChild) ||
                   shareParent(anatomicalName, org) ||
                   (canonOrg && (canonChild === canonOrg || canonAnat === canonOrg)) ||
                   (childName && childName === org);
          });
        }

        if (isMatch) {
          targetMeshes.push(child);
        }
      }
    });

    console.log("[CameraControls] Scene traversal found matching targetMeshes:", targetMeshes.length);

    if (targetMeshes.length > 0) {
      // Calculate combined bounding box of all target meshes
      const combinedBox = new THREE.Box3();
      targetMeshes.forEach((mesh, index) => {
        const box = new THREE.Box3().setFromObject(mesh);
        if (index === 0) {
          combinedBox.copy(box);
        } else {
          combinedBox.union(box);
        }
      });

      const center = new THREE.Vector3();
      combinedBox.getCenter(center);
      
      const size = new THREE.Vector3();
      combinedBox.getSize(size);
      
      // Determine camera distance based on box size
      const maxDim = Math.max(size.x, size.y, size.z);
      const fovRad = camera.fov * (Math.PI / 180);
      let distance = Math.abs(maxDim / Math.sin(fovRad / 2));

      if (activeOrgan) {
        // Single organ zoom
        if (isExploded) {
          // In exploded view, keep camera centered horizontally to avoid shifting models on X-axis
          targetLookAt.current.set(0, center.y, 0);
          const isHeart = isHeartMesh(activeOrgan);
          const multiplier = isHeart ? 0.70 : 1.4;
          distance = Math.max(distance * multiplier, isHeart ? 0.30 : 0.6);
          targetPos.current.copy(targetLookAt.current).addScaledVector(horizontalDir, distance * 1.1);
        } else {
          const isHeart = isHeartMesh(activeOrgan);

          if (isHeart) {
            if (showHeart && !showCardio && !showNervous) {
              // Isolated heart-only mode: use heart center as the orbital midpoint
              targetLookAt.current.copy(center);
              distance = Math.max(distance * 0.65, 0.28);
              targetPos.current.copy(targetLookAt.current).addScaledVector(horizontalDir, distance);
            } else {
              // Heart selected within the whole model: keep camera target centered horizontally to prevent shifting
              targetLookAt.current.set(0, center.y, 0);
              distance = Math.max(distance * 0.75, 0.35);
              targetPos.current.copy(targetLookAt.current).addScaledVector(horizontalDir, distance);
            }
          } else {
            // Other organs
            targetLookAt.current.copy(center);
            const multiplier = 1.5;
            distance = Math.max(distance * multiplier, 0.6);

            // Determine the direction vector from the body center axis to the mesh center in the horizontal X-Z plane
            const dir = new THREE.Vector3(0, 0, 1);
            const horizontalDist = Math.sqrt(center.x * center.x + center.z * center.z);
            if (horizontalDist > 0.05) {
              dir.set(center.x, 0, center.z).normalize();
            }

            // Position the camera along the direction vector from the mesh center
            targetPos.current.copy(center).addScaledVector(dir, distance);
            targetPos.current.y += maxDim * 0.2;
          }
        }
      } else {
        // Multiple organs (system) zoom
        const isHeartSystem = highlightedOrgans.length > 0 && highlightedOrgans.every(name => isHeartMesh(name));
        
        if (isHeartSystem) {
          // Center controls directly on the heart for nice close-up orbital viewing
          targetLookAt.current.copy(center);
          distance = Math.max(distance * 0.7, 0.7);
          targetPos.current.copy(targetLookAt.current).addScaledVector(horizontalDir, distance);
          targetPos.current.y += 0.05;
        } else {
          // Center the camera targets on the vertical axis (x=0, z=0) to ensure turntable rotation remains smooth and centered!
          targetLookAt.current.set(0, center.y, 0);
          distance = Math.max(distance * 1.2, 1.2);
          targetPos.current.copy(targetLookAt.current).addScaledVector(horizontalDir, distance);
          targetPos.current.y += 0.1;
        }
      }

      console.log("[CameraControls] Target calculations done. center:", center, "size:", size, "distance:", distance, "targetPos:", targetPos.current, "targetLookAt:", targetLookAt.current);
      return true;
    }
    return false;
  }, [activeOrgan, highlightedOrgans, zoomToWholeTour, tourRegions, scene, camera, controls, isExploded, showHeart, showCardio, showNervous, nervousSubsystems, showSkeleton, showVisceral, visceralSubsystems, showMuscular, showMuscularInsertions, showBody, showLayerExplosion]);

  useEffect(() => {
    // If a locked camera was restored on initial page load, preserve its exact view
    if (isInitialMount.current) {
      isInitialMount.current = false;
      if (hasLockedCamera) {
        console.log("[CameraControls] Preserving restored locked camera state on mount.");
        return;
      }
    }

    // Reset status flags when selection targets change
    console.log("[CameraControls] Selection target changed. Resetting search state. activeOrgan:", activeOrgan, "highlightedOrgans:", highlightedOrgans, "zoomToWholeTour:", zoomToWholeTour, "showLayerExplosion:", showLayerExplosion);
    retryCount.current = 0;
    hasLoggedStatus.current = false;

    // Attempt camera focus calculation immediately
    const found = updateCameraTargets();
    if (found) {
      startCamPos.current.copy(camera.position);
      if (controls) startLookAt.current.copy(controls.target);
      slerpProgress.current = 0;
      isSlerpActive.current = true;
      framesRemaining.current = 60;
      needsTargetSearch.current = false;

      // Log success immediately if found
      if (!hasLoggedStatus.current && (activeOrgan || (highlightedOrgans && highlightedOrgans.length > 0))) {
        const name = activeOrgan || (highlightedOrgans.length === 1 ? highlightedOrgans[0] : `${highlightedOrgans.length} regions`);
        const statusText = `Camera action ok: Focus activated on ${name}`;
        console.log(statusText);
        if (onCameraSuccess) onCameraSuccess(statusText);
        hasLoggedStatus.current = true;
      }
    } else {
      // Mesh might not be mounted in the scene graph yet due to system layer toggling
      console.log("[CameraControls] Initial target search failed. Scheduling background retry...");
      needsTargetSearch.current = true;
    }
  }, [
    activeOrgan, 
    highlightedOrgans, 
    zoomToWholeTour, 
    tourRegions, 
    scene, 
    camera, 
    showHeart, 
    showCardio, 
    showNervous,
    nervousSubsystems,
    showSkeleton,
    showVisceral,
    visceralSubsystems,
    showMuscular,
    showMuscularInsertions,
    showBody,
    showLayerExplosion,
    isExploded,
    updateCameraTargets,
    onCameraSuccess
  ]);

  useFrame((state, delta) => {
    // Retrying search dynamically inside the render loop until meshes are loaded & matched
    if (needsTargetSearch.current && (activeOrgan || (highlightedOrgans && highlightedOrgans.length > 0))) {
      const found = updateCameraTargets();
      if (found) {
        console.log("[CameraControls] Mesh successfully matched on retry frame!");
        framesRemaining.current = 60;
        needsTargetSearch.current = false;

        // Log success
        if (!hasLoggedStatus.current) {
          const name = activeOrgan || (highlightedOrgans.length === 1 ? highlightedOrgans[0] : `${highlightedOrgans.length} regions`);
          const statusText = `Camera action ok: Focus activated on ${name}`;
          console.log(statusText);
          if (onCameraSuccess) onCameraSuccess(statusText);
          hasLoggedStatus.current = true;
        }
      } else {
        if (loading) {
          retryCount.current = 0; // Hold search timer while models are loading
          if (Math.random() < 0.01) { // Log occasionally during active load
            console.log("[CameraControls] Waiting for models to finish loading before starting target search countdown...");
          }
        } else {
          retryCount.current += 1;
        }
        if (retryCount.current % 30 === 0 && retryCount.current > 0) {
          console.log(`[CameraControls] useFrame retry count: ${retryCount.current}/300. Still searching for: ${activeOrgan || highlightedOrgans}`);
        }
        if (retryCount.current >= 300) { // Limit retry to ~5 seconds (300 frames) to allow model loading
          needsTargetSearch.current = false;
          console.log("[CameraControls] Search retry limit reached. Giving up.");

          if (!hasLoggedStatus.current) {
            const targetName = activeOrgan || (highlightedOrgans.length === 1 ? highlightedOrgans[0] : `subgroup of ${highlightedOrgans.length} regions`);

            // Verify if the mesh exists anywhere in the loaded GLTF models (scene graph traverse)
            let meshExistsInScene = false;
            const cleanTarget = (activeOrgan || (highlightedOrgans.length > 0 ? highlightedOrgans[0] : '')).toLowerCase().trim()
              .replace(/[._][gjt](\b|[._]|$)/i, '')
              .replace(/^(head|arm|leg|neck|back|chest|abdomen|pelvis|cardio|nervous|visceral|skeleton|heart)[._\s]?/i, '')
              .replace(/[._\s][lr](\b|[._\s]|$)/i, '')
              .trim();

            if (cleanTarget) {
              scene.traverse((child) => {
                if (child.isMesh && child.name) {
                  const cleanChild = normalizeMeshName(child.name);
                  if (cleanChild.includes(cleanTarget)) {
                    meshExistsInScene = true;
                  }
                }
              });
            }

            if (meshExistsInScene) {
              const errMsg = `Camera not activated on ${targetName}`;
              console.error(errMsg);
              if (onCameraError) onCameraError(errMsg);
            } else {
              const errMsg = `${targetName} doesn't have any mesh in the 3D scene!`;
              console.error(errMsg);
              if (onCameraError) onCameraError(errMsg);
            }
            hasLoggedStatus.current = true;
          }
        }
      }
    }

    // Spherical SLERP Camera Transition with cubic easing over 1.0s duration (800ms-1200ms window)
    if (isSlerpActive.current && slerpProgress.current < 1.0) {
      slerpProgress.current += delta / slerpDuration.current;
      const t = Math.min(slerpProgress.current, 1.0);
      const easedT = cubicEaseInOut(t);

      // Interpolate lookAt target center
      const currentLookAt = new THREE.Vector3().copy(startLookAt.current).lerp(targetLookAt.current, easedT);

      // Direction vectors relative to center targets
      const vStart = new THREE.Vector3().subVectors(startCamPos.current, startLookAt.current);
      const vTarget = new THREE.Vector3().subVectors(targetPos.current, targetLookAt.current);

      const rStart = vStart.length() > 0.0001 ? vStart.length() : 1.0;
      const rTarget = vTarget.length() > 0.0001 ? vTarget.length() : 1.0;

      const dirStart = vStart.clone().normalize();
      const dirTarget = vTarget.clone().normalize();

      const qStart = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dirStart);
      const qTarget = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dirTarget);

      const qCurrent = qStart.clone().slerp(qTarget, easedT);
      const rCurrent = THREE.MathUtils.lerp(rStart, rTarget, easedT);

      const currentOffset = new THREE.Vector3(0, 0, 1).applyQuaternion(qCurrent).multiplyScalar(rCurrent);
      camera.position.copy(currentLookAt).add(currentOffset);

      if (controls) {
        controls.target.copy(currentLookAt);
        controls.update();
      }

      if (t >= 1.0) {
        isSlerpActive.current = false;
      }
    } else if (framesRemaining.current > 0) {
      const lerpFactor = 1.0 - Math.exp(-10.0 * Math.min(delta, 0.1));
      camera.position.lerp(targetPos.current, lerpFactor);
      if (controls) {
        controls.target.lerp(targetLookAt.current, lerpFactor);
        controls.update();
      }
      framesRemaining.current -= 1;
    }
  });

  return null;
}
