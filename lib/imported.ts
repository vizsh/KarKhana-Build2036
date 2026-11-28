"use client";

import { create } from "zustand";

export type ImportedChannel = { name: string; unit: string; data: Float64Array };
export type ImportedSignal = {
  name: string;
  fs: number;
  rpm?: number;
  channels: ImportedChannel[];
  importedAt: number;
  rows: number;
  quality: string[];
};

/** Session-only store for data imported through the workbench (kept out of localStorage: can be large). */
export const useImported = create<{ signal: ImportedSignal | null; set: (s: ImportedSignal | null) => void }>((set) => ({
  signal: null,
  set: (signal) => set({ signal }),
}));
