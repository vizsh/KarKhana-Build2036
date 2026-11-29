import "server-only";
import { NextResponse } from "next/server";
import type { z } from "zod";
import { requireRole, type Role, type Session } from "./session";
import { ensureSeed } from "./seed";

export const json = (body: unknown, status = 200, headers: Record<string, string> = {}) => NextResponse.json(body, { status, headers: { "cache-control": "no-store", ...headers } });
export const fail = (error: string, status = 400, extra: Record<string, unknown> = {}) => json({ error, ...extra }, status);

export async function body<S extends z.ZodTypeAny>(req: Request, schema: S): Promise<z.infer<S> | Response> {
  const raw = await req.json().catch(() => undefined);
  const p = schema.safeParse(raw);
  if (!p.success) return fail("Invalid request", 400, { issues: p.error.issues.slice(0, 6).map((i) => ({ path: i.path.join("."), message: i.message })) });
  return p.data;
}

/** Seeds the demo plant, then checks the role. Returns the session or a response to send back. */
export async function guard(req: Request, roles: Role[]): Promise<Session | Response> {
  await ensureSeed();
  return requireRole(req, roles);
}

export const ALL: Role[] = ["owner", "supervisor", "mistri"];
export const MANAGERS: Role[] = ["owner", "supervisor"];
export const OWNER: Role[] = ["owner"];

export const isResp = (v: unknown): v is Response => v instanceof Response;

export const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
