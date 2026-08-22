import { useRef, useEffect, useState } from 'react';
import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { STANDARD_HUMAN_HEIGHT, normalizeAnatomicalHierarchy, verifyMeshScaleInvariants } from './AnatomicalStandards';

// Procedural Photorealistic Dual-Zone Iris Texture Generator (Limbal Ring, Ciliary Zone & Amber Collarette)
let cachedIrisTexture = null;
function getIrisTexture() {
  if (cachedIrisTexture) return cachedIrisTexture;

  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  const cx = 512;
  const cy = 512;
  const outerR = 500;

  // 1. Base Radial Gradient (Limbal Border to Deep Blue/Hazel Stroma)
  const grad = ctx.createRadialGradient(cx, cy, outerR * 0.1, cx, cy, outerR);
  grad.addColorStop(0.0, '#000000');
  grad.addColorStop(0.18, '#0f172a');
  grad.addColorStop(0.38, '#1e293b'); // Cool slate-grey pupillary border
  grad.addColorStop(0.58, '#3b82f6'); // Cool ciliary blue stroma
  grad.addColorStop(0.80, '#475569'); // Ash-grey outer fibers
  grad.addColorStop(0.92, '#1a1a1a'); // Soft limbal inner ring
  grad.addColorStop(1.0, '#2d2d2d');  // Limbal border boundary
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 1024);

  // 2. Radial Dual-Tone Stroma Fibers (520 high-density spokes with micro-striations)
  ctx.save();
  ctx.translate(cx, cy);
  const fiberCount = 520;
  for (let i = 0; i < fiberCount; i++) {
    ctx.rotate((1 / fiberCount) * Math.PI * 2);

    const rStart = outerR * (0.22 + Math.random() * 0.04);
    const rEnd = outerR * (0.88 + Math.random() * 0.06);

    ctx.beginPath();
    ctx.moveTo(rStart, 0);

    const midR = (rStart + rEnd) * 0.5;
    const midOffsetY = (Math.random() - 0.5) * 16;

    ctx.quadraticCurveTo(midR, midOffsetY, rEnd, 0);

    const rnd = Math.random();
    if (rnd > 0.80) ctx.strokeStyle = 'rgba(217, 119, 6, 0.55)';       // Amber ochre
    else if (rnd > 0.45) ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)'; // Cool ash-grey
    else ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';                 // White fiber highlight

    ctx.lineWidth = 0.8 + Math.random() * 1.6;
    ctx.stroke();
  }
  ctx.restore();

  // 3. Inner Pupillary Zone (Warm Amber, Honey-Brown & Ochre Collarette)
  const collaretteGrad = ctx.createRadialGradient(cx, cy, outerR * 0.22, cx, cy, outerR * 0.50);
  collaretteGrad.addColorStop(0.0, 'rgba(0, 0, 0, 0.9)');
  collaretteGrad.addColorStop(0.2, 'rgba(120, 53, 15, 0.95)');  // Deep honey-brown (#78350f)
  collaretteGrad.addColorStop(0.55, 'rgba(180, 83, 9, 0.85)');  // Warm ochre (#b45309)
  collaretteGrad.addColorStop(0.80, 'rgba(217, 119, 6, 0.65)'); // Golden amber (#d97706)
  collaretteGrad.addColorStop(1.0, 'rgba(59, 130, 246, 0.0)');  // Smooth fade into ciliary zone
  ctx.fillStyle = collaretteGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, outerR * 0.50, 0, Math.PI * 2);
  ctx.fill();

  // 4. Soft Limbal Ring (2mm Gaussian Diffused Boundary)
  ctx.strokeStyle = 'rgba(26, 26, 26, 0.9)';
  ctx.lineWidth = 38;
  ctx.beginPath();
  ctx.arc(cx, cy, outerR - 19, 0, Math.PI * 2);
  ctx.stroke();

  // 5. Pitch-Black Pupil Center Core
  ctx.fillStyle = '#000000';
  ctx.beginPath();
  ctx.arc(cx, cy, outerR * 0.22, 0, Math.PI * 2);
  ctx.fill();

  cachedIrisTexture = new THREE.CanvasTexture(canvas);
  cachedIrisTexture.needsUpdate = true;
  return cachedIrisTexture;
}

// Procedural 3D Radial Iris Normal Map Generator
let cachedIrisNormalMap = null;
function getIrisNormalMap() {
  if (cachedIrisNormalMap) return cachedIrisNormalMap;

  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  const imgData = ctx.createImageData(1024, 1024);
  const data = imgData.data;

  const cx = 512;
  const cy = 512;
  const outerR = 500;

  for (let y = 0; y < 1024; y++) {
    for (let x = 0; x < 1024; x++) {
      const idx = (y * 1024 + x) * 4;
      const dx = x - cx;
      const dy = y - cy;
      const r = Math.hypot(dx, dy);

      if (r > outerR || r < outerR * 0.22) {
        data[idx] = 128;
        data[idx + 1] = 128;
        data[idx + 2] = 255;
        data[idx + 3] = 255;
      } else {
        const angle = Math.atan2(dy, dx);
        const val = Math.sin(angle * 64) * Math.cos(r * 0.06) * 0.35;
        const nx = Math.cos(angle) * val;
        const ny = Math.sin(angle) * val;
        const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));

        data[idx] = Math.floor((nx * 0.5 + 0.5) * 255);
        data[idx + 1] = Math.floor((ny * 0.5 + 0.5) * 255);
        data[idx + 2] = Math.floor((nz * 0.5 + 0.5) * 255);
        data[idx + 3] = 255;
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
  cachedIrisNormalMap = new THREE.CanvasTexture(canvas);
  cachedIrisNormalMap.needsUpdate = true;
  return cachedIrisNormalMap;
}

// Procedural Sclera Micro-Capillary Vasculature Texture Generator
let cachedScleraTexture = null;
function getScleraTexture() {
  if (cachedScleraTexture) return cachedScleraTexture;

  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  // 1. Off-white base gradient with warm fleshy-pink undertones (#f5ebe6 to #e8c4b8)
  const bgGrad = ctx.createRadialGradient(512, 256, 120, 512, 256, 512);
  bgGrad.addColorStop(0.0, '#f5ebe6');
  bgGrad.addColorStop(0.65, '#f0d3c9');
  bgGrad.addColorStop(1.0, '#e8c4b8'); // Warm fleshy-pink posterior
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, 1024, 512);

  // 2. Radial Dendritic Branching Blood Vessels (#c84343 to #8b1e1e)
  const vesselCount = 55;
  for (let v = 0; v < vesselCount; v++) {
    const startX = Math.random() < 0.5 ? Math.random() * 180 : 844 + Math.random() * 180;
    const startY = Math.random() * 512;

    const targetX = 420 + Math.random() * 184;
    const targetY = 190 + Math.random() * 132;

    ctx.beginPath();
    ctx.moveTo(startX, startY);

    const cp1x = (startX + targetX) * 0.5 + (Math.random() - 0.5) * 90;
    const cp1y = (startY + targetY) * 0.5 + (Math.random() - 0.5) * 90;

    ctx.quadraticCurveTo(cp1x, cp1y, targetX, targetY);

    ctx.strokeStyle = Math.random() > 0.3 ? '#c84343' : '#8b1e1e';
    ctx.lineWidth = 1.2 + Math.random() * 1.6;
    ctx.stroke();

    // Fine capillary sub-branches
    const branchCount = 2 + Math.floor(Math.random() * 3);
    for (let b = 0; b < branchCount; b++) {
      const t = 0.3 + Math.random() * 0.5;
      const bx = (1 - t) * (1 - t) * startX + 2 * (1 - t) * t * cp1x + t * t * targetX;
      const by = (1 - t) * (1 - t) * startY + 2 * (1 - t) * t * cp1y + t * t * targetY;

      ctx.beginPath();
      ctx.moveTo(bx, by);
      const angle = Math.atan2(targetY - startY, targetX - startX) + (Math.random() - 0.5) * 1.3;
      const len = 25 + Math.random() * 45;
      ctx.lineTo(bx + Math.cos(angle) * len, by + Math.sin(angle) * len);

      ctx.strokeStyle = 'rgba(139, 30, 30, 0.65)';
      ctx.lineWidth = 0.7 + Math.random() * 0.6;
      ctx.stroke();
    }
  }

  cachedScleraTexture = new THREE.CanvasTexture(canvas);
  cachedScleraTexture.needsUpdate = true;
  return cachedScleraTexture;
}

// Procedural Sclera Surface Micro-Bump Normal Map Generator
let cachedScleraNormalMap = null;
function getScleraNormalMap() {
  if (cachedScleraNormalMap) return cachedScleraNormalMap;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const imgData = ctx.createImageData(512, 256);
  const data = imgData.data;

  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 512; x++) {
      const idx = (y * 512 + x) * 4;
      const nx = (Math.random() - 0.5) * 0.12;
      const ny = (Math.random() - 0.5) * 0.12;
      const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));

      data[idx] = Math.floor((nx * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.floor((ny * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.floor((nz * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(imgData, 0, 0);
  cachedScleraNormalMap = new THREE.CanvasTexture(canvas);
  cachedScleraNormalMap.needsUpdate = true;
  return cachedScleraNormalMap;
}

export function Model({ activeOrgan, hoveredOrgan, onSelectOrgan, onHoverOrgan, highlightedOrgans = [], showBody = true, showSkeleton = true, showCardio = true, showHeart = true, showNervous = true, showVisceral = true, heartbeatActive = false, heartbeatBpm = 72 }) {
  // Load the glTF models from the public directory
  const { scene } = useGLTF('./human_model.glb');
  const skeleton = useGLTF('./SkeletonJoints.glb');
  const cardio = useGLTF('./Cardiovascular_system.glb');
  const heart = useGLTF('./Heart.glb');
  const nervous = useGLTF('./Nervous_system.glb');
  const visceral = useGLTF('./Visceral_systems.glb');
  const [hoveredMeshName, setHoveredMeshName] = useState(null);
  const modelRef = useRef();
  const heartbeatPhaseRef = useRef(0);
  const heartCenterRef = useRef(new THREE.Vector3());
  const heartYMinRef = useRef(-0.1);
  const heartYMaxRef = useRef(0.1);
  const needsResetRef = useRef(false);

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
    // 1. Model turntable rotation (paused when an organ is actively selected)
    if (modelRef.current && !activeOrgan) {
      modelRef.current.rotation.x = 0;
      modelRef.current.rotation.z = 0;
      modelRef.current.rotation.y += delta * 0.15;
    }

    // 2. Phased elastic heartbeat animation (sequential chamber contraction + recoil jiggle)
    // ONLY applied to Heart.glb, leaving Cardiovascular system completely static
    if (heartbeatActive) {
      const bps = heartbeatBpm / 60; // Beats per second
      heartbeatPhaseRef.current += delta * bps;
      const p = heartbeatPhaseRef.current % 1.0; // Normalized cardiac cycle phase [0.0, 1.0)

      let atriaScale = 1.0;
      let ventricleScale = 1.0;

      // Phase A: Atrial Systole (Phase 0.0 to 0.15) - Atria contract to pump blood into ventricles
      if (p < 0.15) {
        const pAtria = p / 0.15;
        atriaScale = 1.0 - 0.08 * Math.sin(pAtria * Math.PI);
        ventricleScale = 1.0 + 0.02 * Math.sin(pAtria * Math.PI); // Passive ventricular filling expansion
      }
      // Phase B: Ventricular Systole (Phase 0.15 to 0.50) - Ventricles contract strongly to eject blood
      else if (p >= 0.15 && p < 0.50) {
        const pVent = (p - 0.15) / 0.35;
        ventricleScale = 1.0 - 0.14 * Math.sin(pVent * Math.PI);
        atriaScale = 1.0 + 0.03 * Math.sin(pVent * Math.PI); // Atria relax and refill passively
      }

      // Phase C: Decaying Elastic Recoil Jiggle (Physics-based vibrations on valve closure / muscle contraction)
      let jiggle = 0;
      // 1. Ventricular contraction snap (around p = 0.18)
      if (p >= 0.18 && p < 0.33) {
        const d = p - 0.18;
        jiggle += 0.015 * Math.exp(-25 * d) * Math.sin(60 * Math.PI * d);
      }
      // 2. Valves snap-shut at the start of diastole (around p = 0.50)
      if (p >= 0.50 && p < 0.70) {
        const d = p - 0.50;
        jiggle += 0.012 * Math.exp(-20 * d) * Math.sin(50 * Math.PI * d);
      }

      const cx = heartCenterRef.current.x;
      const cy = heartCenterRef.current.y;
      const cz = heartCenterRef.current.z;
      const yMin = heartYMinRef.current;
      const yMax = heartYMaxRef.current;
      const hRange = yMax - yMin;

      needsResetRef.current = true;

      if (showHeart && heart.scene) {
        heart.scene.traverse((child) => {
          if (child.isMesh) {
            const cacheKey = `heart_${child.uuid}`;
            const cached = originalMaterialsRef.current.get(cacheKey);
            if (cached && cached.originalVerticesHeartSpace) {
              const originalVerticesHeartSpace = cached.originalVerticesHeartSpace;
              const posAttr = child.geometry.attributes.position;
              const vertexArray = posAttr.array;
              const count = posAttr.count;
              const e = cached.heartToLocal.elements;

              for (let i = 0; i < count; i++) {
                const idx = i * 3;
                const hx = originalVerticesHeartSpace[idx];
                const hy = originalVerticesHeartSpace[idx + 1];
                const hz = originalVerticesHeartSpace[idx + 2];

                const dx = hx - cx;
                const dy = hy - cy;
                const dz = hz - cz;

                const h = hRange > 0.001 ? (hy - yMin) / hRange : 0.5;
                const clampedH = h < 0 ? 0 : (h > 1 ? 1 : h);

                const baseScaleDev = (ventricleScale + (atriaScale - ventricleScale) * clampedH) - 1.0;

                let envelope = 1.0;
                if (clampedH > 0.4) {
                  const t = (clampedH - 0.4) / 0.6;
                  envelope = 1.0 - t * t * (3.0 - 2.0 * t);
                }

                const factor = 1.0 + (baseScaleDev + jiggle) * envelope;

                // Deformed position in heart space
                const dhx = cx + dx * factor;
                const dhy = cy + dy * factor;
                const dhz = cz + dz * factor;

                // Transform back to local space using inlined matrix multiply:
                // lx = e[0]*x + e[4]*y + e[8]*z + e[12]
                // ly = e[1]*x + e[5]*y + e[9]*z + e[13]
                // lz = e[2]*x + e[6]*y + e[10]*z + e[14]
                const lx = e[0] * dhx + e[4] * dhy + e[8] * dhz + e[12];
                const ly = e[1] * dhx + e[5] * dhy + e[9] * dhz + e[13];
                const lz = e[2] * dhx + e[6] * dhy + e[10] * dhz + e[14];

                vertexArray[idx] = lx;
                vertexArray[idx + 1] = ly;
                vertexArray[idx + 2] = lz;
              }

              posAttr.needsUpdate = true;
              child.geometry.computeVertexNormals();
              child.geometry.computeBoundingBox();
              child.geometry.computeBoundingSphere();
            }
          }
        });
      }
    } else {
      if (needsResetRef.current && showHeart && heart.scene) {
        heart.scene.traverse((child) => {
          if (child.isMesh) {
            const cacheKey = `heart_${child.uuid}`;
            const cached = originalMaterialsRef.current.get(cacheKey);
            if (cached && cached.originalLocalVertices) {
              const posAttr = child.geometry.attributes.position;
              posAttr.array.set(cached.originalLocalVertices);
              posAttr.needsUpdate = true;
              child.geometry.computeVertexNormals();
              child.geometry.computeBoundingBox();
              child.geometry.computeBoundingSphere();
            }
          }
        });
        needsResetRef.current = false;
      }
    }

    // 3. Real-Time 3D Ocular Dynamics, Pupillary Accommodation & Bio-Electric Pulse Sync
    if (showNervous && eyeTrackingRef.current.initialized) {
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
  });

  // Store original materials/colors so we can revert them
  const originalMaterialsRef = useRef(new Map());

  useEffect(() => {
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
            clonedMat.side = THREE.FrontSide;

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
            clonedMat.side = THREE.FrontSide;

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

            const isNervousStructure = meshOrMatName.includes('nerve') || 
                                       meshOrMatName.includes('olfactory') || 
                                       meshOrMatName.includes('bulb') || 
                                       meshOrMatName.includes('tract') || 
                                       meshOrMatName.includes('spinal') || 
                                       meshOrMatName.includes('cranial') || 
                                       meshOrMatName.includes('chiasm') || 
                                       meshOrMatName.includes('plexus') || 
                                       meshOrMatName.includes('ganglion') || 
                                       meshOrMatName.includes('root') || 
                                       meshOrMatName.includes('cord') || 
                                       meshOrMatName.includes('nervous');

            const isBrainStructure = meshOrMatName.includes('brain') || 
                                     meshOrMatName.includes('cerebrum') || 
                                     meshOrMatName.includes('cerebellum') || 
                                     meshOrMatName.includes('stem') || 
                                     meshOrMatName.includes('thalamus') || 
                                     meshOrMatName.includes('lobe');

            const isCornea = meshOrMatName.includes('cornea');
            const isIris = meshOrMatName.includes('iris');
            const isLens = meshOrMatName.includes('lens');
            const isSclera = meshOrMatName.includes('sclera') || meshOrMatName.includes('eyeball') || meshOrMatName.includes('globe');

            if (isCornea) {
              // Real Human Cornea: Crystal-clear wet glass dome with sharp specular catchlights & IOR 1.376
              clonedMat.color.set('#ffffff');
              clonedMat.roughness = 0.01;      // Crystal glass smoothness for wet specular catchlights
              clonedMat.metalness = 0.0;
              clonedMat.ior = 1.376;
              clonedMat.transparent = true;
              clonedMat.opacity = 0.18;        // Transparent glass envelope so iris & pupil are vivid
              clonedMat.depthWrite = false;    // Prevents depth-buffer occlusion of inner iris cavity
              clonedMat.side = THREE.DoubleSide;
            } else if (isIris) {
              // Photorealistic Dual-Tone Iris: Slate-blue ciliary fibers, amber collarette & 3D radial normal relief
              clonedMat.map = getIrisTexture();
              clonedMat.normalMap = getIrisNormalMap();
              clonedMat.normalScale = new THREE.Vector2(0.6, 0.6);
              clonedMat.color.set('#ffffff');
              clonedMat.roughness = 0.22;
              clonedMat.metalness = 0.0;
              clonedMat.transparent = false;
              clonedMat.opacity = 1.0;
            } else if (isLens) {
              clonedMat.color.set('#e0f2fe');
              clonedMat.roughness = 0.05;
              clonedMat.transparent = true;
              clonedMat.opacity = 0.25;
              clonedMat.depthWrite = false;
            } else if (isSclera) {
              // Photorealistic Vascular Sclera: Off-white fleshy-pink with crimson capillaries, micro-peel normal & clearcoat wetness
              clonedMat.map = getScleraTexture();
              clonedMat.normalMap = getScleraNormalMap();
              clonedMat.normalScale = new THREE.Vector2(0.3, 0.3);
              clonedMat.color.set('#ffffff');
              clonedMat.roughness = 0.18;
              clonedMat.clearcoat = 1.0;
              clonedMat.clearcoatRoughness = 0.05;
              clonedMat.metalness = 0.0;
            } else if (isPupil) {
              clonedMat.color.set('#000000'); // Ultra-absorbent absolute black core
              clonedMat.roughness = 1.0;       // Zero specular shine on light trap core
              clonedMat.metalness = 0.0;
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
            clonedMat.side = THREE.FrontSide;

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

    // Configure heart scene shadows and material settings
    if (heart && heart.scene) {
      // Force update all local matrices in the heart scene to ensure accurate calculations
      heart.scene.traverse((c) => {
        c.updateMatrix();
      });

      // Calculate combined bounding box center of the heart in heart.scene space
      const combinedBox = new THREE.Box3();
      heart.scene.traverse((child) => {
        if (child.isMesh) {
          // Compute localToHeart matrix relative to heart.scene hierarchically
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
      console.log("Heart local center calculated relative to heart.scene (CPU):", heartCenterRef.current);

      // Calculate vertical height range of all meshes relative to center in heart.scene space
      heartYMinRef.current = combinedBox.min.y - heartCenterRef.current.y;
      heartYMaxRef.current = combinedBox.max.y - heartCenterRef.current.y;
      console.log(`Heart height range relative to center (CPU): min=${heartYMinRef.current}, max=${heartYMaxRef.current}`);

      heart.scene.traverse((child) => {
        if (child.isMesh) {
          child.castShadow = false;
          child.receiveShadow = false;

          const cacheKey = `heart_${child.uuid}`;
          if (!originalMaterialsRef.current.has(cacheKey)) {
            const originalMat = child.material;
            const clonedMat = originalMat.clone();
            clonedMat.side = THREE.FrontSide;

            // Programmatically apply PBR colors to default white materials
            if (originalMat.name) {
              const matName = originalMat.name.toLowerCase();
              if (matName === 'artery') {
                clonedMat.color.set('#ea580c'); // Vibrant orange
              } else if (matName === 'vein') {
                clonedMat.color.set('#5c241c'); // Deep dark brown-red
              } else if (matName === 'ligament' || matName === 'cartilage') {
                clonedMat.color.set('#eae0d5'); // Warm beige cream
                clonedMat.roughness = 0.5;
              } else if (matName === 'trapezius') {
                clonedMat.color.set('#a63e2d'); // Rich biological reddish-brown (myocardium)
              } else if (matName === 'pulmonary artery') {
                clonedMat.color.set('#b45309'); // Rust orange-brown
              }
            }

            // Compute localToHeart matrix relative to heart.scene hierarchically
            const localToHeart = new THREE.Matrix4();
            let curr = child;
            while (curr && curr !== heart.scene) {
              localToHeart.premultiply(curr.matrix);
              curr = curr.parent;
            }

            const heartToLocal = new THREE.Matrix4().copy(localToHeart).invert();

            // Cache original vertex positions
            const posAttr = child.geometry.attributes.position;
            const count = posAttr.count;

            const originalLocalVertices = new Float32Array(posAttr.array);
            const originalVerticesHeartSpace = new Float32Array(count * 3);

            for (let i = 0; i < count; i++) {
              const x = posAttr.getX(i);
              const y = posAttr.getY(i);
              const z = posAttr.getZ(i);
              // Transform to heart space
              const v = new THREE.Vector3(x, y, z).applyMatrix4(localToHeart);
              originalVerticesHeartSpace[i * 3] = v.x;
              originalVerticesHeartSpace[i * 3 + 1] = v.y;
              originalVerticesHeartSpace[i * 3 + 2] = v.z;
            }

            originalMaterialsRef.current.set(cacheKey, {
              material: originalMat,
              color: clonedMat.color.clone(),
              position: child.position.clone(), // Cache original position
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

    // Execute Biomechanical Standards scale normalization & automated invariant tests
    if (modelRef.current) {
      normalizeAnatomicalHierarchy(modelRef.current, STANDARD_HUMAN_HEIGHT);
      verifyMeshScaleInvariants(modelRef.current, STANDARD_HUMAN_HEIGHT);
    }
  }, [scene, skeleton, cardio, heart, nervous]);

  // Update materials based on hover and selection state
  useEffect(() => {
    const shareParentRegion = (name1, name2) => {
      if (!name1 || !name2) return false;
      const base1 = name1.split('.').slice(0, 2).join('.').toLowerCase();
      const base2 = name2.split('.').slice(0, 2).join('.').toLowerCase();
      return base1 === base2;
    };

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
        const isHovered = child.name === hoveredOrgan || child.name === hoveredMeshName || shareParentRegion(child.name, hoveredOrgan) || shareParentRegion(child.name, hoveredMeshName);
        const orig = originalMaterialsRef.current.get(`body_${child.name}`);

        if (isSelected) {
          // Selected state: Medium-dark corporate blue (solid color)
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
          // Hovered state: Soft light blue (solid color)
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
          // Normal state: Revert to actual body color and restore original GLB textures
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

    // 2. Update Skeleton scene materials
    if (skeleton && skeleton.scene) {
      skeleton.scene.traverse((child) => {
        if (child.isMesh) {
          const isSelected = child.name === activeOrgan || highlightedOrgans.includes(child.name) || shareParentRegion(child.name, activeOrgan);
          const isHovered = child.name === hoveredOrgan || child.name === hoveredMeshName || shareParentRegion(child.name, hoveredOrgan) || shareParentRegion(child.name, hoveredMeshName);

          if (isSelected) {
            // Selected state for bones: Medium-dark corporate blue (solid color)
            child.material.color.set('#3b82f6');
            child.material.opacity = 1.0;
            child.material.transparent = false;
            child.material.roughness = 0.4;
            child.material.metalness = 0.2;
            child.material.needsUpdate = true;
          } else if (isHovered) {
            // Hovered state for bones: Soft light blue (solid color)
            child.material.color.set('#cbd5e1');
            child.material.opacity = 0.95;
            child.material.transparent = true;
            child.material.roughness = 0.6;
            child.material.metalness = 0.1;
            child.material.needsUpdate = true;
          } else {
            // Normal bone state: Clean matte bone-white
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

    // 3. Update Cardiovascular scene materials
    if (cardio && cardio.scene) {
      cardio.scene.traverse((child) => {
        if (child.isMesh) {
          const isSelected = child.name === activeOrgan || highlightedOrgans.includes(child.name) || shareParentRegion(child.name, activeOrgan);
          const isHovered = child.name === hoveredOrgan || child.name === hoveredMeshName || shareParentRegion(child.name, hoveredOrgan) || shareParentRegion(child.name, hoveredMeshName);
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

    // 4. Update Heart scene materials
    if (heart && heart.scene) {
      heart.scene.traverse((child) => {
        if (child.isMesh) {
          const isSelected = child.name === activeOrgan || highlightedOrgans.includes(child.name) || shareParentRegion(child.name, activeOrgan);
          const isHovered = child.name === hoveredOrgan || child.name === hoveredMeshName || shareParentRegion(child.name, hoveredOrgan) || shareParentRegion(child.name, hoveredMeshName);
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
    // 5. Update Nervous scene materials
    if (nervous && nervous.scene) {
      nervous.scene.traverse((child) => {
        if (child.isMesh) {
          const isSelected = child.name === activeOrgan || highlightedOrgans.includes(child.name) || shareParentRegion(child.name, activeOrgan);
          const isHovered = child.name === hoveredOrgan || child.name === hoveredMeshName || shareParentRegion(child.name, hoveredOrgan) || shareParentRegion(child.name, hoveredMeshName);
          const orig = originalMaterialsRef.current.get(`nervous_${child.name}`);

          if (isSelected) {
            child.material.color.set('#2563eb');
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
            child.material.color.set('#60a5fa'); // Luminous vivid blue hover glow
            child.material.map = null;
            child.material.normalMap = null;
            child.material.bumpMap = null;
            child.material.roughnessMap = null;
            child.material.metalnessMap = null;
            child.material.opacity = 0.95;
            child.material.transparent = true;
            if ('roughness' in child.material) child.material.roughness = 0.5;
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
              if ('clearcoat' in child.material && orig.clearcoat !== undefined) child.material.clearcoat = orig.clearcoat;
              if ('clearcoatRoughness' in child.material && orig.clearcoatRoughness !== undefined) child.material.clearcoatRoughness = orig.clearcoatRoughness;
              if ('ior' in child.material && orig.ior !== undefined) child.material.ior = orig.ior;
              if ('depthWrite' in child.material && orig.depthWrite !== undefined) child.material.depthWrite = orig.depthWrite;
              if ('side' in child.material && orig.side !== undefined) child.material.side = orig.side;
              child.material.needsUpdate = true;
            }
          }
        }
      });
    }

    // 6. Update Visceral scene materials
    if (visceral && visceral.scene) {
      visceral.scene.traverse((child) => {
        if (child.isMesh) {
          const isSelected = child.name === activeOrgan || highlightedOrgans.includes(child.name) || shareParentRegion(child.name, activeOrgan);
          const isHovered = child.name === hoveredOrgan || child.name === hoveredMeshName || shareParentRegion(child.name, hoveredOrgan) || shareParentRegion(child.name, hoveredMeshName);
          const orig = originalMaterialsRef.current.get(`visceral_${child.name}`);

          if (isSelected) {
            child.material.color.set('#2563eb');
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
            child.material.color.set('#60a5fa'); // Luminous vivid blue hover glow
            child.material.map = null;
            child.material.normalMap = null;
            child.material.bumpMap = null;
            child.material.roughnessMap = null;
            child.material.metalnessMap = null;
            child.material.opacity = 0.95;
            child.material.transparent = true;
            if ('roughness' in child.material) child.material.roughness = 0.5;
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
              if ('depthWrite' in child.material && orig.depthWrite !== undefined) child.material.depthWrite = orig.depthWrite;
              if ('side' in child.material && orig.side !== undefined) child.material.side = orig.side;
              child.material.needsUpdate = true;
            }
          }
        }
      });
    }
  }, [activeOrgan, hoveredOrgan, hoveredMeshName, scene, skeleton, cardio, heart, nervous, visceral, highlightedOrgans]);

  // Handle pointer interactions
  const handlePointerMove = (e) => {
    e.stopPropagation();
    if (e.face && e.object && e.object.isMesh) {
      const meshName = e.object.name;
      if (meshName !== hoveredMeshName) {
        setHoveredMeshName(meshName);
        if (onHoverOrgan) onHoverOrgan(meshName);
      }
    }
  };

  const handlePointerOut = (e) => {
    e.stopPropagation();
    setHoveredMeshName(null);
    if (onHoverOrgan) onHoverOrgan(null);
  };

  const handlePointerClick = (e) => {
    e.stopPropagation();
    if (e.object && e.object.isMesh) {
      const meshName = e.object.name;
      if (onSelectOrgan) {
        onSelectOrgan(meshName);
      }
    }
  };

  return (
    <group ref={modelRef} scale={1.4} position={[0, -1.2, 0]}>
      {showBody && (
        <primitive
          object={scene}
          onPointerMove={handlePointerMove}
          onPointerOut={handlePointerOut}
          onClick={handlePointerClick}
        />
      )}
      {showSkeleton && (
        <primitive
          object={skeleton.scene}
          onPointerMove={handlePointerMove}
          onPointerOut={handlePointerOut}
          onClick={handlePointerClick}
        />
      )}
      {showCardio && (
        <group name="cardio-group">
          <primitive
            object={cardio.scene}
            onPointerMove={handlePointerMove}
            onPointerOut={handlePointerOut}
            onClick={handlePointerClick}
          />
        </group>
      )}
      {showHeart && (
        <group name="heart-group">
          <primitive
            object={heart.scene}
            onPointerMove={handlePointerMove}
            onPointerOut={handlePointerOut}
            onClick={handlePointerClick}
          />
        </group>
      )}
      {showNervous && (
        <group name="nervous-group">
          <primitive
            object={nervous.scene}
            onPointerMove={handlePointerMove}
            onPointerOut={handlePointerOut}
            onClick={handlePointerClick}
          />
        </group>
      )}
      {showVisceral && (
        <group name="visceral-group">
          <primitive
            object={visceral.scene}
            onPointerMove={handlePointerMove}
            onPointerOut={handlePointerOut}
            onClick={handlePointerClick}
          />
        </group>
      )}
    </group>
  );
}

// Pre-load the glTF files for better responsiveness
useGLTF.preload('./human_model.glb');
useGLTF.preload('./SkeletonJoints.glb');
useGLTF.preload('./Cardiovascular_system.glb');
useGLTF.preload('./Heart.glb');
useGLTF.preload('./Nervous_system.glb');
useGLTF.preload('./Visceral_systems.glb');
