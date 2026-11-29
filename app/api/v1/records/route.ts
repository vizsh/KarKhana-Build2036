import { z } from "zod";
import { randomBytes } from "node:crypto";
import { plantStore } from "@/lib/server/db";
import type { SignedRecord } from "@/lib/server/domain";
import { body, guard, isResp, json, OWNER } from "@/lib/server/http";
import { audit, signBody } from "@/lib/server/security";

/*
  GET  /api/v1/records   records issued by this plant (owner)
  POST /api/v1/records   { body }  sign a machine-health record with the server's Ed25519 key (owner).
                         Anyone can check it with POST /api/v1/records/verify and the public key at
                         /api/v1/records/public-key. Unlike a bare hash, a forged or edited record
                         cannot be re-signed without the server's private key.
*/

const NewZ = z.object({ body: z.record(z.string(), z.unknown()) });

export async function GET(req: Request) {
  const s = await guard(req, OWNER);
  if (isResp(s)) return s;
  return json({ records: (await plantStore().list<SignedRecord>("record")).sort((a, b) => b.issuedAt - a.issuedAt) });
}

export async function POST(req: Request) {
  const s = await guard(req, OWNER);
  if (isResp(s)) return s;
  const b = await body(req, NewZ);
  if (isResp(b)) return b;
  const issuedAt = Date.now();
  const id = `rec-${randomBytes(5).toString("hex")}`;
  const signed = { ...b.body, recordId: id, issuedAt, issuer: "Karkhana AI", plantId: s.plantId };
  const { keyId, signature } = await signBody(signed);
  const rec: SignedRecord = { id, plantId: s.plantId, body: signed, issuedAt, issuedBy: s.name, keyId, signature, alg: "Ed25519" };
  await plantStore().put([{ kind: "record", id, body: rec }]);
  await audit({ actor: s.name, role: s.role, action: "record.issue", entity: "record", entityId: id, data: { keyId } });
  return json({ record: rec }, 201);
}
