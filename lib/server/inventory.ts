import "server-only";
import { plantStore } from "./db";
import type { Part, PartMove } from "./domain";

/** Moves stock (+ received, − used) and keeps the last 500 movements per part. */
export async function moveStock(partId: string, qty: number, reason: string, by: string, workOrderId?: string): Promise<{ error: string; status: number } | { part: Part; reorder: boolean }> {
  const store = plantStore();
  const p = await store.get<Part>("part", partId);
  if (!p) return { error: "No such part", status: 404 };
  if (p.stock + qty < 0) return { error: `Only ${p.stock} in stock`, status: 409 };
  const next = { ...p, stock: p.stock + qty };
  const moves = ((await store.get<PartMove[]>("kv", `moves:${partId}`)) ?? []).concat({ at: Date.now(), partId, qty, reason, workOrderId, by }).slice(-500);
  await store.put([{ kind: "part", id: partId, body: next }, { kind: "kv", id: `moves:${partId}`, body: moves }]);
  return { part: next, reorder: next.stock <= next.reorderLevel };
}
