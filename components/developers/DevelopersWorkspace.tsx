"use client";

import { useEffect, useState } from "react";
import clsx from "clsx";
import { Code, DownloadSimple } from "@phosphor-icons/react";
import { Card, H, Pill } from "@/components/ops/ui";

type Op = { summary: string; description?: string; tags: string[]; "x-auth": string };
type Spec = { info: { title: string; version: string; description: string }; paths: Record<string, Record<string, Op>> };

const METHOD: Record<string, string> = { get: "text-[#7ddca3]", post: "text-[#f0c46a]", patch: "text-[#8fd3e2]", delete: "text-[#ff8a6b]" };

/** The plant API, read from /openapi.json. */
export function DevelopersWorkspace() {
  const [spec, setSpec] = useState<Spec | null>(null);
  useEffect(() => {
    void fetch("/openapi.json").then((r) => r.json()).then(setSpec);
  }, []);
  if (!spec) return null;
  const ops = Object.entries(spec.paths).flatMap(([path, ms]) => Object.entries(ms).map(([m, op]) => ({ path, m, op })));
  const tags = [...new Set(ops.map((o) => o.op.tags[0]))];
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  return (
    <div className="mx-auto w-full max-w-[1200px] px-4 py-6 md:px-8">
      <p className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-fg-faint">Developers · {spec.info.title} v{spec.info.version}</p>
      <h1 className="mt-1 font-headline text-[clamp(1.9rem,3.6vw,3rem)] font-semibold leading-[1.02] tracking-[-0.03em] text-fg">Connect any logger, gateway or system.</h1>
      <p className="mt-2 max-w-[72ch] text-[14px] text-fg-dim">{spec.info.description} {ops.length} operations. Machine-readable spec: <a href="/openapi.json" className="inline-flex items-center gap-1 text-brass hover:underline"><DownloadSimple size={13} /> openapi.json</a></p>
      <Card className="mt-5">
        <H k="Quick start" title="Send a window from any device" right={<Code size={20} className="text-brass" />} />
        <pre className="overflow-x-auto rounded-[10px] bg-black/40 p-3 font-mono text-[12px] leading-relaxed text-fg">{`curl -X POST ${origin}/api/v1/ingest \\
  -H "authorization: Bearer kk_live_<prefix>_<secret>" \\
  -H "content-type: application/json" \\
  -d '{"packets":[{"channel":"vib_x","unit":"g","fs":12800,"samples":[0.01,-0.02,...]},
                 {"channel":"current","unit":"A","fs":2000,"samples":[...]}],
       "health":{"firmware":"2.0.0","intervalS":10}}'`}</pre>
        <p className="mt-2 text-[12.5px] text-fg-dim">Create the key in Machines &amp; devices. The machine comes from the key, never from the body. Live changes arrive on <code className="font-mono text-fg">/api/v1/stream</code> as Server-Sent Events.</p>
      </Card>
      {tags.map((t) => (
        <div key={t} className="mt-6">
          <H title={t} />
          <div className="space-y-1.5">
            {ops.filter((o) => o.op.tags[0] === t).map((o) => (
              <div key={o.m + o.path} className="grid grid-cols-[64px_1fr] gap-3 rounded-[10px] border border-white/[0.06] bg-white/[0.02] px-3 py-2">
                <span className={clsx("font-mono text-[12px] font-bold uppercase", METHOD[o.m])}>{o.m}</span>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <code className="font-mono text-[13px] text-fg">{o.path}</code>
                    <Pill v={o.op["x-auth"] === "none" ? "ok" : "info"}>{o.op["x-auth"] === "none" ? "public" : o.op["x-auth"]}</Pill>
                  </div>
                  <div className="text-[13px] text-fg-dim">{o.op.summary}{o.op.description ? ` · ${o.op.description}` : ""}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
