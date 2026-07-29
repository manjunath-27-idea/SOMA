import { useEffect, useRef, useCallback } from 'react';
import { useThree, useFrame } from '@react-three/fiber';
import * as THREE from 'three';

export function CameraControls({ 
  activeOrgan, 
  highlightedOrgans = [], 
  zoomToWholeTour = false, 
  tourRegions = [], 
  showHeart = false, 
  showCardio = false, 
  showNervous = false,
  showSkeleton = false,
  showVisceral = false,
  showBody = true,
  isExploded = false 
}) {
  const { camera, scene, controls } = useThree();
  
  // Track target positions for interpolation
  const targetPos = useRef(new THREE.Vector3(0, 0, 5));
  const targetLookAt = useRef(new THREE.Vector3(0, 0, 0));

  // Count remaining transition frames
  const framesRemaining = useRef(0);

  // Flag to schedule checking scene graph for lazy-loaded / mounting meshes
  const needsTargetSearch = useRef(false);

  const updateCameraTargets = useCallback(() => {
    if (zoomToWholeTour && tourRegions.length > 0) {
      let targetMeshes = [];
      const allKeys = tourRegions.flatMap(r => r.keys);
      scene.traverse((child) => {
        if (child.isMesh && allKeys.includes(child.name)) {
          targetMeshes.push(child);
        }
      });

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
        return true;
      }
      return false;
    }

    if (!activeOrgan && (!highlightedOrgans || highlightedOrgans.length === 0)) {
      // Default camera state: Reset back to viewing the entire body
      const defaultZ = (typeof window !== 'undefined' && window.innerWidth < 768) ? 5.5 : 4.5;
      targetPos.current.set(0, 0, defaultZ);
      targetLookAt.current.set(0, -0.2, 0);
      return true;
    }

    // Traverse the scene to locate the target meshes
    let targetMeshes = [];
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
    const shareParent = (name1, name2) => {
      if (!name1 || !name2) return false;
      return normalizeMeshName(name1) === normalizeMeshName(name2);
    };

    scene.traverse((child) => {
      if (child.isMesh) { // Search meshes even if not currently visible to handle pending mounts
        const anatomicalName = getAnatomicalName(child);
        const cleanChild = normalizeMeshName(anatomicalName);
        const cleanActive = normalizeMeshName(activeOrgan);
        if (activeOrgan && (cleanChild === cleanActive || shareParent(anatomicalName, activeOrgan))) {
          targetMeshes.push(child);
        } else if (!activeOrgan && highlightedOrgans && highlightedOrgans.some(org => normalizeMeshName(org) === cleanChild)) {
          targetMeshes.push(child);
        }
      }
    });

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

      if (activeOrgan) {
        // Single organ zoom
        if (isExploded) {
          // In exploded view, keep camera centered horizontally to avoid shifting models on X-axis
          targetLookAt.current.set(0, center.y, 0);
          const isHeart = isHeartMesh(activeOrgan);
          const multiplier = isHeart ? 0.75 : 1.4;
          distance = Math.max(distance * multiplier, isHeart ? 0.35 : 0.6);
          targetPos.current.set(0, center.y + 0.1, distance * 1.15);
        } else {
          targetLookAt.current.copy(center);
          const isHeart = isHeartMesh(activeOrgan);
          const multiplier = isHeart ? 0.75 : 1.5;
          distance = Math.max(distance * multiplier, isHeart ? 0.35 : 0.6);
          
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
      } else {
        // Multiple organs (system) zoom
        const isHeartSystem = highlightedOrgans.length > 0 && highlightedOrgans.every(name => isHeartMesh(name));
        
        if (isHeartSystem) {
          // Center controls directly on the heart for nice close-up orbital viewing
          targetLookAt.current.copy(center);
          distance = Math.max(distance * 0.7, 0.7);
          targetPos.current.set(0, center.y + 0.05, distance);
        } else {
          // Center the camera targets on the vertical axis (x=0, z=0) to ensure turntable rotation remains smooth and centered!
          targetLookAt.current.set(0, center.y, 0);
          distance = Math.max(distance * 1.2, 1.2);
          targetPos.current.set(0, center.y + 0.1, distance);
        }
      }
      return true;
    }
    return false;
  }, [activeOrgan, highlightedOrgans, zoomToWholeTour, tourRegions, scene, camera, isExploded]);

  useEffect(() => {
    // Attempt camera focus calculation immediately
    const found = updateCameraTargets();
    if (found) {
      framesRemaining.current = 60;
      needsTargetSearch.current = false;
    } else {
      // Mesh might not be mounted in the scene graph yet due to system layer toggling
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
    showSkeleton,
    showVisceral,
    showBody,
    isExploded,
    updateCameraTargets
  ]);

  useFrame(() => {
    // Retrying search dynamically inside the render loop until meshes are loaded & matched
    if (needsTargetSearch.current) {
      const found = updateCameraTargets();
      if (found) {
        framesRemaining.current = 60;
        needsTargetSearch.current = false;
      }
    }

    // Only lerp the camera position and target during the transition window
    if (framesRemaining.current > 0) {
      // Smoothly interpolate the camera position (lerp)
      camera.position.lerp(targetPos.current, 0.08);

      // Smoothly interpolate the orbit controls focus target
      if (controls) {
        controls.target.lerp(targetLookAt.current, 0.08);
        controls.update();
      }
      framesRemaining.current -= 1;
    }
  });

  return null;
}
