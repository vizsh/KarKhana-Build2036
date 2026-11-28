"use client";

import { useSyncExternalStore, type ReactNode } from "react";

const subscribe = () => () => undefined;

/**
 * Renders children only in the browser. Used for workspaces whose output is computed from
 * simulation and signal processing in the client, so the server never prerenders numbers
 * that could differ by a floating-point digit.
 */
export function ClientOnly({ children, label = "Preparing the workspace" }: { children: ReactNode; label?: string }) {
  const mounted = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  if (!mounted)
    return (
      <div className="grid min-h-[60vh] place-items-center">
        <p className="font-mono text-[12px] uppercase tracking-[0.12em] text-fg-faint">{label}</p>
      </div>
    );
  return <>{children}</>;
}
