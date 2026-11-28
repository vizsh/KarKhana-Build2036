import { NextResponse } from "next/server";
import { z } from "zod";
import { checkPin, cookieHeader, demoMode, issue, read, ROLES } from "@/lib/server/session";

/*
  GET    /api/session   { session, demo }   who is signed in on this browser
  POST   /api/session   { role, pin, name } sign in; sets an HttpOnly signed cookie
  DELETE /api/session                       sign out
*/

const SignInZ = z.object({ role: z.enum(ROLES as [string, ...string[]]), pin: z.string().min(1).max(12), name: z.string().max(40).optional() });

export async function GET(req: Request) {
  return NextResponse.json({ session: read(req), demo: demoMode() }, { headers: { "cache-control": "no-store" } });
}

export async function POST(req: Request) {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    return NextResponse.json({ error: "Body must be JSON" }, { status: 400 });
  }
  const p = SignInZ.safeParse(json);
  if (!p.success) return NextResponse.json({ error: "Choose a role and enter the PIN" }, { status: 400 });
  const role = p.data.role as (typeof ROLES)[number];
  if (!checkPin(role, p.data.pin)) return NextResponse.json({ error: "That PIN is not right for this role" }, { status: 401 });
  const name = p.data.name?.trim() || { owner: "Owner", supervisor: "Supervisor", mistri: "Mistri" }[role];
  const s = issue(role, name);
  return NextResponse.json({ session: s.session, demo: demoMode() }, { headers: { "set-cookie": cookieHeader(s.value, s.maxAge) } });
}

export async function DELETE() {
  return NextResponse.json({ session: null }, { headers: { "set-cookie": cookieHeader("", 0) } });
}
