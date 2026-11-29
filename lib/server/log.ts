import "server-only";

/*
  Structured logs (one JSON line per event) and in-process metrics. Vercel and most hosts collect
  stdout, so these lines are searchable by `evt`. Metrics are per instance and reset on cold start;
  /api/v1/metrics reports them with the instance start time.
*/

type M = { startedAt: number; counters: Record<string, number>; timings: Record<string, number[]> };
const m = ((globalThis as unknown as { __kkMetrics?: M }).__kkMetrics ??= { startedAt: Date.now(), counters: {}, timings: {} });

export function log(evt: string, data: Record<string, unknown> = {}) {
  console.log(JSON.stringify({ t: new Date().toISOString(), evt, ...data }));
}

export function count(name: string, by = 1) {
  m.counters[name] = (m.counters[name] ?? 0) + by;
}

export function time(name: string, ms: number) {
  const arr = (m.timings[name] ??= []);
  arr.push(ms);
  if (arr.length > 500) arr.splice(0, arr.length - 500);
}

const pct = (arr: number[], p: number) => {
  if (!arr.length) return 0;
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))];
};

export function metrics() {
  return {
    instanceStartedAt: m.startedAt,
    counters: m.counters,
    timings: Object.fromEntries(Object.entries(m.timings).map(([k, v]) => [k, { n: v.length, p50: +pct(v, 50).toFixed(1), p95: +pct(v, 95).toFixed(1), max: +Math.max(...v).toFixed(1) }])),
  };
}
