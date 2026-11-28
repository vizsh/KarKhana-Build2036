"use client";

import { Suspense, type ReactNode } from "react";
import { Canvas, type CanvasProps } from "@react-three/fiber";
import { Environment, PerformanceMonitor, AdaptiveDpr } from "@react-three/drei";
import { EffectComposer, Bloom, N8AO, SMAA, Vignette, ToneMapping } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import * as THREE from "three";
import { useQuality, TIER } from "./quality";

export const HDRI = {
  warehouse: "/assets/hdri/empty_warehouse_01_1k.hdr",
  sky: "/assets/hdri/kloofendal_43d_clear_puresky_1k.hdr",
} as const;

/**
 * The shared high-end canvas: HDRI image-based lighting, adaptive quality, and a
 * post-processing chain (ambient occlusion, bloom on emissive light only, SMAA, AgX tone
 * mapping, a light vignette). Scenes put their content inside.
 */
export function KitCanvas({
  children,
  hdri = "warehouse",
  envIntensity = 0.9,
  background = "#0d1011",
  showEnvBackground = false,
  bloom = 0.55,
  aoRadius = 0.6,
  camera,
  className,
  onCreated,
  ariaLabel,
  frameloop,
}: {
  children: ReactNode;
  hdri?: keyof typeof HDRI;
  envIntensity?: number;
  background?: string;
  showEnvBackground?: boolean;
  bloom?: number;
  aoRadius?: number;
  camera?: CanvasProps["camera"];
  className?: string;
  onCreated?: CanvasProps["onCreated"];
  ariaLabel?: string;
  frameloop?: CanvasProps["frameloop"];
}) {
  const tier = useQuality((s) => s.tier);
  const degrade = useQuality((s) => s.degrade);
  const improve = useQuality((s) => s.improve);
  const q = TIER[tier];

  return (
    <Canvas
      className={className}
      shadows={tier === "low" ? "basic" : "soft"}
      dpr={q.dpr}
      frameloop={frameloop}
      camera={camera ?? { position: [4, 3, 6], fov: 35, near: 0.05, far: 200 }}
      gl={{ antialias: tier === "low", powerPreference: "high-performance", toneMapping: THREE.NoToneMapping, stencil: false }}
      onCreated={onCreated}
      aria-label={ariaLabel}
      role={ariaLabel ? "img" : undefined}
    >
      <color attach="background" args={[background]} />
      <PerformanceMonitor onDecline={degrade} onIncline={improve} flipflops={3} />
      <AdaptiveDpr pixelated={false} />
      <Suspense fallback={null}>
        <Environment files={HDRI[hdri]} environmentIntensity={envIntensity} background={showEnvBackground} backgroundBlurriness={0.6} backgroundIntensity={0.5} />
      </Suspense>
      {children}
      {tier === "low" ? (
        <EffectComposer multisampling={0} enableNormalPass={false}>
          <ToneMapping mode={ToneMappingMode.AGX} />
        </EffectComposer>
      ) : (
        <EffectComposer multisampling={0} enableNormalPass={false}>
          {q.ao ? <N8AO aoRadius={aoRadius} intensity={2.2} distanceFalloff={0.8} quality="medium" halfRes /> : <></>}
          {q.bloom ? <Bloom mipmapBlur intensity={bloom} luminanceThreshold={1} luminanceSmoothing={0.2} /> : <></>}
          <ToneMapping mode={ToneMappingMode.AGX} />
          {q.smaa ? <SMAA /> : <></>}
          <Vignette eskil={false} offset={0.22} darkness={0.55} />
        </EffectComposer>
      )}
    </Canvas>
  );
}
