import "server-only";
import { z } from "zod";

/* Request schemas shared by the v1 routes. */

export const BearingZ = z.object({ n: z.number().int().min(3).max(60), d: z.number().positive(), D: z.number().positive(), contactDeg: z.number().min(0).max(45), model: z.string().max(60).optional() });
export const MachineInZ = z.object({
  id: z.string().regex(/^[a-z0-9-]{2,40}$/).optional(),
  name: z.string().min(1).max(40),
  type: z.string().min(1).max(30),
  maker: z.string().max(60).optional(),
  model: z.string().max(60).optional(),
  serial: z.string().max(60).optional(),
  ratedKW: z.number().positive().max(2000),
  ratedAmps: z.number().positive().max(5000).optional(),
  rpm: z.number().positive().max(60000),
  bearing: BearingZ.optional(),
  thresholds: z.object({ idle: z.number().min(0.01).max(0.9), cutting: z.number().min(0.02).max(0.95) }).optional(),
  idealCycleS: z.number().positive().max(36000).optional(),
  location: z.string().max(60).optional(),
});

