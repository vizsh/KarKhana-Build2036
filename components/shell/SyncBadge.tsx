"use client";

import clsx from "clsx";
import { useSync } from "@/lib/sync";

/** Where the plant's shared record lives right now, and whether this device can reach it. */
export function SyncBadge({ tone = "plate", className }: { tone?: "plate" | "dark"; className?: string }) {
  const { status, mode, pending } = useSync();
  const label =
    status === "offline" ? "Offline · local only" : status === "connecting" ? "Connecting" : mode === "postgres" ? "Synced · database" : "Synced · server memory";
  const title =
    status === "offline"
      ? "The plant server cannot be reached. Changes stay in this browser and are sent when it comes back."
      : mode === "postgres"
        ? "Work orders and events are stored in Postgres and shared with every device."
        : "Shared with every device through the server's memory. It resets if the server restarts; set DATABASE_URL for a durable database.";
  return (
    <span
      title={title}
      role="status"
      className={clsx("inline-flex items-center gap-1.5 whitespace-nowrap font-mono text-[10px] uppercase", tone === "plate" ? "engraved text-ink-soft" : "text-fg-faint", className)}
    >
      <span aria-hidden className={clsx("inline-block h-1.5 w-1.5 rounded-full", status === "online" ? "bg-[#5f8f57]" : status === "offline" ? "bg-stop" : "bg-brass")} />
      {label}
      {pending > 0 && ` · ${pending} queued`}
    </span>
  );
}
