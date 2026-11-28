"use client";

import { Suspense } from "react";
import { ContactShadows } from "@react-three/drei";
import * as THREE from "three";
import { useFloorTextures } from "./textures";
import { useQuality, TIER } from "./quality";

function Floor({ size, repeat }: { size: number; repeat: number }) {
  const t = useFloorTextures([repeat, repeat]);
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <circleGeometry args={[size, 96]} />
      <meshStandardMaterial normalMap={t.normalMap} roughnessMap={t.roughnessMap} normalScale={new THREE.Vector2(0.6, 0.6)} color="#3f4244" roughness={0.75} metalness={0.05} envMapIntensity={0.7} />
    </mesh>
  );
}

/**
 * A lit stage for a single machine: textured painted-concrete floor, painted aisle lines,
 * a shadow-casting key light, cool rim and warm fill, and soft contact shadows.
 */
export function Stage({ size = 9, repeat = 3, lines = true, keyPos = [4, 7, 5] as [number, number, number], shadowSpan = 4 }: { size?: number; repeat?: number; lines?: boolean; keyPos?: [number, number, number]; shadowSpan?: number }) {
  const tier = useQuality((s) => s.tier);
  return (
    <>
      <directionalLight
        position={keyPos}
        intensity={2.1}
        color="#fff3e2"
        castShadow
        shadow-mapSize={[TIER[tier].shadow, TIER[tier].shadow]}
        shadow-bias={-0.0003}
        shadow-normalBias={0.02}
        shadow-camera-left={-shadowSpan}
        shadow-camera-right={shadowSpan}
        shadow-camera-top={shadowSpan}
        shadow-camera-bottom={-shadowSpan}
      />
      <directionalLight position={[-6, 3, -4]} intensity={0.9} color="#9fc7d8" />
      <directionalLight position={[2, 2, 7]} intensity={0.3} color="#ffd9b0" />
      <Suspense fallback={<mesh rotation={[-Math.PI / 2, 0, 0]}><circleGeometry args={[size, 48]} /><meshStandardMaterial color="#6f6d68" /></mesh>}>
        <Floor size={size} repeat={repeat} />
      </Suspense>
      {lines &&
        [-1.75, 1.75].map((x) => (
          <mesh key={x} rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.003, 0.4]}>
            <planeGeometry args={[0.07, 6]} />
            <meshStandardMaterial color="#d6ad3c" roughness={0.7} />
          </mesh>
        ))}
      <ContactShadows position={[0, 0.005, 0]} opacity={0.6} scale={size} blur={2.2} far={3} resolution={tier === "low" ? 256 : 1024} />
    </>
  );
}
