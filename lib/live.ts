"use client";

import { create } from "zustand";
import { pokeSync } from "./sync";

/*
  Live plant state from the server: machine tags computed by the detection pipeline, alerts and
  device health. Loaded once, then kept current by Server-Sent Events from /api/v1/stream
  (with a polling fallback if the stream cannot connect).
*/

export type LiveTag = {
  machineId: string;
  state: "learning" | "ok" | "inspect" | "attention" | "stop" | "offline";
  since: number;
  updatedAt: number;
  strength: number;
  fault?: string;
  evidence: { label: string; value: number; baseline: number; z: number }[];
  recent: number[];
  baseline: { status: "learning" | "ready"; windows: number; needed: number };
  tempC?: number;
  prognosis?: { daysToAlarm: number; lo: number; hi: number; r2: number } | null;
};
export type LiveAlert = { id: string; machineId: string; kind: string; severity: "info" | "warning" | "critical"; title: string; text: string; createdAt: number; ackAt?: number; ackBy?: string; notified?: { channel: string; ok: boolean; detail?: string }[] };
export type LiveDevice = { id: string; machineId: string; name: string; keyPrefix: string; createdAt: number; lastSeenAt?: number; revokedAt?: number; firmware?: string; rssi?: number; packets?: number; intervalS?: number; online?: boolean };

type S = {
  connected: boolean;
  loaded: boolean;
  tags: Record<string, LiveTag>;
  alerts: LiveAlert[];
  devices: Record<string, LiveDevice>;
  version: number;
  refresh: () => Promise<void>;
};

const online = (d: LiveDevice) => !d.revokedAt && !!d.lastSeenAt && Date.now() - d.lastSeenAt < Math.max(120_000, (d.intervalS ?? 10) * 3000);

export const useLive = create<S>((set) => ({
  connected: false,
  loaded: false,
  tags: {},
  alerts: [],
  devices: {},
  version: 0,
  refresh: async () => {
    try {
      const [m, a] = await Promise.all([fetch("/api/v1/machines", { cache: "no-store" }).then((r) => r.json()), fetch("/api/v1/alerts?limit=200", { cache: "no-store" }).then((r) => r.json())]);
      const tags: Record<string, LiveTag> = {};
      const devices: Record<string, LiveDevice> = {};
      for (const mm of m.machines ?? []) {
        if (mm.tag) tags[mm.machineId ?? mm.id] = mm.tag;
        for (const d of mm.devices ?? []) devices[d.id] = d;
      }
      set({ tags, devices, alerts: a.alerts ?? [], loaded: true });
    } catch {
      set({ loaded: true });
    }
  },
}));

/** A machine counts as live when one of its devices has reported recently. */
export function useLiveMachine(machineId: string) {
  const tag = useLive((s) => s.tags[machineId]);
  const live = useLive((s) => Object.values(s.devices).some((d) => d.machineId === machineId && online(d)));
  return { tag: live ? tag : undefined, live };
}

let es: EventSource | null = null;
let fallback: number | undefined;

export function startLive() {
  if (typeof window === "undefined" || es) return () => undefined;
  void useLive.getState().refresh();
  const connect = () => {
    es = new EventSource(`/api/v1/stream?since=${useLive.getState().version}`);
    es.addEventListener("hello", (e) => {
      const d = JSON.parse((e as MessageEvent).data);
      useLive.setState({ connected: true, version: d.version });
    });
    es.addEventListener("change", (e) => {
      const d = JSON.parse((e as MessageEvent).data) as { version: number; docs: { kind: string; id: string; body: unknown }[] };
      const st = useLive.getState();
      const tags = { ...st.tags };
      const devices = { ...st.devices };
      let alerts = st.alerts;
      let poke = false;
      for (const doc of d.docs) {
        if (doc.kind === "tag") tags[doc.id] = doc.body as LiveTag;
        else if (doc.kind === "device") devices[doc.id] = { ...(doc.body as LiveDevice), online: online(doc.body as LiveDevice) };
        else if (doc.kind === "alert") alerts = [doc.body as LiveAlert, ...alerts.filter((a) => a.id !== doc.id)].sort((a, b) => b.createdAt - a.createdAt).slice(0, 300);
        else if (doc.kind === "workorder" || doc.kind === "event" || doc.kind === "control") poke = true;
      }
      useLive.setState({ tags, devices, alerts, version: d.version });
      if (poke) pokeSync();
    });
    es.onerror = () => {
      useLive.setState({ connected: false });
      // EventSource retries on its own; also refresh by polling while disconnected
      window.clearInterval(fallback);
      fallback = window.setInterval(() => {
        if (!useLive.getState().connected) void useLive.getState().refresh();
        else window.clearInterval(fallback);
      }, 10_000);
    };
  };
  connect();
  return () => {
    es?.close();
    es = null;
    window.clearInterval(fallback);
  };
}

export async function api<T = unknown>(path: string, init?: RequestInit & { json?: unknown }): Promise<{ ok: boolean; status: number; data: T & { error?: string } }> {
  const r = await fetch(path, { ...init, headers: { "content-type": "application/json", ...(init?.headers ?? {}) }, body: init?.json !== undefined ? JSON.stringify(init.json) : init?.body, cache: "no-store" });
  const data = (await r.json().catch(() => ({}))) as T & { error?: string };
  return { ok: r.ok, status: r.status, data };
}

/** When a machine has a reporting device, its server tag replaces the simulated one on the floor and the andon. */
export function liveOverride(machineId: string, tags: Record<string, LiveTag>, devices: Record<string, LiveDevice>): { tag: "ok" | "inspect" | "attention" | "stop"; note: string } | null {
  const isLive = Object.values(devices).some((d) => d.machineId === machineId && online(d));
  const t = tags[machineId];
  if (!isLive || !t) return null;
  if (t.state === "learning") return { tag: "ok", note: `LIVE · learning this machine's baseline (${t.baseline.windows}/${t.baseline.needed} windows)` };
  if (t.state === "offline") return null;
  return { tag: t.state, note: `LIVE · ${t.fault ?? "Running within its learned baseline"} · strength ${t.strength.toFixed(2)}` };
}
