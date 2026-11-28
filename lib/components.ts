import { plant } from "./plant";

const EXTRA: Record<string, string> = {
  "cnc-04-vib-1": "Accelerometer, spindle housing",
  "cnc-04-temp-1": "Temperature probe, bearing housing",
  "cnc-04-ct-1": "Current clamp, spindle drive feeder",
  "cnc-04-cabinet": "Electrical cabinet",
  "cnc-04-table": "Machine table (X carriage)",
  "cnc-04-column": "Column",
  "cnc-04-enclosure": "Enclosure",
  "cnc-04-coolant": "Coolant tank and pump",
  "cnc-04-saddle": "Saddle (Y carriage)",
  "cnc-04-x-rails": "X linear guide rails",
  "cnc-04-base": "Machine base",
};

export function componentLabel(id: string) {
  const hero = plant.machines.find((m) => m.id === "cnc-04");
  return hero?.components.find((c) => c.id === id)?.label ?? EXTRA[id] ?? id;
}

export function componentFaults(id: string) {
  const hero = plant.machines.find((m) => m.id === "cnc-04");
  return hero?.components.find((c) => c.id === id)?.faultModes ?? [];
}
