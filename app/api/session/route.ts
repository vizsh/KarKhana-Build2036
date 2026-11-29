import { NextResponse } from "next/server";
import { z } from "zod";
import { checkPin, cookieHeader, demoMode, issue, read, ROLES, type Role } from "@/lib/server/session";
import { plantStore } from "@/lib/server/db";
import type { User } from "@/lib/server/domain";
import { audit, clientIp, rateLimit, tooMany, verifyPin } from "@/lib/server/security";
import { ensureSeed } from "@/lib/server/seed";

/*
  GET    /api/session   { session, demo, accounts }   who is signed in on this browser
  POST   /api/session   sign in, either
                        { phone, pin }       a named account created by the owner (/settings), or
                        { role, pin, name }  a role PIN from the environment (or the demo PINs)
                        Sets an HttpOnly cookie signed with HMAC-SHA256.
  DELETE /api/session   sign out
  Sign-in attempts are rate limited per IP (10 a minute).
*/

const SignInZ = z.union([
  z.object({ phone: z.string().regex(/^\+?\d{10,13}$/), pin: z.string().regex(/^\d{4,8}$/) }),
  z.object({ role: z.enum(ROLES as [string, ...string[]]), pin: z.string().min(1).max(12), name: z.string().max(40).optional() }),
]);

const digits = (p: string) => p.replace(/\D/g, "").slice(-10);

export async function GET(req: Request) {
  await ensureSeed();
  const accounts = (await plantStore().list<User>("user")).filter((u) => !u.disabled).length;
  return NextResponse.json({ session: read(req), demo: demoMode(), accounts }, { headers: { "cache-control": "no-store" } });
}

export async function POST(req: Request) {
  const rl = rateLimit(`signin:${clientIp(req)}`, 10);
  if (!rl.ok) return tooMany(rl.retryAfterS);
  const p = SignInZ.safeParse(await req.json().catch(() => null));
  if (!p.success) return NextResponse.json({ error: "Choose a role or enter your phone, and the PIN" }, { status: 400 });

  if ("phone" in p.data) {
    const { phone, pin } = p.data;
    const users = await plantStore().list<User>("user");
    const u = users.find((x) => !x.disabled && digits(x.phone) === digits(phone));
    if (!u || !verifyPin(pin, u.pinHash)) {
      await audit({ actor: digits(phone), role: "unknown", action: "signin.failed", entity: "user", entityId: digits(phone), data: { ip: clientIp(req) } });
      return NextResponse.json({ error: "Phone or PIN is not right" }, { status: 401 });
    }
    const s = issue(u.role, u.name, u.id, u.plantId);
    await audit({ actor: u.name, role: u.role, action: "signin", entity: "user", entityId: u.id, data: { method: "account" } });
    return NextResponse.json({ session: s.session, demo: demoMode() }, { headers: { "set-cookie": cookieHeader(s.value, s.maxAge) } });
  }

  const role = p.data.role as Role;
  if (!checkPin(role, p.data.pin)) {
    await audit({ actor: "anonymous", role, action: "signin.failed", entity: "role", entityId: role, data: { ip: clientIp(req) } });
    return NextResponse.json({ error: "That PIN is not right for this role" }, { status: 401 });
  }
  const name = p.data.name?.trim() || { owner: "Owner", supervisor: "Supervisor", mistri: "Mistri" }[role];
  const s = issue(role, name);
  await audit({ actor: name, role, action: "signin", entity: "role", entityId: role, data: { method: demoMode() ? "demo-pin" : "role-pin" } });
  return NextResponse.json({ session: s.session, demo: demoMode() }, { headers: { "set-cookie": cookieHeader(s.value, s.maxAge) } });
}

export async function DELETE() {
  return NextResponse.json({ session: null }, { headers: { "set-cookie": cookieHeader("", 0) } });
}
