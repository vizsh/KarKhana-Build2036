"use client";

import { useEffect } from "react";
import { useKarkhana } from "@/lib/store";

const KEY = "karkhana-demo-v1";

/**
 * Hydrates the persisted demo state once, and re-hydrates whenever another tab of this
 * browser writes it. That is what lets the owner's phone view and the desk stay in step.
 */
export function StoreSync() {
  useEffect(() => {
    void useKarkhana.persist.rehydrate();
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY) void useKarkhana.persist.rehydrate();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
  return null;
}
