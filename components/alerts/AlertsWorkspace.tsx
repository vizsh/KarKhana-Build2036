"use client";

import { useState } from "react";
import clsx from "clsx";
import { Bell, Check, WhatsappLogo } from "@phosphor-icons/react";
import { api, useLive, type LiveAlert } from "@/lib/live";
import { useSession } from "@/lib/session";
import { Btn, Card, Notice, Pill, Stat, ago } from "@/components/ops/ui";

/** Every alert the server raised: tag escalations, silent sensors, demand peaks and morning summaries. */
export function AlertsWorkspace() {
  const alerts = useLive((s) => s.alerts);
  const connected = useLive((s) => s.connected);
  const session = useSession((s) => s.session);
  const [filter, setFilter] = useState<"open" | "all" | "critical">("open");
  const [busy, setBusy] = useState<string | null>(null);
  const list = alerts.filter((a) => (filter === "open" ? !a.ackAt : filter === "critical" ? a.severity === "critical" : true));

  const ack = async (a: LiveAlert) => {
    setBusy(a.id);
    const r = await api<{ alert: LiveAlert }>(`/api/v1/alerts/${a.id}`, { method: "POST" });
    if (r.ok) useLive.setState({ alerts: useLive.getState().alerts.map((x) => (x.id === a.id ? r.data.alert : x)) });
    setBusy(null);
  };

  return (
    <div className="mx-auto w-full max-w-[1100px] px-4 py-6 md:px-8">
      <p className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-fg-faint">Alerts · raised by the server pipeline</p>
      <h1 className="mt-1 font-headline text-[clamp(1.9rem,3.6vw,3rem)] font-semibold leading-[1.02] tracking-[-0.03em] text-fg">What needs a person.</h1>
      <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat v={alerts.filter((a) => !a.ackAt).length} l="open" tone="text-[#ffab6b]" />
        <Stat v={alerts.filter((a) => a.severity === "critical").length} l="critical" />
        <Stat v={alerts.filter((a) => a.kind === "offline").length} l="sensor offline" />
        <Stat v={connected ? "live" : "…"} l="stream" tone={connected ? "text-[#7ddca3]" : undefined} />
      </div>
      <div className="mt-5 flex gap-2">
        {(["open", "all", "critical"] as const).map((f) => (
          <button key={f} type="button" onClick={() => setFilter(f)} className={clsx("h-8 rounded-full px-3 text-[13px] capitalize", filter === f ? "bg-paper text-ink" : "border border-white/15 text-fg-dim")}>
            {f}
          </button>
        ))}
      </div>
      {!session && <div className="mt-4"><Notice>Sign in to acknowledge alerts.</Notice></div>}
      <div className="mt-4 space-y-3">
        {list.map((a) => (
          <Card key={a.id} className={clsx(a.ackAt && "opacity-60")}>
            <div className="flex flex-wrap items-start gap-3">
              <Bell size={18} className={a.severity === "critical" ? "text-[#ff8a6b]" : a.severity === "warning" ? "text-[#f0c46a]" : "text-[#8fd3e2]"} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Pill v={a.severity} />
                  <span className="font-headline text-[16px] font-semibold text-fg">{a.title}</span>
                  <span className="text-[12px] text-fg-faint">{ago(a.createdAt)} · {a.kind}</span>
                </div>
                <p className="mt-1.5 whitespace-pre-line text-[13.5px] leading-relaxed text-fg-dim">{a.text}</p>
                {a.notified?.length ? (
                  <div className="mt-2 flex flex-wrap gap-2 text-[11.5px]">
                    {a.notified.map((n, i) => (
                      <span key={i} className={clsx("inline-flex items-center gap-1 rounded-full px-2 py-0.5", n.ok ? "bg-[#2f8a57]/15 text-[#7ddca3]" : "bg-white/[0.05] text-fg-faint")}>
                        <WhatsappLogo size={12} /> {n.ok ? "sent to owner" : n.detail ?? "not sent"}
                      </span>
                    ))}
                  </div>
                ) : null}
                {a.ackAt && <div className="mt-2 text-[12px] text-fg-faint">Acknowledged by {a.ackBy} · {ago(a.ackAt)}</div>}
              </div>
              {!a.ackAt && session && (
                <Btn onClick={() => void ack(a)} disabled={busy === a.id}>
                  <Check size={13} /> Acknowledge
                </Btn>
              )}
            </div>
          </Card>
        ))}
        {!list.length && <Notice>{filter === "open" ? "No open alerts. Alerts appear here when a live machine's tag escalates, a sensor goes silent or demand nears the contract." : "No alerts yet."}</Notice>}
      </div>
    </div>
  );
}
