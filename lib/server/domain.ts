import "server-only";

/* Entity shapes stored as documents in the plant store. */

export const DEFAULT_PLANT = "plant-01";

export type Plant = {
  id: string;
  name: string;
  city: string;
  /** ₹ per kWh */
  tariff: number;
  /** ₹ per kVA per month */
  demandRate: number;
  /** contract demand in kVA */
  contractKVA: number;
  /** tCO2 per MWh (CEA weighted average 2023-24: 0.727) */
  gridEF: number;
  /** line voltage for current → power estimates */
  voltage: number;
  powerFactor: number;
  shift: { startH: number; endH: number };
  createdAt: number;
};

export type UserRole = "owner" | "supervisor" | "mistri";
export type User = { id: string; plantId: string; name: string; phone: string; role: UserRole; pinHash: string; createdAt: number; disabled?: boolean };
export type PublicUser = Omit<User, "pinHash">;

export type Bearing = { n: number; d: number; D: number; contactDeg: number; model?: string };
export type Machine = {
  id: string;
  plantId: string;
  name: string;
  type: string;
  maker?: string;
  model?: string;
  serial?: string;
  ratedKW: number;
  ratedAmps?: number;
  rpm: number;
  bearing?: Bearing;
  /** idle and cutting current thresholds as a fraction of rated current */
  thresholds?: { idle: number; cutting: number };
  /** ideal cycle time in seconds, for performance */
  idealCycleS?: number;
  location?: string;
  createdAt: number;
  demo?: boolean;
};

export type Device = {
  id: string;
  plantId: string;
  machineId: string;
  name: string;
  keyPrefix: string;
  keyHash: string;
  createdAt: number;
  lastSeenAt?: number;
  revokedAt?: number;
  firmware?: string;
  rssi?: number;
  heapFree?: number;
  uptimeS?: number;
  packets?: number;
  intervalS?: number;
};

export type TagState = "learning" | "ok" | "inspect" | "attention" | "stop" | "offline";
export type Tag = {
  machineId: string;
  state: TagState;
  since: number;
  updatedAt: number;
  strength: number;
  fault?: string;
  evidence: { label: string; value: number; baseline: number; z: number }[];
  /** last N window strengths, newest last, for debounce and hysteresis */
  recent: number[];
  baseline: { status: "learning" | "ready"; windows: number; needed: number };
  tempC?: number;
  prognosis?: { daysToAlarm: number; lo: number; hi: number; r2: number } | null;
};

export type AlertSeverity = "info" | "warning" | "critical";
export type Alert = {
  id: string;
  plantId: string;
  machineId: string;
  kind: "tag" | "offline" | "demand" | "baseline" | "digest";
  severity: AlertSeverity;
  title: string;
  text: string;
  createdAt: number;
  ackBy?: string;
  ackAt?: number;
  notified?: { channel: string; ok: boolean; detail?: string }[];
};

export type Part = { id: string; plantId: string; name: string; sku: string; fits: string[]; stock: number; reorderLevel: number; unitCost: number; leadDays: number; supplier?: string };
export type PartMove = { at: number; partId: string; qty: number; reason: string; workOrderId?: string; by: string };

export type FeatureStats = { median: number; mad: number; n: number };
export type Baseline = {
  id: string; // machineId:channel:stateKey
  machineId: string;
  channel: string;
  stateKey: string;
  status: "learning" | "ready";
  windows: number;
  needed: number;
  samples: Record<string, number[]>;
  stats?: Record<string, FeatureStats>;
  startedAt: number;
  readyAt?: number;
};

/** Per machine per day: time in each state, energy, parts estimate. */
export type Daily = {
  id: string; // machineId:YYYY-MM-DD
  machineId: string;
  date: string;
  seconds: { off: number; idle: number; cutting: number };
  kWh: number;
  peakKVA: number;
  windows: number;
  /** seeded demo history, not metered */
  demo?: boolean;
};

export type SignedRecord = { id: string; plantId: string; body: unknown; issuedAt: number; issuedBy: string; keyId: string; signature: string; alg: "Ed25519" };
