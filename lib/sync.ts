"use client";

import { create } from "zustand";
import { setOutbox, useKarkhana, type OutboxOp, type TimelineEvent, type WorkOrder } from "./store";

/*
  Browser side of the plant API. Local writes go to an outbox that is flushed to
  POST /api/sync; a poll of GET /api/sync?since=N brings in what other devices wrote.
  If the server cannot be reached the app keeps working on local state and says so.
*/

export type SyncState = {
  status: "connecting" | "online" | "offline";
  mode: "memory" | "postgres" | null;
  version: number;
  lastOkAt: number | null;
  pending: number;
};

export const useSync = create<SyncState>(() => ({ status: "connecting", mode: null, version: 0, lastOkAt: null, pending: 0 }));

const RESET_KEY = "karkhana-reset-seen";
const SEED_IDS = new Set(["t0", "t1", "t2"]);

type Doc = { kind: "workorder" | "event" | "control"; id: string; body: unknown; version: number };

let started = false;

export function startSync() {
  if (started || typeof window === "undefined") return () => undefined;
  started = true;
  let alive = true;
  let queue: OutboxOp[] = [];
  let flushing = false;
  let timer: number | undefined;
  let bootstrapped = false;

  const flush = async () => {
    if (flushing || !queue.length) return;
    flushing = true;
    const ops = queue.slice(0, 100);
    try {
      const r = await fetch("/api/sync", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ops }), keepalive: true });
      // 403: the server refused a status change this role may not make; the rest was applied, so drop the batch
      if (!r.ok && r.status !== 403) throw new Error(String(r.status));
      queue = queue.slice(ops.length);
      useSync.setState({ pending: queue.length, status: "online", lastOkAt: Date.now() });
    } catch {
      useSync.setState({ status: "offline", pending: queue.length });
    } finally {
      flushing = false;
      if (queue.length && alive) window.setTimeout(flush, 1500);
    }
  };

  setOutbox((ops) => {
    // a reset supersedes anything queued before it
    if (ops.some((o) => o.kind === "reset")) queue = [];
    queue.push(...ops);
    useSync.setState({ pending: queue.length });
    void flush();
  });

  const poll = async () => {
    const since = useSync.getState().version;
    try {
      const r = await fetch(`/api/sync?since=${since}`, { cache: "no-store" });
      if (!r.ok) throw new Error(String(r.status));
      const data = (await r.json()) as { mode: "memory" | "postgres"; version: number; docs: Doc[] };
      apply(data.docs, !bootstrapped);
      if (!bootstrapped) {
        bootstrapped = true;
        upload(data.docs);
      }
      useSync.setState({ status: "online", mode: data.mode, version: data.version, lastOkAt: Date.now() });
    } catch {
      useSync.setState({ status: "offline" });
    }
    if (!alive) return;
    timer = window.setTimeout(poll, document.visibilityState === "visible" ? 2500 : 12000);
  };

  // the live stream (lib/live.ts) calls this when the server reports new work orders or events
  pokeFn = () => {
    window.clearTimeout(timer);
    void poll();
  };

  const onVisible = () => {
    if (document.visibilityState === "visible") {
      window.clearTimeout(timer);
      void poll();
    }
  };
  document.addEventListener("visibilitychange", onVisible);
  void poll();

  return () => {
    alive = false;
    started = false;
    window.clearTimeout(timer);
    document.removeEventListener("visibilitychange", onVisible);
    setOutbox(null);
    pokeFn = null;
  };
}

/** Merge server documents into the local store. On first contact a reset marker is only noted. */
function apply(docs: Doc[], first: boolean) {
  if (!docs.length) return;
  const seen = Number(localStorage.getItem(RESET_KEY) ?? 0);
  const resetDoc = [...docs].reverse().find((d) => d.kind === "control" && d.id === "reset");
  let reset = false;
  let after = 0;
  if (resetDoc && resetDoc.version > seen) {
    localStorage.setItem(RESET_KEY, String(resetDoc.version));
    // a reset someone else made while we were connected wipes our copy too
    if (!first || seen > 0) reset = true;
    after = resetDoc.version;
  }
  const workOrders = docs.filter((d) => d.kind === "workorder" && d.version > after).map((d) => d.body as WorkOrder);
  const events = docs.filter((d) => d.kind === "event" && d.version > after).map((d) => d.body as TimelineEvent);
  if (reset || workOrders.length || events.length) useKarkhana.getState().mergeRemote({ workOrders, events, reset });
}

/** First contact: send the server anything this browser has that it lacks. */
function upload(docs: Doc[]) {
  const have = new Set(docs.map((d) => `${d.kind}:${d.id}`));
  const s = useKarkhana.getState();
  const ops: OutboxOp[] = [
    ...s.workOrders.filter((w) => !have.has(`workorder:${w.id}`)).map((w) => ({ kind: "workorder" as const, body: w })),
    ...s.timeline.filter((e) => !SEED_IDS.has(e.id) && !have.has(`event:${e.id}`)).map((e) => ({ kind: "event" as const, body: e })),
  ];
  if (!ops.length) return;
  void fetch("/api/sync", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ops: ops.slice(0, 100) }) }).catch(() => undefined);
}

let pokeFn: (() => void) | null = null;
/** Pull from the server now instead of waiting for the next poll. */
export function pokeSync() {
  pokeFn?.();
}
