/*
  Tamper-evident fingerprints for exported records: SHA-256 over a canonical JSON string,
  using the browser's Web Crypto API. A fingerprint shows the file has not changed since it
  was issued; it is not a legal digital signature and does not prove who issued it.
*/

/** JSON with keys sorted at every level, so the same content always hashes the same. */
export function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonical(o[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(v);
}

export async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Wraps a body with its fingerprint. Verify by recomputing sha256(canonical(body)). */
export async function seal<T>(body: T) {
  return { body, fingerprint: { algorithm: "SHA-256 over canonical JSON of body", value: await sha256(canonical(body)) } };
}

export async function verify(doc: { body: unknown; fingerprint?: { value?: string } }) {
  const value = await sha256(canonical(doc.body));
  return { ok: !!doc.fingerprint?.value && value === doc.fingerprint.value, value };
}

export function download(name: string, text: string, type = "application/json") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
