"use client";

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import { PAL, concrete } from "./materials";

/** Slant-bed turning centre, low detail. */
export function Lathe({ running = true }: { running?: boolean }) {
  const chuck = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (chuck.current && running) chuck.current.rotation.x += dt * 6;
  });
  return (
    <group>
      <RoundedBox args={[2.6, 0.75, 1.3]} radius={0.03} position={[0, 0.375, 0]} castShadow receiveShadow>
        <meshStandardMaterial color={PAL.machineDark} metalness={0.35} roughness={0.55} />
      </RoundedBox>
      <mesh position={[0, 1.35, -0.05]} castShadow>
        <boxGeometry args={[2.6, 1.2, 1.2]} />
        <meshStandardMaterial color={PAL.machinePaint} metalness={0.25} roughness={0.5} />
      </mesh>
      <mesh position={[0.15, 1.38, 0.56]}>
        <boxGeometry args={[1.3, 0.75, 0.02]} />
        <meshStandardMaterial color={PAL.glass} transparent opacity={0.3} roughness={0.05} />
      </mesh>
      <mesh position={[-1.32, 1.35, -0.05]} castShadow>
        <boxGeometry args={[0.06, 1.2, 1.2]} />
        <meshStandardMaterial color={PAL.accentPanel} metalness={0.25} roughness={0.5} />
      </mesh>
      <group ref={chuck} position={[-0.55, 1.35, 0.15]}>
        <mesh rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.16, 0.16, 0.12, 6]} />
          <meshStandardMaterial color={PAL.steel} metalness={0.85} roughness={0.25} />
        </mesh>
      </group>
      <mesh position={[1.45, 1.55, 0.45]} rotation={[-0.15, -0.3, 0]} castShadow>
        <boxGeometry args={[0.4, 0.5, 0.08]} />
        <meshStandardMaterial color={PAL.machineDark} />
      </mesh>
    </group>
  );
}

/** Packaged screw compressor with receiver tank. */
export function Compressor({ running = true }: { running?: boolean }) {
  const fan = useRef<THREE.Mesh>(null);
  useFrame((_, dt) => {
    if (fan.current && running) fan.current.rotation.z += dt * 14;
  });
  return (
    <group>
      <RoundedBox args={[1.5, 1.4, 0.95]} radius={0.04} position={[0, 0.7, 0]} castShadow receiveShadow>
        <meshStandardMaterial color={PAL.accentPanel} metalness={0.3} roughness={0.5} />
      </RoundedBox>
      {Array.from({ length: 9 }).map((_, k) => (
        <mesh key={k} position={[0.2, 0.45 + k * 0.08, 0.48]}>
          <boxGeometry args={[0.9, 0.02, 0.01]} />
          <meshStandardMaterial color="#2d3a31" />
        </mesh>
      ))}
      <mesh position={[0, 1.42, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.3, 32]} />
        <meshStandardMaterial color="#222" />
      </mesh>
      <mesh ref={fan} position={[0, 1.43, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <boxGeometry args={[0.5, 0.06, 0.01]} />
        <meshStandardMaterial color="#555" />
      </mesh>
      <mesh position={[1.35, 0.85, 0]} castShadow>
        <cylinderGeometry args={[0.32, 0.32, 1.5, 32]} />
        <meshStandardMaterial color={PAL.machinePaint} metalness={0.35} roughness={0.45} />
      </mesh>
      <mesh position={[1.35, 1.65, 0]}>
        <sphereGeometry args={[0.32, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color={PAL.machinePaint} metalness={0.35} roughness={0.45} />
      </mesh>
    </group>
  );
}

/** Workshop shell: concrete slab, painted aisle and zone lines, columns, wall, roof trusses, tube lights. */
export function Shed({ w = 26, d = 16 }: { w?: number; d?: number }) {
  const tex = useMemo(() => concrete(), []);
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[w / 2 - 1, 0, d / 2 - 1]} receiveShadow>
        <planeGeometry args={[w, d]} />
        <meshStandardMaterial map={tex ?? undefined} color="#a19e97" roughness={0.92} metalness={0} />
      </mesh>
      {/* aisle lines between the machine rows */}
      {[6.4, 7.6].map((z) => (
        <mesh key={z} rotation={[-Math.PI / 2, 0, 0]} position={[11, 0.002, z]}>
          <planeGeometry args={[22, 0.08]} />
          <meshStandardMaterial color="#d9cf9a" roughness={0.8} />
        </mesh>
      ))}
      {/* walls */}
      <mesh position={[w / 2 - 1, 3, -1]} receiveShadow>
        <boxGeometry args={[w, 6, 0.2]} />
        <meshStandardMaterial color="#6e706b" roughness={0.9} />
      </mesh>
      <mesh position={[-1, 3, d / 2 - 1]} receiveShadow>
        <boxGeometry args={[0.2, 6, d]} />
        <meshStandardMaterial color="#64665f" roughness={0.9} />
      </mesh>
      {/* steel columns */}
      {[0, 8, 16, 24].map((x) => (
        <mesh key={x} position={[x - 0.5, 3, -0.7]} castShadow>
          <boxGeometry args={[0.3, 6, 0.3]} />
          <meshStandardMaterial color="#3f4a4d" metalness={0.5} roughness={0.5} />
        </mesh>
      ))}
      {/* wall-mounted tube lights (the roof is open to keep the view clear) */}
      {[3, 9, 15, 21].map((x) => (
        <mesh key={x} position={[x, 4.2, -0.85]}>
          <boxGeometry args={[1.6, 0.05, 0.06]} />
          <meshStandardMaterial color="#fffbea" emissive="#fff4d6" emissiveIntensity={2.2} toneMapped={false} />
        </mesh>
      ))}
      {/* safety-painted floor zones around each machine row */}
      {[
        [10, 4, 16.5, 3.4],
        [7, 10, 9.5, 3.4],
      ].map(([x, z, w, d], k) => (
        <group key={k} position={[x, 0.003, z]}>
          {[
            [0, -d / 2, w, 0.05],
            [0, d / 2, w, 0.05],
            [-w / 2, 0, 0.05, d],
            [w / 2, 0, 0.05, d],
          ].map(([px, pz, sw, sd], j) => (
            <mesh key={j} rotation={[-Math.PI / 2, 0, 0]} position={[px, 0, pz]}>
              <planeGeometry args={[sw, sd]} />
              <meshStandardMaterial color="#d9cf9a" roughness={0.8} />
            </mesh>
          ))}
        </group>
      ))}
      {/* utility bay partition */}
      <mesh position={[18.5, 0.6, 11.5]} castShadow>
        <boxGeometry args={[0.08, 1.2, 5]} />
        <meshStandardMaterial color="#4b5355" metalness={0.4} roughness={0.5} />
      </mesh>
    </group>
  );
}
