"use client";

import { useEffect } from "react";
import { useKarkhana } from "@/lib/store";
import { startSync } from "@/lib/sync";

const KEY = "karkhana-demo-v1";

/**
 * Hydrates the persisted demo state, keeps tabs of this browser in step through storage
 * events, and starts the server sync that carries changes to other devices.
 */
export function StoreSync() {
  useEffect(() => {
    let stop: () => void = () => undefined;
    void Promise.resolve(useKarkhana.persist.rehydrate()).then(() => {
      stop = startSync();
    });
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY) void useKarkhana.persist.rehydrate();
    };
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("storage", onStorage);
      stop();
    };
  }, []);
  return null;
}
