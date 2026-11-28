/*
  Demo plant energy scenario. Every number is a stated assumption (synthetic), so the
  flows and opportunities below are calculations on assumptions, not measurements.
*/

export type Consumer = {
  id: string;
  name: string;
  group: "Production" | "Utilities" | "Building";
  ratedKW: number;
  runHours: number; // per day, producing
  runLoad: number; // fraction of rated while producing
  idleHours: number; // powered but not producing
  idleLoad: number; // fraction of rated while idle
  offHourLoadKW?: number; // load during non-production hours (e.g. compressor leaks)
  offHours?: number;
};

export const CONSUMERS: Consumer[] = [
  { id: "cnc-01", name: "CNC-01", group: "Production", ratedKW: 15, runHours: 13, runLoad: 0.42, idleHours: 3, idleLoad: 0.18 },
  { id: "cnc-02", name: "CNC-02", group: "Production", ratedKW: 15, runHours: 12.5, runLoad: 0.42, idleHours: 3.5, idleLoad: 0.18 },
  { id: "cnc-03", name: "CNC-03", group: "Production", ratedKW: 20, runHours: 14, runLoad: 0.45, idleHours: 2, idleLoad: 0.18 },
  { id: "cnc-04", name: "CNC-04", group: "Production", ratedKW: 15, runHours: 12, runLoad: 0.46, idleHours: 4, idleLoad: 0.2 },
  { id: "lathe-05", name: "LATHE-05", group: "Production", ratedKW: 11, runHours: 9, runLoad: 0.4, idleHours: 6, idleLoad: 0.16 },
  { id: "comp-06", name: "COMP-06", group: "Utilities", ratedKW: 22, runHours: 16, runLoad: 0.62, idleHours: 0, idleLoad: 0, offHourLoadKW: 7.5, offHours: 8 },
  { id: "pump", name: "Coolant pumps", group: "Utilities", ratedKW: 4, runHours: 16, runLoad: 0.7, idleHours: 0, idleLoad: 0 },
  { id: "lights", name: "Lighting", group: "Building", ratedKW: 6, runHours: 16, runLoad: 1, idleHours: 0, idleLoad: 0 },
  { id: "hvac", name: "Fans and office AC", group: "Building", ratedKW: 8, runHours: 10, runLoad: 0.6, idleHours: 0, idleLoad: 0 },
];

export function energyModel(opts: { tariff: number; solarKWhDay: number; days: number }) {
  const rows = CONSUMERS.map((c) => {
    const productive = c.ratedKW * c.runLoad * c.runHours;
    const idle = c.ratedKW * c.idleLoad * c.idleHours;
    const offHour = (c.offHourLoadKW ?? 0) * (c.offHours ?? 0);
    return { ...c, productive, idle, offHour, total: productive + idle + offHour };
  });
  const total = rows.reduce((s, r) => s + r.total, 0);
  const solar = Math.min(opts.solarKWhDay, total * 0.9);
  const grid = total - solar;
  const productive = rows.reduce((s, r) => s + r.productive, 0);
  const idle = rows.reduce((s, r) => s + r.idle, 0);
  const offHour = rows.reduce((s, r) => s + r.offHour, 0);
  // coincident peak: everything producing at shift start plus compressor at full load
  const peakKW = rows.reduce((s, r) => s + r.ratedKW * (r.id === "comp-06" ? 1 : r.runLoad), 0);
  const opportunities = [
    { id: "leak", title: "Compressed-air leaks", detail: "COMP-06 draws about 7.5 kW for 8 non-production hours. Fixing leaks typically removes most of this load.", kWhDay: offHour * 0.7, basis: "70% of the measured-equivalent off-hour load (assumption)" },
    { id: "idle", title: "Machines left powered while idle", detail: "Five machines spend 18.5 hours a day powered but not cutting. An auto power-down after 15 minutes idle cuts this.", kWhDay: idle * 0.5, basis: "50% of idle energy (assumption)" },
    { id: "peak", title: "Staggered start to lower the demand peak", detail: `Coincident start draws about ${peakKW.toFixed(0)} kW. Staggering the compressor and two machines by 10 minutes reduces billed maximum demand.`, kWhDay: 0, basis: "Affects the demand charge, not energy" },
  ].map((o) => ({ ...o, rupeesYear: o.kWhDay * opts.tariff * opts.days }));
  return { rows, total, solar, grid, productive, idle, offHour, peakKW, opportunities };
}
