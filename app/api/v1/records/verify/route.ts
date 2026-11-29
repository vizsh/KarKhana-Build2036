import { z } from "zod";
import { body, isResp, json } from "@/lib/server/http";
import { clientIp, rateLimit, tooMany, verifyBody, signingKeys } from "@/lib/server/security";

/* POST /api/v1/records/verify   { body, signature, keyId? }  → { valid }   public, rate limited */

const VZ = z.object({ body: z.unknown(), signature: z.string().min(10).max(200), keyId: z.string().max(40).optional() });

export async function POST(req: Request) {
  const rl = rateLimit(`verify:${clientIp(req)}`, 30);
  if (!rl.ok) return tooMany(rl.retryAfterS);
  const b = await body(req, VZ);
  if (isResp(b)) return b;
  const k = await signingKeys();
  if (b.keyId && b.keyId !== k.keyId) return json({ valid: false, reason: "Signed with a different key than this server's" });
  const valid = await verifyBody(b.body, b.signature);
  return json({ valid, keyId: k.keyId, reason: valid ? "Signature matches: the record is unchanged since it was issued" : "Signature does not match: the record was changed or not issued by this server" });
}
