/// <reference lib="webworker" />
import { parseText, validate, type Mapping } from "./ingest";

type Msg = { kind: "parse"; text: string; name: string } | { kind: "validate"; text: string; name: string; map: Mapping[]; fs?: number };

self.onmessage = (e: MessageEvent<Msg>) => {
  const m = e.data;
  const parsed = parseText(m.text, m.name);
  if (m.kind === "parse") {
    (self as unknown as Worker).postMessage({ kind: "parsed", parsed: { ...parsed, rows: parsed.rows.slice(0, 12) }, total: parsed.rows.length });
    return;
  }
  const report = validate(parsed, m.map, m.fs);
  const transfer = report.channels.map((c) => c.data.buffer);
  (self as unknown as Worker).postMessage({ kind: "report", report }, transfer);
};
