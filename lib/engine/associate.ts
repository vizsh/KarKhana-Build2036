/*
  Frequency-to-component association for CNC-04, from machine configuration.
  A peak is only associated when it falls within tolerance of a computed fault frequency
  or one of its harmonics. Association is a lead, not a diagnosis.
*/
import type { VibTrace } from "./sim";
import { BALLSCREW } from "./sim";

export type Association = {
  componentId: string;
  label: string;
  reason: string;
  evidenceId?: string;
  harmonic: number;
};

export function associate(f: number, v: VibTrace, opts: { envelope: boolean; feedMmMin?: number }): Association | null {
  const { fr, bpfo, bpfi, ftf, bsf } = v.freqs;
  const tol = Math.max(2.5, f * 0.012);
  const cands: { base: number; componentId: string; label: string; reason: string; evidenceId?: string }[] = [
    { base: bpfo, componentId: "cnc-04-brg-front", label: "Outer-race defect frequency (BPFO)", reason: `BPFO = (n/2) fr (1 - d/D cos a) = ${bpfo.toFixed(1)} Hz for the front spindle bearing`, evidenceId: "bpfo" },
    { base: bpfi, componentId: "cnc-04-brg-front", label: "Inner-race defect frequency (BPFI)", reason: `BPFI = ${bpfi.toFixed(1)} Hz` },
    { base: bsf, componentId: "cnc-04-brg-front", label: "Ball spin frequency (BSF)", reason: `BSF = ${bsf.toFixed(1)} Hz` },
    { base: ftf, componentId: "cnc-04-brg-front", label: "Cage frequency (FTF)", reason: `FTF = ${ftf.toFixed(1)} Hz` },
    { base: fr, componentId: "cnc-04-spindle", label: "Spindle running speed (1x)", reason: `fr = rpm / 60 = ${fr.toFixed(1)} Hz`, evidenceId: "1x" },
    { base: 50, componentId: "cnc-04-spindle-motor", label: "Supply frequency (50 Hz)", reason: "Electrical supply frequency" },
  ];
  if (opts.feedMmMin) {
    const fs = opts.feedMmMin / 60 / BALLSCREW.leadMm;
    cands.push({ base: fs, componentId: "cnc-04-x-screw", label: "X ball-screw rotation", reason: `f = feed / lead = ${fs.toFixed(2)} Hz` });
  }
  let best: (Association & { err: number }) | null = null;
  for (const c of cands) {
    for (let h = 1; h <= 6; h++) {
      const err = Math.abs(f - c.base * h);
      if (err <= tol * (h === 1 ? 1 : 1.4) && (!best || err < best.err)) {
        best = { componentId: c.componentId, label: h === 1 ? c.label : `${h}x ${c.label}`, reason: c.reason, evidenceId: h === 1 ? c.evidenceId : undefined, harmonic: h, err };
      }
    }
  }
  if (!best) return null;
  void opts.envelope;
  const { err: _e, ...rest } = best;
  void _e;
  return rest;
}
