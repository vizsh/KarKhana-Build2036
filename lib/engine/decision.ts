/*
  Maintenance decision model. Explicit formulas, all inputs editable, all values hypothetical
  until the owner enters their own numbers.
*/

export type DecisionInputs = {
  partCost: number; // ₹
  labourPlanned: number; // ₹
  plannedDowntimeH: number;
  /** share of the planned window that overlaps production (0 = done in a non-production window) */
  plannedOverlap: number;
  unplannedDowntimeH: number;
  contributionPerH: number; // ₹ margin lost per production hour
  emergencyLabourFactor: number; // multiplier on labour for a breakdown call-out
  secondaryDamage: number; // ₹ expected collateral damage (spindle seat, tool, part)
  partLeadDays: number;
  expressPartPremium: number; // multiplier on part cost when needed urgently
  deliveryPenalty: number; // ₹ if a customer delivery is missed
};

export const DEFAULT_DECISION: DecisionInputs = {
  partCost: 18000,
  labourPlanned: 6000,
  plannedDowntimeH: 6,
  plannedOverlap: 0,
  unplannedDowntimeH: 30,
  contributionPerH: 2500,
  emergencyLabourFactor: 1.6,
  secondaryDamage: 25000,
  partLeadDays: 5,
  expressPartPremium: 1.35,
  deliveryPenalty: 20000,
};

export type DecisionResult = {
  planned: { parts: number; labour: number; downtime: number; total: number };
  breakdown: { parts: number; labour: number; downtime: number; damage: number; penalty: number; total: number };
  difference: number;
  downtimeSavedH: number;
  recommendation: "plan" | "wait";
  sensitivity: { label: string; low: number; high: number; base: number }[];
};

export function decide(i: DecisionInputs): DecisionResult {
  const planned = {
    parts: i.partCost,
    labour: i.labourPlanned,
    downtime: i.plannedDowntimeH * i.plannedOverlap * i.contributionPerH,
    total: 0,
  };
  planned.total = planned.parts + planned.labour + planned.downtime;

  // a breakdown waits for the part unless it is expressed; downtime includes the wait
  const breakdown = {
    parts: i.partCost * i.expressPartPremium,
    labour: i.labourPlanned * i.emergencyLabourFactor,
    downtime: i.unplannedDowntimeH * i.contributionPerH,
    damage: i.secondaryDamage,
    penalty: i.deliveryPenalty,
    total: 0,
  };
  breakdown.total = breakdown.parts + breakdown.labour + breakdown.downtime + breakdown.damage + breakdown.penalty;

  const diff = breakdown.total - planned.total;
  const sens = (label: string, key: keyof DecisionInputs, lo: number, hi: number) => {
    const base = diff;
    const a = decideTotals({ ...i, [key]: lo });
    const b = decideTotals({ ...i, [key]: hi });
    return { label, low: a, high: b, base };
  };
  return {
    planned,
    breakdown,
    difference: diff,
    downtimeSavedH: i.unplannedDowntimeH - i.plannedDowntimeH * i.plannedOverlap,
    recommendation: diff > 0 ? "plan" : "wait",
    sensitivity: [
      sens("Unplanned downtime 8 h to 72 h", "unplannedDowntimeH", 8, 72),
      sens("Contribution ₹800 to ₹5,000 per hour", "contributionPerH", 800, 5000),
      sens("Secondary damage ₹0 to ₹80,000", "secondaryDamage", 0, 80000),
      sens("Planned window overlaps production 0% to 100%", "plannedOverlap", 0, 1),
    ],
  };
}

function decideTotals(i: DecisionInputs) {
  const planned = i.partCost + i.labourPlanned + i.plannedDowntimeH * i.plannedOverlap * i.contributionPerH;
  const breakdown =
    i.partCost * i.expressPartPremium +
    i.labourPlanned * i.emergencyLabourFactor +
    i.unplannedDowntimeH * i.contributionPerH +
    i.secondaryDamage +
    i.deliveryPenalty;
  return breakdown - planned;
}

export const inr = (v: number) =>
  "₹" + Math.round(v).toLocaleString("en-IN", { maximumFractionDigits: 0 });

/* ---------- Deterministic supplier catalogue (simulated procurement) ---------- */

export type CatalogPart = {
  id: string;
  name: string;
  fits: string[]; // component ids
  partNo: string;
};

export type SupplierQuote = {
  supplierId: string;
  supplier: string;
  area: string;
  price: number;
  leadDays: number;
  note: string;
};

export const PARTS: CatalogPart[] = [
  { id: "p-brg-pair", name: "Spindle bearing pair, 7014-class angular contact, P4", fits: ["cnc-04-brg-front"], partNo: "DEMO-7014-P4-DB" },
  { id: "p-grease", name: "Spindle bearing grease, high-speed, 100 g", fits: ["cnc-04-brg-front"], partNo: "DEMO-GR-HS100" },
  { id: "p-nut", name: "Ball-screw nut, 32 x 10 lead, preloaded", fits: ["cnc-04-x-screw", "cnc-04-x-nut"], partNo: "DEMO-BSN-3210" },
  { id: "p-support", name: "Screw support bearing set, fixed end", fits: ["cnc-04-x-screw"], partNo: "DEMO-SB-FK25" },
  { id: "p-coupling", name: "Servo coupling, jaw type", fits: ["cnc-04-x-motor"], partNo: "DEMO-CPL-J30" },
];

/** Synthetic supplier records. Not real businesses, not real stock. */
export const QUOTES: Record<string, SupplierQuote[]> = {
  "p-brg-pair": [
    { supplierId: "s1", supplier: "Supplier A (demo)", area: "Indore", price: 18000, leadDays: 5, note: "Stock to be confirmed by phone" },
    { supplierId: "s2", supplier: "Supplier B (demo)", area: "Pithampur", price: 16500, leadDays: 9, note: "Ships from distributor" },
    { supplierId: "s3", supplier: "Supplier C (demo)", area: "Online", price: 21500, leadDays: 2, note: "Express courier" },
  ],
  "p-grease": [{ supplierId: "s1", supplier: "Supplier A (demo)", area: "Indore", price: 1400, leadDays: 1, note: "Counter stock" }],
  "p-nut": [
    { supplierId: "s2", supplier: "Supplier B (demo)", area: "Pithampur", price: 14200, leadDays: 7, note: "Needs end-machining" },
    { supplierId: "s3", supplier: "Supplier C (demo)", area: "Online", price: 16900, leadDays: 4, note: "Matched set" },
  ],
  "p-support": [{ supplierId: "s1", supplier: "Supplier A (demo)", area: "Indore", price: 5200, leadDays: 3, note: "" }],
  "p-coupling": [{ supplierId: "s1", supplier: "Supplier A (demo)", area: "Indore", price: 1800, leadDays: 1, note: "" }],
};
