import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/*
  Roles for the plant: owner, supervisor and mistri (technician).

  Sign-in is a role plus a PIN. The server checks the PIN against OWNER_PIN, SUPERVISOR_PIN
  and MISTRI_PIN, then sets an HttpOnly cookie signed with HMAC-SHA256 (SESSION_SECRET).
  Every route that changes a work order reads the role from that cookie, so a browser cannot
  promote itself by editing local state.

  When the PINs are not configured the server falls back to published demo PINs and says so
  (`demo: true`), so the hosted prototype stays usable. Set the env vars for a real shop.
*/

export type Role = "owner" | "supervisor" | "mistri";
export const ROLES: Role[] = ["owner", "supervisor", "mistri"];
export type Session = { role: Role; name: string; exp: number; userId?: string; plantId: string };

const COOKIE = "kk_session";
const TTL_S = 60 * 60 * 12;
const DEMO_PINS: Record<Role, string> = { owner: "2036", supervisor: "1111", mistri: "2222" };

export function demoMode() {
  return !process.env.OWNER_PIN && !process.env.SUPERVISOR_PIN && !process.env.MISTRI_PIN;
}

function pinFor(role: Role) {
  const env = { owner: process.env.OWNER_PIN, supervisor: process.env.SUPERVISOR_PIN, mistri: process.env.MISTRI_PIN }[role];
  return env || (demoMode() ? DEMO_PINS[role] : null);
}

function secret() {
  return process.env.SESSION_SECRET || "karkhana-demo-secret-change-me";
}

const b64 = (s: string) => Buffer.from(s).toString("base64url");
const sign = (payload: string) => createHmac("sha256", secret()).update(payload).digest("base64url");

function safeEqual(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function checkPin(role: Role, pin: string) {
  const want = pinFor(role);
  return !!want && safeEqual(want, pin);
}

export function issue(role: Role, name: string, userId?: string, plantId = "plant-01") {
  const s: Session = { role, name: name.slice(0, 40), exp: Math.floor(Date.now() / 1000) + TTL_S, userId, plantId };
  const payload = b64(JSON.stringify(s));
  return { value: `${payload}.${sign(payload)}`, maxAge: TTL_S, session: s };
}

export function read(req: Request): Session | null {
  const raw = req.headers.get("cookie") ?? "";
  const m = raw.split(/;\s*/).find((c) => c.startsWith(COOKIE + "="));
  if (!m) return null;
  const [payload, sig] = m.slice(COOKIE.length + 1).split(".");
  if (!payload || !sig || !safeEqual(sign(payload), sig)) return null;
  try {
    const s = JSON.parse(Buffer.from(payload, "base64url").toString()) as Session;
    if (!ROLES.includes(s.role) || s.exp < Date.now() / 1000) return null;
    return { ...s, plantId: s.plantId ?? "plant-01" };
  } catch {
    return null;
  }
}

export function cookieHeader(value: string, maxAge: number) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

/** Which roles may move a work order into a status. */
export const STATUS_ROLES: Record<string, Role[]> = {
  draft: ["owner", "supervisor", "mistri"],
  approved: ["owner"],
  rejected: ["owner"],
  deferred: ["owner"],
  "in-progress": ["owner", "supervisor", "mistri"],
  completed: ["owner", "supervisor", "mistri"],
};

/** Route guard: the session if its role is allowed, else a ready 401/403 response. */
export function requireRole(req: Request, roles: Role[]): Session | Response {
  const s = read(req);
  if (!s) return new Response(JSON.stringify({ error: "Sign in first" }), { status: 401, headers: { "content-type": "application/json" } });
  if (!roles.includes(s.role)) return new Response(JSON.stringify({ error: `This needs the ${roles.join(" or ")} role` }), { status: 403, headers: { "content-type": "application/json" } });
  return s;
}
