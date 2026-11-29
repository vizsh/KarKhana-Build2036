import { plantStore, type DocKind } from "@/lib/server/db";
import { ensureSeed } from "@/lib/server/seed";

/*
  GET /api/v1/stream?since=N   Server-Sent Events.
  Emits `change` whenever the plant store moves past version N, with the changed documents of the
  live kinds (tags, alerts, devices, work orders, events, daily totals). The stream ends after about
  50 seconds so it fits serverless time limits; EventSource reconnects on its own and resumes from
  the last id it saw.
*/

export const maxDuration = 60;
const LIVE: DocKind[] = ["tag", "alert", "device", "workorder", "event", "daily", "control"];

export async function GET(req: Request) {
  await ensureSeed();
  const store = plantStore();
  const lastId = Number(req.headers.get("last-event-id") ?? new URL(req.url).searchParams.get("since") ?? 0) || 0;
  let since = lastId || (await store.head());
  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(ctrl) {
      const send = (event: string, data: unknown, id?: number) => ctrl.enqueue(enc.encode(`${id ? `id: ${id}\n` : ""}event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
      ctrl.enqueue(enc.encode("retry: 2000\n\n"));
      send("hello", { version: since, mode: store.mode }, since);
      const until = Date.now() + 50_000;
      let beat = Date.now();
      while (Date.now() < until && !req.signal.aborted) {
        try {
          const head = await store.head();
          if (head > since) {
            const r = await store.since(since, LIVE);
            since = r.version;
            if (r.docs.length) send("change", { version: r.version, docs: r.docs.map((d) => ({ kind: d.kind, id: d.id, body: d.kind === "device" ? { ...(d.body as object), keyHash: undefined } : d.body })) }, r.version);
          }
          if (Date.now() - beat > 15_000) {
            ctrl.enqueue(enc.encode(": ping\n\n"));
            beat = Date.now();
          }
        } catch {
          send("error", { message: "store unavailable" });
        }
        await new Promise((r) => setTimeout(r, 1000));
      }
      ctrl.close();
    },
  });
  return new Response(stream, { headers: { "content-type": "text/event-stream", "cache-control": "no-store, no-transform", connection: "keep-alive", "x-accel-buffering": "no" } });
}
