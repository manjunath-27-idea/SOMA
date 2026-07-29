import React, { useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

export function AuroraBackground({ active }) {
  const meshRef = useRef();
  const { viewport } = useThree();

  useFrame((state) => {
    if (!active) return;
    const time = state.clock.getElapsedTime();
    if (meshRef.current) {
      meshRef.current.material.uniforms.uTime.value = time;
      
      // Interpolate pointer coordinates for smooth mouse interaction
      meshRef.current.material.uniforms.uMouse.value.lerp(
        new THREE.Vector2(state.pointer.x, state.pointer.y),
        0.05
      );
    }
  });

  if (!active) return null;

  return (
    <mesh ref={meshRef} position={[0, 0, -4.0]}>
      <planeGeometry args={[viewport.width * 2.8, viewport.height * 2.8]} />
      <shaderMaterial
        transparent
        depthWrite={false}
        uniforms={{
          uTime: { value: 0 },
          uMouse: { value: new THREE.Vector2(0, 0) },
        }}
        vertexShader={`
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `}
        fragmentShader={`
          uniform float uTime;
          uniform vec2 uMouse;
          varying vec2 vUv;

          // Simplex 2D noise algorithm (Priced for maximum GPU performance)
          vec3 permute(vec3 x) { return mod(((x*34.0)+1.0)*x, 289.0); }

          float snoise(vec2 v){
            const vec4 C = vec4(0.211324865405187, 0.366025403784439,
                     -0.577350269189626, 0.024390243902439);
            vec2 i  = floor(v + dot(v, C.yy) );
            vec2 x0 = v -   i + dot(i, C.xx);
            vec2 i1;
            i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
            vec4 x12 = x0.xyxy + C.xxzz;
            x12.xy -= i1;
            i = mod(i, 289.0);
            vec3 p = permute( permute( i.y + vec3(0.0, i1.y, 1.0) )
            + i.x + vec3(0.0, i1.x, 1.0) );
            vec3 m = max(0.5 - vec3(dot(x0,x0), dot(x12.xy,x12.xy),
              dot(x12.zw,x12.zw)), 0.0);
            m = m*m ;
            m = m*m ;
            vec3 x = 2.0 * fract(p * C.www) - 1.0;
            vec3 h = abs(x) - 0.5;
            vec3 a0 = x - floor(x + 0.5);
            vec3 g = a0.xyx * vec3(m.x, x12.x, x12.z) + h * vec3(m.y, x12.y, x12.w);
            vec3 t = 1.79284291400159 - 0.85373472095314 * ( vec3(dot(a0,a0), dot(x12.xy,x12.xy), dot(x12.zw,x12.zw)) + h*h );
            vec3 o = g * t;
            vec3 r = vec3(0.0);
            r.x = dot(o.xy, x0);
            r.y = dot(o.zw, x12.xy);
            r.z = dot(o.xy, x12.zw);
            return 130.0 * dot(m * r, vec3(1.0));
          }

          void main() {
            vec2 uv = vUv;
            
            // Flow speeds and noise frequencies
            float n1 = snoise(uv * 1.6 - vec2(uTime * 0.02, uTime * 0.04)) * 0.5 + 0.5;
            float n2 = snoise(uv * 3.2 + vec2(uTime * 0.04, -uTime * 0.02)) * 0.5 + 0.5;
            
            // Cursor position halo glow
            float mouseDist = distance(uv, uMouse * 0.5 + 0.5);
            float mouseGlow = smoothstep(0.4, 0.0, mouseDist);

            // Sleek, perception-calibrated medical palette
            vec3 colorBg = vec3(0.97, 0.98, 0.99);    // Clean healthcare clinical white
            vec3 colorCyan = vec3(0.83, 0.92, 0.96);  // Soft arterial cyan wave
            vec3 colorPurple = vec3(0.94, 0.90, 0.96); // Soft neural lavender wave

            vec3 finalColor = mix(colorBg, colorCyan, n1 * 0.28);
            finalColor = mix(finalColor, colorPurple, n2 * 0.16);
            finalColor += vec3(0.0, 0.05, 0.10) * mouseGlow * 0.18; // interactive responsive illumination

            gl_FragColor = vec4(finalColor, 1.0);
          }
        `}
      />
    </mesh>
  );
}
