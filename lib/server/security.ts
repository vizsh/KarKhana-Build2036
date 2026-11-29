import "server-only";
import { createHash, generateKeyPairSync, randomBytes, scryptSync, sign as edSign, verify as edVerify, createPrivateKey, createPublicKey, timingSafeEqual, type KeyObject } from "node:crypto";
import { plantStore, type AuditInput } from "./db";
import type { Device } from "./domain";

/* ---------------- PIN hashing (scrypt) ---------------- */

export function hashPin(pin: string) {
  const salt = randomBytes(16);
  const key = scryptSync(pin, salt, 32, { N: 16384, r: 8, p: 1 });
  return `scrypt$${salt.toString("base64url")}$${key.toString("base64url")}`;
}

export function verifyPin(pin: string, stored: string) {
  const [alg, s, k] = stored.split("$");
  if (alg !== "scrypt" || !s || !k) return false;
  const want = Buffer.from(k, "base64url");
  const got = scryptSync(pin, Buffer.from(s, "base64url"), want.length, { N: 16384, r: 8, p: 1 });
  return timingSafeEqual(want, got);
}

/* ---------------- device API keys ---------------- */

/** A device key is shown once: `kk_live_<prefix>_<secret>`. Only its SHA-256 is stored. */
export function newDeviceKey() {
  const prefix = randomBytes(4).toString("hex");
  const secret = randomBytes(24).toString("base64url");
  const key = `kk_live_${prefix}_${secret}`;
  return { key, prefix, hash: sha256(key) };
}

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export async function deviceFromRequest(req: Request): Promise<Device | null> {
  const h = req.headers.get("authorization") ?? "";
  const key = h.startsWith("Bearer ") ? h.slice(7).trim() : req.headers.get("x-device-key") ?? "";
  const m = key.match(/^kk_live_([0-9a-f]{8})_/);
  if (!m) return null;
  const devices = await plantStore().list<Device>("device");
  const d = devices.find((x) => x.keyPrefix === m[1] && !x.revokedAt);
  if (!d) return null;
  const a = Buffer.from(d.keyHash), b = Buffer.from(sha256(key));
  return a.length === b.length && timingSafeEqual(a, b) ? d : null;
}

/* ---------------- rate limiting ---------------- */

/*
  Token bucket per key, held in server memory. On serverless hosting each instance keeps its own
  buckets, so this caps bursts per instance; for a hard global limit put an edge rate limiter
  (e.g. Upstash or the platform firewall) in front.
*/
type Bucket = { tokens: number; at: number };
const buckets = ((globalThis as unknown as { __kkBuckets?: Map<string, Bucket> }).__kkBuckets ??= new Map());

export function rateLimit(key: string, perMinute: number, burst = perMinute) {
  const now = Date.now();
  const b = buckets.get(key) ?? { tokens: burst, at: now };
  b.tokens = Math.min(burst, b.tokens + ((now - b.at) / 60000) * perMinute);
  b.at = now;
  if (b.tokens < 1) {
    buckets.set(key, b);
    return { ok: false, retryAfterS: Math.ceil(((1 - b.tokens) / perMinute) * 60) };
  }
  b.tokens -= 1;
  buckets.set(key, b);
  if (buckets.size > 5000) for (const [k, v] of buckets) if (now - v.at > 600_000) buckets.delete(k);
  return { ok: true, retryAfterS: 0 };
}

export function clientIp(req: Request) {
  return (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || req.headers.get("x-real-ip") || "local";
}

export function tooMany(retryAfterS: number) {
  return new Response(JSON.stringify({ error: "Too many requests", retryAfterS }), { status: 429, headers: { "content-type": "application/json", "retry-after": String(retryAfterS) } });
}

/* ---------------- audit ---------------- */

export async function audit(e: AuditInput) {
  try {
    return await plantStore().appendAudit(e);
  } catch {
    return null; // auditing must never block the action it records
  }
}

/* ---------------- record signing (Ed25519) ---------------- */

/*
  Records for lenders are signed by the server, not just hashed in the browser. The private key
  comes from RECORD_SIGNING_KEY (PKCS#8 PEM). Without it, a key pair is generated and kept in the
  plant store, so signatures stay verifiable across restarts of the same deployment.
*/
let keys: { priv: KeyObject; pub: KeyObject; keyId: string } | null = null;

export async function signingKeys() {
  if (keys) return keys;
  const pem = process.env.RECORD_SIGNING_KEY?.replace(/\\n/g, "\n");
  let priv: KeyObject;
  if (pem) priv = createPrivateKey(pem);
  else {
    const store = plantStore();
    const saved = await store.get<{ pem: string }>("kv", "record-signing-key");
    if (saved) priv = createPrivateKey(saved.pem);
    else {
      const kp = generateKeyPairSync("ed25519");
      priv = kp.privateKey;
      await store.put([{ kind: "kv", id: "record-signing-key", body: { pem: priv.export({ type: "pkcs8", format: "pem" }).toString() } }]);
    }
  }
  const pub = createPublicKey(priv);
  const der = pub.export({ type: "spki", format: "der" });
  keys = { priv, pub, keyId: sha256(der.toString("base64")).slice(0, 16) };
  return keys;
}

export function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o).sort().map((k) => `${JSON.stringify(k)}:${canonical(o[k])}`).join(",")}}`;
  }
  return JSON.stringify(v);
}

export async function signBody(body: unknown) {
  const k = await signingKeys();
  return { keyId: k.keyId, signature: edSign(null, Buffer.from(canonical(body)), k.priv).toString("base64url") };
}

export async function verifyBody(body: unknown, signature: string) {
  const k = await signingKeys();
  try {
    return edVerify(null, Buffer.from(canonical(body)), k.pub, Buffer.from(signature, "base64url"));
  } catch {
    return false;
  }
}

export async function publicKeyPem() {
  const k = await signingKeys();
  return { keyId: k.keyId, alg: "Ed25519", pem: k.pub.export({ type: "spki", format: "pem" }).toString() };
}
