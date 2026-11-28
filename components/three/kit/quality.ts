"use client";

import { create } from "zustand";

/*
  Render quality tiers shared by every 3D scene.
  - high:   full DPR (to 2), soft shadows 2048, N8AO + bloom + SMAA, all detail
  - medium: DPR to 1.5, shadows 1024, bloom + SMAA, no AO
  - low:    DPR 1, no post-processing, simplified lighting; the "fallback" for weak GPUs
  The initial tier is a guess from the device; drei's PerformanceMonitor then moves it up or
  down from measured frame rate. The user can pin a tier from the quality switch.
*/

export type Tier = "high" | "medium" | "low";

function guess(): Tier {
  if (typeof window === "undefined") return "medium";
  const nav = navigator as Navigator & { deviceMemory?: number };
  const cores = nav.hardwareConcurrency ?? 4;
  const mem = nav.deviceMemory ?? 8;
  const mobile = /Android|iPhone|iPad|Mobile/i.test(nav.userAgent);
  if (mobile || cores <= 4 || mem <= 4) return mobile ? "low" : "medium";
  return "high";
}

type Q = {
  tier: Tier;
  pinned: boolean;
  set: (t: Tier, pin?: boolean) => void;
  degrade: () => void;
  improve: () => void;
};

const order: Tier[] = ["low", "medium", "high"];

export const useQuality = create<Q>((set, get) => ({
  tier: guess(),
  pinned: false,
  set: (tier, pin = false) => set({ tier, pinned: pin }),
  degrade: () => {
    if (get().pinned) return;
    const i = order.indexOf(get().tier);
    if (i > 0) set({ tier: order[i - 1] });
  },
  improve: () => {
    if (get().pinned) return;
    const i = order.indexOf(get().tier);
    if (i < order.length - 1) set({ tier: order[i + 1] });
  },
}));

export const TIER = {
  high: { dpr: [1, 2] as [number, number], shadow: 2048, ao: true, bloom: true, smaa: true },
  medium: { dpr: [1, 1.5] as [number, number], shadow: 1024, ao: false, bloom: true, smaa: true },
  low: { dpr: [1, 1] as [number, number], shadow: 512, ao: false, bloom: false, smaa: false },
};
