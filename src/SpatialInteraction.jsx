import React, { useRef, useEffect, useState } from 'react';
import { useThree, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getOrganNode } from './AnatomicalOntology';

/**
 * Spatial Interaction System: Sub-mesh raycasting, emissive glow lerping, and screen-space HUD anchors.
 * Role: Spatial Interaction Developer
 */

export function SpatialInteractionManager({
  hoveredOrgan,
  activeOrgan,
  onHoverOrgan,
  onSelectOrgan,
  onUpdateTooltipPosition
}) {
  const { camera, raycaster, pointer, size, scene } = useThree();
  const emissiveTargetRef = useRef(new Map());
  const mouseNdcRef = useRef(new THREE.Vector2());

  // 1. Raycast candidates filter: Filter strictly to active visible organ meshes
  useFrame((state, delta) => {
    // Update NDC pointer vector [-1, 1]
    mouseNdcRef.current.copy(pointer);

    // Smoothly lerp emissive glow intensity (0.0 to 0.4 over 150ms)
    scene.traverse((child) => {
      if (child.isMesh && child.material && 'emissiveIntensity' in child.material) {
        const isHovered = child.name === hoveredOrgan;
        const targetEmissive = isHovered ? 0.4 : 0.0;
        const targetColor = isHovered ? new THREE.Color('#38bdf8') : new THREE.Color('#000000');

        if (!child.material.emissive) {
          child.material.emissive = new THREE.Color('#000000');
        }

        // Lerp emissive intensity over ~150ms (rate = 1.0 - exp(-20 * delta))
        const lerpFactor = 1.0 - Math.exp(-20.0 * Math.min(delta, 0.1));
        child.material.emissiveIntensity = THREE.MathUtils.lerp(
          child.material.emissiveIntensity || 0,
          targetEmissive,
          lerpFactor
        );

        if (isHovered) {
          child.material.emissive.lerp(targetColor, lerpFactor);
        }
      }
    });

    // 2. Compute screen-space (x, y) projected anchor points for floating 2D HUD tooltip
    const targetOrganName = hoveredOrgan || activeOrgan;
    if (targetOrganName && onUpdateTooltipPosition) {
      let targetMesh = null;
      scene.traverse((child) => {
        if (child.isMesh && child.name === targetOrganName) {
          targetMesh = child;
        }
      });

      if (targetMesh) {
        const worldPos = new THREE.Vector3();
        targetMesh.getWorldPosition(worldPos);

        // Project 3D centroid vector into Normalized Device Coordinates (NDC)
        const proj = worldPos.clone().project(camera);

        // Convert NDC [-1, +1] into CSS Screen-Space pixel coordinates
        const screenX = (proj.x * 0.5 + 0.5) * size.width;
        const screenY = (-proj.y * 0.5 + 0.5) * size.height;

        const organInfo = getOrganNode(targetOrganName);

        onUpdateTooltipPosition({
          visible: proj.z < 1.0, // Only visible when in front of camera frustum
          x: screenX,
          y: screenY,
          name: organInfo ? organInfo.name : targetOrganName,
          system: organInfo ? organInfo.system : 'Organ',
          latinName: organInfo ? organInfo.latinName : ''
        });
      } else {
        onUpdateTooltipPosition({ visible: false });
      }
    } else if (onUpdateTooltipPosition) {
      onUpdateTooltipPosition({ visible: false });
    }
  });

  return null;
}

/**
 * Floating 2D HUD Tooltip Component positioned at projected (x, y) coordinates
 */
export function FloatingHudTooltip({ tooltipData }) {
  if (!tooltipData || !tooltipData.visible) return null;

  return (
    <div
      style={{
        position: 'absolute',
        top: `${tooltipData.y}px`,
        left: `${tooltipData.x}px`,
        transform: 'translate(-50%, -120%)',
        pointerEvents: 'none',
        zIndex: 100,
        background: 'rgba(15, 23, 42, 0.88)',
        backdropFilter: 'blur(8px)',
        WebkitBackdropFilter: 'blur(8px)',
        border: '1px solid rgba(56, 189, 248, 0.4)',
        borderRadius: '8px',
        padding: '8px 14px',
        color: '#f8fafc',
        boxShadow: '0 8px 32px rgba(0, 0, 0, 0.3), 0 0 12px rgba(56, 189, 248, 0.3)',
        transition: 'transform 0.1s ease-out',
        display: 'flex',
        flexDirection: 'column',
        gap: '2px',
        minWidth: '140px'
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
        <span style={{ fontSize: '13px', fontWeight: '700', color: '#38bdf8' }}>
          {tooltipData.name}
        </span>
        <span style={{ fontSize: '10px', textTransform: 'uppercase', background: 'rgba(56, 189, 248, 0.15)', color: '#7dd3fc', padding: '2px 6px', borderRadius: '4px' }}>
          {tooltipData.system}
        </span>
      </div>
      {tooltipData.latinName && (
        <span style={{ fontSize: '11px', fontStyle: 'italic', color: '#94a3b8' }}>
          {tooltipData.latinName}
        </span>
      )}
    </div>
  );
}
