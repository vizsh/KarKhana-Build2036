import { json } from "@/lib/server/http";
import { publicKeyPem } from "@/lib/server/security";

/* GET /api/v1/records/public-key   the Ed25519 public key that verifies this server's records */

export async function GET() {
  return json(await publicKeyPem());
}
